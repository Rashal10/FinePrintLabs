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
import os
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
REPO = os.environ.get("GITHUB_REPOSITORY", "FinePrintLabs/FinePrintLabs.github.io")  # GitHub fills this in when publishing, so renaming the repo is safe
OWNER, NAME = REPO.split("/")
HOST = f"{OWNER.lower()}.github.io"
SITE = f"https://{HOST}/" + ("" if NAME.lower() == HOST else f"{NAME}/")  # the public address, for links in search results and shares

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
    """The FactLocker package, with fixed timestamps so the same code gives the same file."""
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as z:
        for path in sorted((ROOT / "factlocker" / "src" / "factlocker").glob("*.py")):
            if path.name != "cli.py":
                z.writestr(zipfile.ZipInfo(f"factlocker/{path.name}", (2020, 1, 1, 0, 0, 0)), path.read_bytes())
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
    contracts = json.loads((ROOT / "bench/reports/contracts.json").read_text(encoding="utf-8"))
    return {"rounds": rounds, "contracts": contracts}


def pages() -> None:
    """Put every page into the shared layout. The first line of a page is a JSON comment with its title and description."""
    layout = (WEB / "layout.html").read_text(encoding="utf-8")
    stamp_scripts()
    urls = []
    for path in sorted((WEB / "pages").glob("*.html")):
        first, body = path.read_text(encoding="utf-8").split("\n", 1)
        info = json.loads(first.removeprefix("<!--").removesuffix("-->"))
        address = SITE + ("" if path.name == "index.html" else path.name)
        html = layout.replace("{{main}}", body.strip())
        values = {"title": info["title"], "description": info["description"], "page": path.stem, "address": address, "site": SITE, "repo": REPO,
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


def stamp_scripts() -> None:
    """Give our scripts and data one shared version in every address, so a page never mixes old and new files."""
    names = [p.name for p in sorted(DIST.glob("*.js")) if p.name != "sw.js"]
    data = ["factlocker.zip", "examples.json", "accuracy.json"]
    stamp = hashlib.sha256(b"".join((DIST / n).read_bytes() for n in names + data)).hexdigest()[:10]
    for name in names:
        script = (DIST / name).read_text(encoding="utf-8")
        script = re.sub(r'"\./(\w+\.js)"', rf'"./\1?v={stamp}"', script)
        script = re.sub(r'"(%s)"' % "|".join(map(re.escape, data)), rf'"\1?v={stamp}"', script)
        (DIST / name).write_text(script, encoding="utf-8")


def service_worker() -> None:
    """List what must be saved on the device for the site to open without internet."""
    stamp = re.search(r"\?v=(\w+)", (DIST / "app.js").read_text(encoding="utf-8"))[1]
    versioned = {"factlocker.zip", "examples.json", "accuracy.json"} | {p.name for p in DIST.glob("*.js")} - {"app.js"}
    shell = ["./"]
    for path in sorted(DIST.iterdir()):
        if path.is_dir() or path.name in ("sw.js", "404.html", "index.html", "sitemap.xml", "share.png", "sample-photo.jpg", ".nojekyll"):
            continue
        shell.append(path.name + (f"?v={stamp}" if path.name in versioned else f"?v={version(path.name)}" if path.name in ("app.js", "style.css") else ""))
    shell += ["vendor/sans.woff2", "vendor/serif.woff2"]
    reader = sorted("vendor/" + name for name in VENDOR if not name.endswith((".woff2", ".txt")))
    whole = hashlib.sha256(b"".join(p.read_bytes() for p in sorted(DIST.glob("*")) if p.is_file() and p.name != "sw.js")).hexdigest()[:10]
    script = (DIST / "sw.js").read_text(encoding="utf-8")
    for key, value in {"version": whole, "reader_version": hashlib.sha256(json.dumps(VENDOR, sort_keys=True).encode()).hexdigest()[:10],
                       "shell": json.dumps(shell), "reader": json.dumps(reader)}.items():
        script = script.replace("{{%s}}" % key, value)
    (DIST / "sw.js").write_text(script, encoding="utf-8")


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
    (DIST / "factlocker.zip").write_bytes(engine_zip())
    (DIST / "accuracy.json").write_text(json.dumps(accuracy(), ensure_ascii=False), encoding="utf-8")
    pages()
    service_worker()
    (DIST / ".nojekyll").touch()
    size = sum(p.stat().st_size for p in DIST.rglob("*") if p.is_file())
    print(f"Built {DIST} ({size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
