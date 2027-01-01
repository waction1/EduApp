"""Makes every number in a Manim video Persian, without changing the teacher's code.

* MathTex / Tex / DecimalNumber / axis numbers: XeLaTeX with the digits taken from Vazirmatn FD.
* Text / MarkupText: the default font is Vazirmatn FD (ASCII digits are drawn as Persian digits).

Latin letters, mathematical symbols and abbreviations are not changed.
"""
import os

from manim import MarkupText, Text, TexTemplate, config

FONT_DIR = os.environ.get("PERSIAN_FONT_DIR", "/usr/share/fonts/vazirmatn")
FAMILY = "Vazirmatn FD"
_installed = False


def tex_template() -> TexTemplate:
    font_dir = FONT_DIR.rstrip("/") + "/"
    options = f"[Path={font_dir},Extension=.ttf,BoldFont=Vazirmatn-FD-Bold]{{Vazirmatn-FD-Regular}}"
    return TexTemplate(
        tex_compiler="xelatex",
        output_format=".xdv",
        preamble="\n".join([
            r"\usepackage{amsmath}",
            r"\usepackage{amssymb}",
            r"\usepackage{mathspec}",
            rf"\setmainfont{options}",
            rf"\setmathfont(Digits){options}",
        ]),
    )


def _with_persian_font(cls: type) -> None:
    original = cls.__init__

    def init(self, text, *args, **kwargs):
        if kwargs.get("font") in (None, "", "Vazirmatn"):
            kwargs["font"] = FAMILY
        original(self, text, *args, **kwargs)

    cls.__init__ = init


def install() -> None:
    global _installed
    if _installed:
        return
    _installed = True
    config.tex_template = tex_template()
    _with_persian_font(Text)
    _with_persian_font(MarkupText)
