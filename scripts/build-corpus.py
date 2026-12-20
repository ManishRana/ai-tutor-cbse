"""Builds corpus-src/*.md from the official NCERT chapter PDFs.

    python scripts/build-corpus.py books/class-5.json
    python scripts/build-corpus.py books/class-5.json --only hindi

PDFs are downloaded from ncert.nic.in into books/pdf/ and reused on the next
run. To use your own PDFs, put them there as <code><NN>.pdf (eemm101.pdf).
Existing corpus files are kept unless you pass --force, so hand-corrected
chapters are safe.
"""
import argparse
import http.client
import json
import re
import sys
import time
import unicodedata
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import pymupdf

ROOT = Path(__file__).resolve().parent.parent
PDF_DIR = ROOT / "books" / "pdf"
OUT_DIR = ROOT / "corpus-src"
URL = "https://ncert.nic.in/textbook/pdf/{}.pdf"


def is_pdf(data: bytes) -> bool:
    # NCERT answers an unknown code with status 200 and an HTML page
    return data[:4] == b"%PDF"


class ChapterError(Exception):
    """One chapter could not be built; the others carry on."""


def fetch(name: str) -> Path:
    path = PDF_DIR / f"{name}.pdf"
    if path.exists() and is_pdf(path.read_bytes()[:4]):
        return path
    data, error = b"", ""
    for attempt in range(10):
        # NCERT's server often drops the connection midway, so pick up from there
        request = urllib.request.Request(URL.format(name), headers={"Range": f"bytes={len(data)}-"} if data else {})
        try:
            with urllib.request.urlopen(request, timeout=30) as r:
                if data and r.status != 206:
                    data = b""
                size = len(data) + int(r.headers.get("Content-Length") or 0)
                try:
                    data += r.read()
                except http.client.IncompleteRead as e:
                    data += e.partial
            if data and not is_pdf(data):
                raise ChapterError("NCERT has no such PDF: check the book code and chapter count")
            if data and len(data) >= size:
                path.write_bytes(data)
                return path
            error = "connection dropped"
        except (OSError, http.client.HTTPException) as e:
            error = str(e)
        time.sleep(min(attempt + 1, 5))
    raise ChapterError(f"download failed ({error}): run again, or save the PDF as {path}")


def extract(path: Path) -> str:
    pages = []
    with pymupdf.open(path) as doc:
        for page in doc:
            lines = [s.strip() for s in page.get_text().splitlines()]
            lines = [s for s in lines if s and not re.fullmatch(r"Reprint \d{4}-\d{2}", s)]
            # a bare number at the top or bottom of a page is its page number
            if lines and re.fullmatch(r"\d{1,3}", lines[-1]):
                lines.pop()
            if lines and re.fullmatch(r"\d{1,3}", lines[0]):
                lines.pop(0)
            pages.append("\n".join(lines))
    return "\n\n".join(p for p in pages if p)


def slug(title: str) -> str:
    ascii_title = unicodedata.normalize("NFKD", title).encode("ascii", "ignore").decode().lower()
    return re.sub(r"[^a-z0-9]+", "-", ascii_title.replace("'", "")).strip("-") or "chapter"


def build(job: tuple[dict, int, str, bool]) -> tuple[bool, str]:
    book, number, title, force = job
    key = f"{book['subject']}-ch{number:02d}"
    existing = list(OUT_DIR.glob(f"{key}-*.md"))
    if existing and not force:
        return True, f"{key}  kept     {existing[0].name}"
    try:
        text = extract(fetch(f"{book['code']}{number:02d}"))
    except ChapterError as e:
        return False, f"{key}  FAILED   {e}"
    if len(text) < 500:
        return False, f"{key}  SKIPPED  almost no text in the PDF: transcribe it from page images (docs/other-classes.md)"
    for old in existing:
        old.unlink()
    out = OUT_DIR / f"{key}-{slug(title)}.md"
    out.write_text(f"# {title} (NCERT {book['title']} Ch {number})\n\n{text}\n", encoding="utf-8", newline="\n")
    return True, f"{key}  written  {out.name} ({len(text)} characters)"


def main() -> None:
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser()
    ap.add_argument("booklist", type=Path)
    ap.add_argument("--only", help="one subject key, e.g. hindi")
    ap.add_argument("--force", action="store_true", help="overwrite existing corpus files")
    args = ap.parse_args()
    PDF_DIR.mkdir(parents=True, exist_ok=True)
    OUT_DIR.mkdir(exist_ok=True)
    books = json.loads(args.booklist.read_text(encoding="utf-8"))["books"]
    jobs = [(b, i, t, args.force) for b in books if args.only in (None, b["subject"])
            for i, t in enumerate(b["chapters"], 1)]
    if not jobs:
        raise SystemExit("nothing to build: check --only against the book list")
    with ThreadPoolExecutor(max_workers=3) as pool:  # gentle on NCERT's server
        failed = 0
        for ok, line in pool.map(build, jobs):
            failed += not ok
            print(line, flush=True)
    if failed:
        raise SystemExit(f"\n{failed} chapter(s) not built, see above")


if __name__ == "__main__":
    main()
