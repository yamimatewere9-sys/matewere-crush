#!/usr/bin/env python3
"""Bundle Matewere Crush src/ into a single self-contained HTML file."""
import pathlib
import re

ROOT = pathlib.Path(__file__).parent
SRC = ROOT / "src"
DIST = ROOT / "dist"
DIST.mkdir(exist_ok=True)

html = (SRC / "index.html").read_text(encoding="utf-8")
css = (SRC / "style.css").read_text(encoding="utf-8")

# Inline CSS
html = html.replace(
    '<link rel="stylesheet" href="style.css" />',
    f"<style>\n{css}\n</style>"
)

# Inline JS scripts in order
for js_name in ["audio.js", "storage.js", "levels.js", "engine.js", "ui.js"]:
    js = (SRC / js_name).read_text(encoding="utf-8")
    tag = f'<script src="{js_name}"></script>'
    assert tag in html, f"Missing script tag {tag}"
    html = html.replace(tag, f"<script>\n// === {js_name} ===\n{js}\n</script>")

out = DIST / "index.html"
out.write_text(html, encoding="utf-8")
print(f"Built {out} ({out.stat().st_size / 1024:.1f} KB)")
