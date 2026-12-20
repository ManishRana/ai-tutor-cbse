"""Renders a chapter PDF to page images for scripts/transcribe-pages.ts.

    python scripts/render-pages.py books/pdf/ehve109.pdf ch09 books/pages
"""
import sys
from pathlib import Path

import pymupdf

if len(sys.argv) != 4:
    raise SystemExit("usage: render-pages.py <chapter.pdf> <chNN> <output folder>")
pdf, prefix, out = sys.argv[1], sys.argv[2], Path(sys.argv[3])
out.mkdir(parents=True, exist_ok=True)
for old in out.glob(f"{prefix}-p*.png"):
    old.unlink()
with pymupdf.open(pdf) as doc:
    for i, page in enumerate(doc, 1):
        page.get_pixmap(matrix=pymupdf.Matrix(1.8, 1.8)).save(out / f"{prefix}-p{i:02d}.png")
    print(f"{len(doc)} pages -> {out}")
