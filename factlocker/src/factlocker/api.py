"""One entry point for the website: JSON in, JSON out."""

import json
from datetime import date

from . import advice, insights
from .compare import check
from .facts import extract
from .mutate import mutate
from .word import docx_from_base64

MAX_CHARS = 60_000  # about 20 pages; comparing takes longer the more facts there are
MAX_READ = 200_000  # reading one document is quick


def _due(data):
    day = insights.due_date(date.fromisoformat(data["event"]), data["count"], data["unit"], data.get("direction", "after"))
    return {"date": day.isoformat() if day else None, "weekend": bool(day and day.weekday() >= 5)}


def _read(data):
    text = data["text"]
    card = insights.action_card(text)
    for item in card["deadlines"]:
        item.update(advice.describe(item["quote"]["text"], item["fact"]["start"] - item["quote"]["start"]))
    return {"card": card, "traps": insights.traps(text), "costs": advice.costs(text), "sender": advice.sender(text)}


_ACTIONS = {
    "check": lambda d: check(d["source"], d["rewrite"]).to_dict(),
    "facts": lambda d: [{"kind": f.kind, "text": f.text, "start": f.start, "end": f.end} for f in extract(d["text"])],
    "plant": lambda d: [{"kind": m.kind, "text": m.text, "before": m.before, "after": m.after, "start": m.start}
                        for m in mutate(d["source"], d["rewrite"])],
    "actions": lambda d: insights.action_card(d["text"]),
    "traps": lambda d: insights.traps(d["text"]),
    "read": _read,
    "word": lambda d: {"text": docx_from_base64(d["file"])},
    "versions": lambda d: insights.compare_versions(d["old"], d["new"]),
    "due": _due,
    "calendar": lambda d: {"ics": insights.calendar_file(d["events"])},
}


def run(action: str, payload: str) -> str:
    data = json.loads(payload)
    limit = MAX_READ if action == "read" else MAX_CHARS
    for name, value in data.items():
        if name != "file" and isinstance(value, str) and len(value) > limit:
            return json.dumps({"error": f"This text is too long. The limit is {limit:,} characters."})
    try:
        return json.dumps(_ACTIONS[action](data))
    except ValueError as error:
        if action != "word":
            raise
        return json.dumps({"error": str(error)})
