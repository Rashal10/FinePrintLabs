"""Dataset labels and checkpoints, using a tiny random T5 so nothing is downloaded."""

import pytest
import torch
from transformers import T5Config, T5ForConditionalGeneration

import ambigov.model as model_module
from ambigov.config import Config
from ambigov.data.dataset import SimplificationDataset, create_dummy_dataset
from ambigov.training.trainer import Trainer

MAX_LENGTH = 48


class WordTokenizer:
    """Whitespace tokenizer: 0 = pad, 1 = end of sequence."""

    def __init__(self):
        self.vocab = {}

    def __call__(self, text, max_length, **kwargs):
        ids = [self.vocab.setdefault(w, len(self.vocab) + 2) for w in text.split()]
        ids = (ids + [1])[:max_length]
        pad = max_length - len(ids)
        return {
            "input_ids": torch.tensor([ids + [0] * pad]),
            "attention_mask": torch.tensor([[1] * len(ids) + [0] * pad]),
        }

    def batch_decode(self, batch, **kwargs):
        words = {i: w for w, i in self.vocab.items()}
        return [" ".join(words.get(int(i), "") for i in row) for row in batch]


@pytest.fixture
def dataset(tmp_path):
    path = tmp_path / "train.jsonl"
    create_dummy_dataset(path, n_examples=4)
    return SimplificationDataset(path, WordTokenizer(), MAX_LENGTH)


def make_trainer(dataset, output_dir, monkeypatch):
    def tiny_t5(*args, **kwargs):
        return T5ForConditionalGeneration(T5Config(
            vocab_size=200, d_model=16, d_kv=8, d_ff=32,
            num_layers=1, num_heads=2, decoder_start_token_id=0,
        ))

    monkeypatch.setattr(model_module.AutoModelForSeq2SeqLM, "from_pretrained", tiny_t5)
    monkeypatch.setattr(
        model_module.AutoTokenizer, "from_pretrained", lambda *a, **k: dataset.tokenizer
    )
    config = Config()
    config.model.max_length = MAX_LENGTH
    config.training.epochs = 1
    config.training.gradient_accumulation = 1
    loader = torch.utils.data.DataLoader(dataset, batch_size=2, collate_fn=collate)
    return Trainer(model_module.SimplificationModel(config), config, loader, loader, output_dir)


def collate(batch):
    tensors = ("input_ids", "attention_mask", "labels")
    out = {k: torch.stack([x[k] for x in batch]) for k in tensors}
    out.update({k: [x[k] for x in batch] for k in ("source_text", "section_type")})
    return out


def test_padding_is_ignored_in_labels(dataset):
    labels = dataset[0]["labels"]
    n_tokens = len(dataset.examples[0].target.split()) + 1  # + end of sequence
    assert (labels[:n_tokens] > 0).all()
    assert (labels[n_tokens:] == -100).all()


def test_checkpoint_round_trip(dataset, tmp_path, monkeypatch):
    trained = make_trainer(dataset, tmp_path / "a", monkeypatch)
    trained.train()

    resumed = make_trainer(dataset, tmp_path / "b", monkeypatch)
    resumed.load_checkpoint(tmp_path / "a" / "best.pt")

    assert resumed.state == trained.state
    assert resumed.state.global_step == 2
    expected = trained.model.state_dict()
    for name, value in resumed.model.state_dict().items():
        assert torch.equal(value, expected[name]), name
