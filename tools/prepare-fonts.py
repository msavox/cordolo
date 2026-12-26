#!/usr/bin/env python3
"""Cut the panel's fonts down to the characters it can need (requires fonttools).

Usage: tools/prepare-fonts.py <folder with the full fonts>
Takes the full Inter-Regular, Inter-Bold, Michroma-Regular and ChakraPetch-Bold
and writes ui/fonts/. Inter, which draws everything, keeps Latin, Greek, Cyrillic
and the common symbols; the title faces keep Latin. Both keep whatever else
ui/ uses. build.py uses the committed fonts; run this again after adding a
language in another script the fonts have.
"""
import sys
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = Path(__file__).resolve().parent.parent


def spans(*pairs):
    return {c for first, last in pairs for c in range(first, last + 1)}


LATIN = spans((0x20, 0x7E), (0xA0, 0x17F), (0x2010, 0x2027), (0x20AC, 0x20AC))
WIDE = spans((0x20, 0x7E), (0xA0, 0x24F), (0x300, 0x52F), (0x1E00, 0x1EFF), (0x2000, 0x22FF), (0x25A0, 0x27BF))
FACES = {"Inter-Regular.ttf": WIDE, "Inter-Bold.ttf": WIDE, "Michroma-Regular.ttf": LATIN, "ChakraPetch-Bold.ttf": LATIN}

used = {ord(c) for p in (ROOT / "ui").iterdir() if p.suffix in (".js", ".qml") for c in p.read_text() if ord(c) > 126}
for name, wanted in FACES.items():
    source = Path(sys.argv[1]) / name
    font = TTFont(source, recalcTimestamp=False)
    options = subset.Options()
    options.name_IDs = ["*"]
    cutter = subset.Subsetter(options)
    cutter.populate(unicodes=wanted | used)
    cutter.subset(font)
    target = ROOT / "ui/fonts" / name
    before = source.stat().st_size
    font.save(target)
    print("%s: %d -> %d bytes" % (name, before, target.stat().st_size))
