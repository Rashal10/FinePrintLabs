"""One entry point for the website: JSON in, JSON out."""

import json
from datetime import date

from . import insights
from .compare import check
from .facts import extract
from .mutate import mutate

MAX_CHARS = 40_000  # about 15 pages; the check runs in the page and must not freeze it


def _due(data):
    day = insights.due_date(date.fromisoformat(data["event"]), data["count"], data["unit"], data.get("direction", "after"))
    return {"date": day.isoformat() if day else None, "weekend": bool(day and day.weekday() >= 5)}


_ACTIONS = {
    "check": lambda d: check(d["source"], d["rewrite"]).to_dict(),
    "facts": lambda d: [{"kind": f.kind, "text": f.text, "start": f.start, "end": f.end} for f in extract(d["text"])],
    "plant": lambda d: [{"kind": m.kind, "text": m.text, "before": m.before, "after": m.after, "start": m.start}
                        for m in mutate(d["source"], d["rewrite"])],
    "actions": lambda d: insights.action_card(d["text"]),
    "traps": lambda d: insights.traps(d["text"]),
    "read": lambda d: [insights.action_card(d["text"]), insights.traps(d["text"])],
    "versions": lambda d: insights.compare_versions(d["old"], d["new"]),
    "due": _due,
    "calendar": lambda d: {"ics": insights.calendar_file(d["events"])},
}


def run(action: str, payload: str) -> str:
    data = json.loads(payload)
    for value in data.values():
        if isinstance(value, str) and len(value) > MAX_CHARS:
            return json.dumps({"error": f"This text is too long. The limit is {MAX_CHARS:,} characters."})
    return json.dumps(_ACTIONS[action](data))
