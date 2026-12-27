"""Training pipeline, using a tiny random T5 so nothing is downloaded."""

import pytest
import torch
from transformers import T5Config, T5ForConditionalGeneration

import rewriter.model as model_module
from rewriter.config import Config
from rewriter.data.dataset import SimplificationDataset, collate_fn, create_dummy_dataset
from rewriter.losses import section_weighted_loss
from rewriter.training.metrics import compute_fact_metrics, compute_metrics
from rewriter.training.trainer import Trainer, set_seed

MAX_LENGTH = 48


class WordTokenizer:
    """Whitespace tokenizer: 0 = pad, 1 = end of sequence."""

    def __init__(self):
        self.vocab = {}

    def __call__(self, text, max_length=None, return_tensors=None, **kwargs):
        ids = [self.vocab.setdefault(w, len(self.vocab) + 2) for w in text.split()] + [1]
        if return_tensors is None:
            return {"input_ids": ids}
        ids = ids[:max_length]
        pad = (max_length or len(ids)) - len(ids)
        return {
            "input_ids": torch.tensor([ids + [0] * pad]),
            "attention_mask": torch.tensor([[1] * len(ids) + [0] * pad]),
        }

    def batch_decode(self, batch, **kwargs):
        words = {i: w for w, i in self.vocab.items()}
        return [" ".join(words.get(int(i), "") for i in row).strip() for row in batch]


@pytest.fixture
def dataset(tmp_path):
    path = tmp_path / "train.jsonl"
    create_dummy_dataset(path, n_examples=10)
    return SimplificationDataset(path, WordTokenizer(), MAX_LENGTH)


@pytest.fixture
def make_trainer(dataset, tmp_path, monkeypatch):
    def tiny_t5(*args, **kwargs):
        return T5ForConditionalGeneration(T5Config(
            vocab_size=200, d_model=16, d_kv=8, d_ff=32,
            num_layers=1, num_heads=2, decoder_start_token_id=0,
        ))

    monkeypatch.setattr(model_module.AutoModelForSeq2SeqLM, "from_pretrained", tiny_t5)
    monkeypatch.setattr(model_module.AutoTokenizer, "from_pretrained", lambda *a, **k: dataset.tokenizer)

    def make(name="run", **training):
        config = Config()
        config.model.max_length = MAX_LENGTH
        config.training.epochs = 1
        config.training.gradient_accumulation = 1
        config.output.save_every = training.pop("save_every", 0)
        for key, value in training.items():
            setattr(config.training, key, value)
        set_seed(config.training.seed)
        loader = torch.utils.data.DataLoader(dataset, batch_size=2, collate_fn=collate_fn)
        return Trainer(model_module.SimplificationModel(config), config, loader, loader, tmp_path / name)

    return make


def test_padding_is_ignored_in_labels(dataset):
    labels = dataset[0]["labels"]
    n_tokens = len(dataset.examples[0].target.split()) + 1  # + end of sequence
    assert (labels[:n_tokens] > 0).all()
    assert (labels[n_tokens:] == -100).all()


def test_checkpoint_round_trip(make_trainer, tmp_path):
    trained = make_trainer("a", save_every=2)
    trained.train()
    assert (tmp_path / "a" / "step_2.pt").exists() and (tmp_path / "a" / "step_4.pt").exists()

    resumed = make_trainer("b")
    resumed.load_checkpoint(tmp_path / "a" / "best.pt")
    assert resumed.state == trained.state
    assert resumed.state.global_step == 5
    expected = trained.model.state_dict()
    for name, value in resumed.model.state_dict().items():
        assert torch.equal(value, expected[name]), name


def test_learning_rate_warms_up_fully_and_every_batch_counts(make_trainer):
    trainer = make_trainer(gradient_accumulation=2, epochs=2, warmup_ratio=0.34)
    rates, step = [], trainer.optimizer.step

    def record(*args, **kwargs):
        rates.append(trainer.optimizer.param_groups[0]["lr"])
        return step(*args, **kwargs)

    trainer.optimizer.step = record
    trainer.train()
    assert len(rates) == 6  # 5 batches per epoch in groups of 2 = 3 steps, twice
    assert max(rates) == pytest.approx(5e-5)
    assert trainer.scheduler.get_last_lr()[0] == pytest.approx(0)
    assert all(p.grad is None for p in trainer.model.parameters())  # nothing left over


def test_training_does_not_generate_text(make_trainer, monkeypatch):
    trainer = make_trainer()
    monkeypatch.setattr(trainer.model.model, "generate", lambda *a, **k: pytest.fail("generated during training"))
    trainer._train_epoch()


def test_same_seed_gives_the_same_model(make_trainer):
    a, b = make_trainer("a").model.state_dict(), make_trainer("b").model.state_dict()
    assert all(torch.equal(a[k], b[k]) for k in a)


def test_section_weight_applies_to_each_example():
    torch.manual_seed(0)
    logits, labels = torch.randn(2, 4, 7), torch.tensor([[1, 2, -100, -100], [3, 4, 5, 6]])
    weights = {"deadlines": 2.0, "general": 0.5}
    first = section_weighted_loss(logits[:1], labels[:1], ["x"], {})
    second = section_weighted_loss(logits[1:], labels[1:], ["x"], {})
    both = section_weighted_loss(logits, labels, ["deadlines", "general"], weights)
    assert both.item() == pytest.approx((2.0 * first.item() + 0.5 * second.item()) / 2, rel=1e-5)


def test_metrics_reward_good_rewrites_and_notice_bad_ones():
    source = "The applicant shall submit the form no later than April 15, 2024. The fee is $25."
    good = compute_fact_metrics([source], ["You must send the form by April 15, 2024. The fee is $25."])
    bad = compute_fact_metrics([source], ["You must send the form by April 15, 2025. The fee is $250."])
    blank = compute_metrics([source], [""])
    assert good["values_kept"] == 1.0 and good["outputs_with_problems"] == 0
    assert bad["values_kept"] == 0.0 and bad["outputs_with_problems"] == 1
    assert blank["values_kept"] == 0.0 and blank["readability_improvement"] == 0.0


def test_simplify_covers_the_whole_document(make_trainer, monkeypatch):
    model = make_trainer().model
    seen = []
    monkeypatch.setattr(model, "generate", lambda ids, mask, beams=1: seen.extend(model.tokenizer.batch_decode(ids)) or ["ok"])
    text = " ".join(f"Sentence {i} has a few words in it." for i in range(40))
    model.simplify(text)
    assert len(seen) > 1
    assert " ".join(s.replace("simplify: ", "") for s in seen).split() == text.split()


@pytest.mark.parametrize("name", ["default", "test"])
def test_config_files_load(name):
    config = Config.from_yaml(f"{__file__}/../../configs/{name}.yaml".replace("test_training.py/../", ""))
    assert config.training.learning_rate == 5e-5


def test_unknown_settings_are_rejected(tmp_path):
    path = tmp_path / "c.yaml"
    path.write_text("training:\n  warmup_steps: 500\n", encoding="utf-8")
    with pytest.raises(ValueError, match="warmup_steps"):
        Config.from_yaml(path)
