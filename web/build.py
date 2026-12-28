#!/usr/bin/env python
"""Build the website into web/dist. Needs only Python and, the first time, an internet connection.

    python web/build.py
    python -m http.server 8001 --directory web/dist

Third-party files are pinned to a version and checked against a hash, then served from our own site,
so the app never has to contact anyone else.
"""

import hashlib
import http.client
import json
import os
import re
import shutil
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

WEB = Path(__file__).resolve().parent
CACHE, DIST = WEB / ".cache", WEB / "dist"
HOST = os.environ.get("VERCEL_PROJECT_PRODUCTION_URL")  # Vercel fills in the public address
SITE = f"https://{HOST}/" if HOST else "http://localhost:8001/"
VENDOR = json.loads((WEB / "vendor.json").read_text(encoding="utf-8"))  # file name -> [address, sha256]
CSP = (
    "default-src 'none'; "
    "script-src 'self' 'wasm-unsafe-eval'; style-src 'self'; img-src 'self' blob: data:; "
    "font-src 'self' blob: data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; base-uri 'none'; form-action 'none'"
)
NOT_SAVED = {"sw.js", "404.html", "index.html", "share.png"}


def download(name: str, url: str) -> bytes:
    """Servers sometimes refuse or drop a request for a moment, so try a few times before giving up."""
    for wait in (2, 5, 10, None):
        try:
            return urllib.request.urlopen(url, timeout=60).read()
        except (OSError, http.client.HTTPException) as error:
            if wait is None:
                sys.exit(f"Could not download {name} from {url}\n  {error}")
            print(f"{name}: {error}. Trying again in {wait} seconds")
            time.sleep(wait)


def fetch(name: str, url: str, sha256: str) -> Path:
    path = CACHE / f"{sha256[:16]}-{name}"
    if not path.exists():
        print("Downloading", name)
        data = download(name, url)
        found = hashlib.sha256(data).hexdigest()
        if found != sha256:
            sys.exit(f"{name} does not match its expected hash.\n  expected {sha256}\n  found    {found}")
        path.write_bytes(data)
    return path


def ours() -> list[Path]:
    """Our own files, without the vendor folder."""
    return [p for p in sorted(DIST.rglob("*")) if p.is_file() and "vendor" not in p.relative_to(DIST).parts]


def needed(*start: Path) -> list[Path]:
    """These scripts and everything they import, so the browser can fetch them all at once."""
    found, todo = [], list(start)
    while todo:
        path = todo.pop().resolve()
        if path not in found:
            found.append(path)
            todo += [
                path.parent / name
                for name in re.findall(r'from "(\.[^"?]+)', path.read_text(encoding="utf-8"))
            ]
    return sorted(found)


def stamp() -> str:
    """Give scripts, styles and data one shared version in every address, so a page never mixes old and new files."""
    version = hashlib.sha256(b"".join(p.read_bytes() for p in ours())).hexdigest()[:10]
    for path in DIST.rglob("*.js"):
        if path.name == "sw.js" or "vendor" in path.relative_to(DIST).parts:
            continue
        text = path.read_text(encoding="utf-8")
        text = re.sub(r'(["`])(\.{1,2}/[\w/${}-]+\.js)\1', rf"\1\2?v={version}\1", text)
        text = re.sub(r'"(data/\w+\.json)"', rf'"\1?v={version}"', text)
        path.write_text(text, encoding="utf-8")
    values = {"csp": CSP, "site": SITE} | {
        name: f"{name}?v={version}" for name in ("style.css", "home.css", "early.js", "app.js", "home.js")
    }
    core = [
        p.relative_to(DIST.resolve()).as_posix() for p in needed(DIST / "app.js", DIST / "views" / "today.js")
    ]
    values["preload"] = "\n".join(
        f'<link rel="modulepreload" href="{name}?v={version}">' for name in core if name != "app.js"
    )
    for path in DIST.glob("*.html"):
        html = re.sub(r"{{([\w.]+)}}", lambda m: values[m[1]], path.read_text(encoding="utf-8"))
        path.write_text(html, encoding="utf-8")
    return version


def service_worker(version: str) -> None:
    """List what must be saved on the device for the app to open without internet."""
    shell = ["./"]
    for path in ours():
        name = path.relative_to(DIST).as_posix()
        if name not in NOT_SAVED and path.suffix != ".txt":
            shell.append(name + (f"?v={version}" if path.suffix in (".js", ".css", ".json") else ""))
    reader = sorted("vendor/" + name for name in VENDOR if not name.endswith(".txt"))
    script = (DIST / "sw.js").read_text(encoding="utf-8")
    values = {
        "__VERSION__": version,
        "__READER_VERSION__": hashlib.sha256(json.dumps(VENDOR, sort_keys=True).encode()).hexdigest()[:10],
        "__SHELL__": json.dumps(shell),
        "__READER__": json.dumps(reader),
    }
    for key, value in values.items():
        script = script.replace(key, value)
    (DIST / "sw.js").write_text(script, encoding="utf-8")


def main():
    CACHE.mkdir(exist_ok=True)
    with ThreadPoolExecutor(4) as pool:
        vendor = dict(zip(VENDOR, pool.map(lambda name: fetch(name, *VENDOR[name]), VENDOR)))
    DIST.mkdir(exist_ok=True)
    for old in DIST.iterdir():  # empty the folder but keep it: a local server may have it open
        shutil.rmtree(old) if old.is_dir() else old.unlink()
    shutil.copytree(WEB / "src", DIST, dirs_exist_ok=True)
    (DIST / "vendor").mkdir()
    for name, path in vendor.items():
        shutil.copyfile(path, DIST / "vendor" / name)
    service_worker(stamp())
    size = sum(p.stat().st_size for p in DIST.rglob("*") if p.is_file())
    print(f"Built {DIST} ({size / 1e6:.1f} MB)")


if __name__ == "__main__":
    main()
