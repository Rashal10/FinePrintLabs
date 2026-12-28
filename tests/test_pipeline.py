"""Presets, plus a tiny end-to-end training and inference run (no downloads)."""

import sys
from pathlib import Path

import pytest
import torch

import inference.summarizer as summarizer_module
import train as train_script
import training.trainer as trainer_module
from config.training_config import get_training_config
from data.dataset import create_sample_data
from model.qlora_model import set_pad_token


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


def test_padding_gets_its_own_token():
    class Tok:
        eos_token = "<|eot_id|>"

        def __init__(self, vocab, pad):
            self.vocab, self.pad_token = vocab, pad

        def get_vocab(self):
            return self.vocab

    llama = Tok({"<|eot_id|>": 0, "<|reserved_special_token_0|>": 1}, None)
    set_pad_token(llama)
    assert llama.pad_token == "<|reserved_special_token_0|>"
    qwen = Tok({}, "<|endoftext|>")
    set_pad_token(qwen)
    assert qwen.pad_token == "<|endoftext|>"
    with pytest.raises(ValueError):
        set_pad_token(Tok({"<|eot_id|>": 0}, "<|eot_id|>"))


@pytest.fixture
def tiny_model(tokenizer):
    from peft import get_peft_model, prepare_model_for_kbit_training
    from transformers import Qwen3Config, Qwen3ForCausalLM

    from model.peft_config import get_lora_config

    torch.manual_seed(0)
    model = Qwen3ForCausalLM(
        Qwen3Config(
            vocab_size=len(tokenizer),
            hidden_size=16,
            intermediate_size=32,
            num_hidden_layers=1,
            num_attention_heads=2,
            num_key_value_heads=2,
            head_dim=8,
            max_position_embeddings=4096,
        )
    )
    # peft only does this itself for models that are loaded in 4-bit
    model.enable_input_require_grads()
    return get_peft_model(prepare_model_for_kbit_training(model), get_lora_config())


def test_training_runs(tiny_model, tokenizer, monkeypatch, tmp_path):
    """The real SFTTrainer on a tiny random Qwen3 with LoRA, without 4-bit loading."""
    before = {n: p.detach().clone() for n, p in tiny_model.named_parameters() if p.requires_grad}
    monkeypatch.setattr(trainer_module, "load_model_for_training", lambda **kwargs: (tiny_model, tokenizer))

    config = get_training_config("default")
    config.output_dir = str(tmp_path)
    config.num_train_epochs = 1
    config.gradient_accumulation_steps = 1
    config.eval_steps = 1
    config.max_seq_length = 2000
    config.bf16 = False
    config.optim = "adamw_torch"

    data = create_sample_data(4)
    trainer = trainer_module.ClinicalSummarizationTrainer(training_config=config)
    result = trainer.train(data, data)

    assert result.training_loss > 0
    assert any(not torch.equal(p, before[n]) for n, p in tiny_model.named_parameters() if n in before)
    assert any("eval_loss" in entry for entry in trainer.trainer.state.log_history)

    batch = next(iter(trainer.trainer.get_train_dataloader()))
    learned = batch["labels"][0][batch["labels"][0] != -100].cpu()
    assert tokenizer.decode(learned).endswith("<|end|>") and "Clinical Note" not in tokenizer.decode(learned)
    assert Path(trainer.save_model()).exists()


def test_the_same_note_gives_the_same_summary(tiny_model, tokenizer, monkeypatch):
    # Qwen3 ships with sampling turned on; ours must win.
    tiny_model.generation_config.do_sample = True
    tiny_model.generation_config.temperature = 5.0
    tiny_model.generation_config.repetition_penalty = 3.0
    seen = {}
    original = tiny_model.generate
    monkeypatch.setattr(tiny_model, "generate", lambda **kw: seen.update(kw) or original(**kw))
    monkeypatch.setattr(
        summarizer_module, "load_model_for_inference", lambda **kwargs: (tiny_model, tokenizer)
    )
    summarizer = summarizer_module.ClinicalSummarizer("unused")
    results = {summarizer.summarize("Chest pain.", max_new_tokens=12) for _ in range(3)}
    assert len(results) == 1
    assert seen["do_sample"] is False and seen["repetition_penalty"] == 1.0
    summarizer.model_config.max_input_tokens = 1200
    summarizer.summarize("word " * 2000, max_new_tokens=1)
    assert summarizer.n_shortened == 1
