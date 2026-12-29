"""Validator for motion formulas. Same grammar as packages/shared/src/formula.ts. No eval."""
import re

FUNCTIONS = {"sin": 1, "cos": 1, "tan": 1, "sqrt": 1, "abs": 1, "exp": 1, "log": 1, "floor": 1, "min": 2, "max": 2}
CONSTANTS = {"pi", "e"}
TOKEN = re.compile(r"\s*(?:(\d+(?:\.\d+)?|\.\d+)|([A-Za-z_]\w*)|([-+*/^(),]))", re.ASCII)


class FormulaError(ValueError):
    pass


def validate(source: str, variables: set[str]) -> None:
    if len(source) > 200:
        raise FormulaError("فرمول بیش از حد طولانی است")
    tokens: list[tuple[str, str]] = []
    position = 0
    text = source.rstrip()
    while position < len(text):
        match = TOKEN.match(text, position)
        if not match:
            raise FormulaError(f"نویسه‌ی غیرمجاز در فرمول: {source}")
        number, name, symbol = match.groups()
        tokens.append(("num", number) if number else ("name", name) if name else ("sym", symbol))
        position = match.end()
    index = 0

    def peek() -> str:
        return tokens[index][1] if index < len(tokens) else ""

    def take(expected: str = "") -> tuple[str, str]:
        nonlocal index
        if index >= len(tokens) or (expected and tokens[index][1] != expected):
            raise FormulaError(f"فرمول ناقص است: {source}")
        index += 1
        return tokens[index - 1]

    def expr(depth: int) -> None:
        if depth > 30:
            raise FormulaError("فرمول بیش از حد تودرتو است")
        term(depth)
        while peek() in ("+", "-"):
            take()
            term(depth)

    def term(depth: int) -> None:
        unary(depth)
        while peek() in ("*", "/"):
            take()
            unary(depth)

    def unary(depth: int) -> None:
        if depth > 30:
            raise FormulaError("فرمول بیش از حد تودرتو است")
        if peek() in ("+", "-"):
            take()
            unary(depth + 1)
            return
        atom(depth)
        if peek() == "^":
            take()
            unary(depth + 1)

    def atom(depth: int) -> None:
        kind, value = take()
        if kind == "num":
            return
        if kind == "name":
            if value in FUNCTIONS:
                take("(")
                expr(depth + 1)
                for _ in range(FUNCTIONS[value] - 1):
                    take(",")
                    expr(depth + 1)
                take(")")
                return
            if value in variables or value in CONSTANTS:
                return
            raise FormulaError(f"نام ناشناخته در فرمول: {value}")
        if value == "(":
            expr(depth + 1)
            take(")")
            return
        raise FormulaError(f"فرمول نامعتبر است: {source}")

    expr(0)
    if index != len(tokens):
        raise FormulaError(f"فرمول نامعتبر است: {source}")
