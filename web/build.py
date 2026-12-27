#!/usr/bin/env python
"""Build the website into web/dist. Needs only Python and, the first time, an internet connection.

    python web/build.py
    python -m http.server 8000 --directory web/dist

Third-party files are pinned to a version and checked against a hash, then served from our own site,
so the page never has to contact anyone else.
"""

import hashlib
import io
import json
import re
import shutil
import sys
import urllib.request
import zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

WEB = Path(__file__).resolve().parent
ROOT = WEB.parent
CACHE, DIST = WEB / ".cache", WEB / "dist"
SITE = "https://rashal10.github.io/LanguageSystemsLab/"  # the public address, for links in search results and shares

VENDOR = json.loads((WEB / "vendor.json").read_text(encoding="utf-8"))  # file name -> [address, sha256]

EXPERIMENTAL = {"obligation", "party", "condition"}


def fetch(name: str, url: str, sha256: str) -> Path:
    path = CACHE / f"{sha256[:16]}-{name}"
    if not path.exists():
        print("Downloading", name)
        data = urllib.request.urlopen(url, timeout=120).read()
        found = hashlib.sha256(data).hexdigest()
        if found != sha256:
            sys.exit(f"{name} does not match its expected hash.\n  expected {sha256}\n  found    {found}")
        path.write_bytes(data)
    return path


def engine_zip() -> bytes:
    """The FactLock package, with fixed timestamps so the same code gives the same file."""
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as z:
        for path in sorted((ROOT / "factlock" / "src" / "factlock").glob("*.py")):
            if path.name != "cli.py":
                z.writestr(zipfile.ZipInfo(f"factlock/{path.name}", (2020, 1, 1, 0, 0, 0)), path.read_bytes())
    return buffer.getvalue()


def accuracy() -> dict:
    """The first score on each held-out set, exactly as saved, with every miss and false alarm."""
    rounds = []
    for n in (1, 2):
        report = json.loads((ROOT / f"bench/reports/test-round{n}.json").read_text(encoding="utf-8"))
        with open(ROOT / f"bench/data/test-round{n}.jsonl", encoding="utf-8") as f:
            texts = {row["id"]: row for row in map(json.loads, f)}
        value_alarms = sum(any(a["kind"] not in EXPERIMENTAL for a in item["alarms"]) for item in report["false_alarms"])
        rounds.append({
            "pairs": report["pairs"],
            "planted": report["planted_errors"],
            "by_kind": report["by_kind"],
            "false_alarms": len(report["false_alarms"]),
            "false_alarms_values": value_alarms,
            "misses": [{"kind": m["kind"], "before": m["before"], "after": m["after"], "rewrite": texts[m["id"]]["rewrite"]}
                       for m in report["misses"]],
        })
    return {"rounds": rounds}


def pages() -> None:
    """Put every page into the shared layout. The first line of a page is a JSON comment with its title and description."""
    layout = (WEB / "layout.html").read_text(encoding="utf-8")
    script = (DIST / "app.js").read_text(encoding="utf-8").replace("./engine.js", "./engine.js?v=" + version("engine.js"))
    (DIST / "app.js").write_text(script, encoding="utf-8")
    urls = []
    for path in sorted((WEB / "pages").glob("*.html")):
        first, body = path.read_text(encoding="utf-8").split("\n", 1)
        info = json.loads(first.removeprefix("<!--").removesuffix("-->"))
        address = SITE + ("" if path.name == "index.html" else path.name)
        html = layout.replace("{{main}}", body.strip())
        values = {"title": info["title"], "description": info["description"], "page": path.stem, "address": address, "site": SITE,
                  "style_version": version("style.css"), "app_version": version("app.js")}
        for key, value in values.items():
            html = html.replace("{{%s}}" % key, value)
        html = html.replace(f'data-nav="{path.name}"', 'aria-current="page"')
        html = re.sub(r' data-nav="[^"]*"', "", html)
        if path.name == "404.html":  # shown at any address, so its links must be complete
            html = re.sub(r'(href|src)="(?!https?:|#)([^"]*)"', rf'\1="{SITE}\2"', html)
        else:
            urls.append(address)
        if "{{" in html:
            sys.exit(f"{path.name} has an unfilled placeholder")
        (DIST / path.name).write_text(html, encoding="utf-8")
    (DIST / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
                                      + "".join(f"<url><loc>{u}</loc></url>" for u in urls) + "</urlset>\n", encoding="utf-8")


def version(name: str) -> str:
    """Changes when the file does, so returning visitors never mix old and new files."""
    return hashlib.sha256((DIST / name).read_bytes()).hexdigest()[:10]


def main():
    CACHE.mkdir(exist_ok=True)
    with ThreadPoolExecutor(4) as pool:
        vendor = dict(zip(VENDOR, pool.map(lambda name: fetch(name, *VENDOR[name]), VENDOR)))
    shutil.rmtree(DIST, ignore_errors=True)
    shutil.copytree(WEB / "src", DIST)
    (DIST / "vendor").mkdir()
    for name, path in vendor.items():
        shutil.copyfile(path, DIST / "vendor" / name)
    (DIST / "factlock.zip").write_bytes(engine_zip())
    (DIST / "accuracy.json").write_text(json.dumps(accuracy(), ensure_ascii=False), encoding="utf-8")
    pages()
    (DIST / ".nojekyll").touch()
    size = sum(p.stat().st_size for p in DIST.rglob("*") if p.is_file())
    print(f"Built {DIST} ({size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
