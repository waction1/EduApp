"""Builds the derived fonts (needs fonttools):

* NotoNaskh-FD-{Regular,Bold}.ttf : Noto Naskh Arabic with ASCII digits drawn as Persian digits
* Digits-{Regular,Bold}.ttf       : digits-only subset of Vazirmatn FD, used to override KaTeX/MathLive digits

python scripts/make_fonts.py [--noto-dir /usr/share/fonts/truetype/noto]
"""
import argparse
import pathlib

from fontTools import subset
from fontTools.ttLib import TTFont

FONTS = pathlib.Path(__file__).resolve().parents[1] / "apps/mobile/assets/fonts"


def farsi_digits(source: pathlib.Path, target: pathlib.Path) -> None:
    font = TTFont(source)
    for table in font["cmap"].tables:
        if not table.isUnicode():
            continue
        for digit in range(10):
            glyph = table.cmap.get(0x06F0 + digit)
            if glyph:
                table.cmap[0x30 + digit] = glyph
    font.save(target)


def digits_only(source: pathlib.Path, target: pathlib.Path) -> None:
    options = subset.Options()
    options.layout_features = []
    options.name_IDs = ["*"]
    font = subset.load_font(source, options)
    subsetter = subset.Subsetter(options)
    subsetter.populate(unicodes=range(0x30, 0x3A))
    subsetter.subset(font)
    subset.save_font(font, target, options)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--noto-dir", default="/usr/share/fonts/truetype/noto")
    noto = pathlib.Path(parser.parse_args().noto_dir)
    for weight in ("Regular", "Bold"):
        digits_only(FONTS / f"Vazirmatn-FD-{weight}.ttf", FONTS / f"Digits-{weight}.ttf")
        source = noto / f"NotoNaskhArabic-{weight}.ttf"
        if source.exists():
            farsi_digits(source, FONTS / f"NotoNaskh-FD-{weight}.ttf")
        else:
            print(f"skipped Noto Naskh {weight}: {source} not found")


if __name__ == "__main__":
    main()
