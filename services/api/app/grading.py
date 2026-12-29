"""Pure grading rules. Essay questions are scored by the teacher."""
import math
from typing import Any


def auto_score(question: dict[str, Any], answer: Any) -> float:
    points = float(question["points"])
    kind = question["type"]
    if answer is None or kind == "essay":
        return 0.0
    if kind == "choice":
        return points if type(answer) is int and answer == question["answer"] else 0.0
    if kind == "boolean":
        return points if type(answer) is bool and answer == question["answer"] else 0.0
    if isinstance(answer, bool) or not isinstance(answer, (int, float)) or not math.isfinite(answer):
        return 0.0
    return points if abs(answer - question["answer"]) <= question.get("tolerance", 0) + 1e-9 else 0.0


def total(questions: list[dict[str, Any]], answers: dict[str, Any], manual: dict[str, float]) -> tuple[float, bool]:
    """Returns (score, pending_manual_grading)."""
    score, pending = 0.0, False
    for question in questions:
        qid = question["id"]
        if question["type"] == "essay":
            if qid in manual:
                score += manual[qid]
            elif str(answers.get(qid) or "").strip():
                pending = True
        else:
            score += auto_score(question, answers.get(qid))
    return round(score, 4), pending
