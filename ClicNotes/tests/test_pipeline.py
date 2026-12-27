"""Presets, dataset loading and a tiny end-to-end training run (no downloads)."""

import sys
from pathlib import Path

import pytest
import torch

ROOT = Path(__file__).parent.parent
sys.path[:0] = [str(ROOT), str(ROOT / "scripts")]

import train as train_script
import training.trainer as trainer_module
from config.training_config import get_training_config
from data.dataset import MIMICDataset, create_sample_data, load_asclepius_dataset


def build_config(monkeypatch, *argv):
    monkeypatch.setattr(sys, "argv", ["train.py", *argv])
    return train_script.build_training_config(train_script.parse_args())


@pytest.mark.parametrize("preset", ["default", "debug", "full_training"])
def test_preset_values_are_used(monkeypatch, preset):
    assert build_config(monkeypatch, "--config", preset) == get_training_config(preset)


def test_flags_override_preset(monkeypatch):
    config = build_config(monkeypatch, "--config", "debug", "--epochs", "7")
    assert config.num_train_epochs == 7
    assert config.max_samples == 100


def test_asclepius_failure_is_not_hidden(monkeypatch):
    def fail(*args, **kwargs):
        raise ConnectionError("offline")

    monkeypatch.setattr("datasets.load_dataset", fail)
    with pytest.raises(ConnectionError):
        load_asclepius_dataset(max_samples=10)


def test_mimic_dataset_ignores_padding():
    def tokenizer(text, **kwargs):
        return {
            "input_ids": torch.tensor([[5, 6, 7, 0, 0]]),
            "attention_mask": torch.tensor([[1, 1, 1, 0, 0]]),
        }

    item = MIMICDataset(create_sample_data(1), tokenizer)[0]
    assert item["labels"].tolist() == [5, 6, 7, -100, -100]


def test_trainer_runs_with_pinned_libraries(monkeypatch, tmp_path):
    """Runs the real SFTTrainer on a tiny random LLaMA with LoRA, without 4-bit loading."""
    from datasets import Dataset
    from peft import get_peft_model, prepare_model_for_kbit_training
    from tokenizers import Tokenizer, models, pre_tokenizers
    from transformers import LlamaConfig, LlamaForCausalLM, PreTrainedTokenizerFast

    from data.prompts import format_prompt
    from model.peft_config import get_lora_config

    rows = create_sample_data(4)
    specials = ["<unk>", "<pad>", "<|begin_of_text|>", "<|eot_id|>",
                "<|start_header_id|>", "<|end_header_id|>"]
    splitter = pre_tokenizers.ByteLevel(add_prefix_space=False)
    vocab = {token: i for i, token in enumerate(specials)}
    for char in pre_tokenizers.ByteLevel.alphabet():
        vocab[char] = len(vocab)
    backend = Tokenizer(models.BPE(vocab=vocab, merges=[], unk_token="<unk>"))
    backend.pre_tokenizer = splitter
    tokenizer = PreTrainedTokenizerFast(
        tokenizer_object=backend, unk_token="<unk>", pad_token="<pad>",
        eos_token="<|eot_id|>", additional_special_tokens=specials[2:],
    )
    longest = max(len(tokenizer(format_prompt(t, s)).input_ids)
                  for t, s in zip(rows["text"], rows["summary"]))
    model = LlamaForCausalLM(LlamaConfig(
        vocab_size=len(vocab), hidden_size=16, intermediate_size=32,
        num_hidden_layers=1, num_attention_heads=2, max_position_embeddings=longest,
    ))
    # peft only does this itself for models that are loaded in 4-bit
    model.enable_input_require_grads()
    model = get_peft_model(prepare_model_for_kbit_training(model), get_lora_config())
    before = {n: p.detach().clone() for n, p in model.named_parameters() if p.requires_grad}
    monkeypatch.setattr(
        trainer_module, "load_model_for_training", lambda **kwargs: (model, tokenizer)
    )

    config = get_training_config("default")
    config.output_dir = str(tmp_path)
    config.num_train_epochs = 1
    config.gradient_accumulation_steps = 1
    config.eval_steps = 1
    config.max_seq_length = longest
    config.bf16 = False
    config.optim = "adamw_torch"

    data = Dataset.from_pandas(rows)
    trainer = trainer_module.ClinicalSummarizationTrainer(training_config=config)
    result = trainer.train(data, data)

    assert result.training_loss > 0
    assert any(not torch.equal(p, before[n]) for n, p in model.named_parameters() if n in before)
    assert any("eval_loss" in entry for entry in trainer.trainer.state.log_history)
    assert Path(trainer.save_model()).exists()
