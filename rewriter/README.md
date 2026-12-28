# Rewriter

Trains FLAN-T5 to put legal text in plain words, then uses FactLocker to check that the dates, amounts and rules survived.

The training code works and is tested on a tiny model. It hasn't been trained at full size, so there are no results yet.

```bash
cd rewriter
pip install -r requirements.txt
pip install -e .

python scripts/train.py --config configs/test.yaml --create-dummy     # quick try with dummy data
python scripts/train.py --train-data train.jsonl --val-data val.jsonl # your own data
python scripts/inference.py --config configs/test.yaml --checkpoint checkpoints/best.pt --input letter.txt --check
python -m pytest
```

Your data is one JSON object per line with a `source` and a `target`, like in [these samples](examples/sample_documents/samples.jsonl). Use the same `--config` for training and inference. Real training needs a GPU.
