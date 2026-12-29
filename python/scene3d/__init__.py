"""scene3d: describe an interactive 3D physics/chemistry scene in Python.

The library only produces versioned JSON (see docs/scene3d.md); it never renders.

    from scene3d import Scene
    scene = Scene.projectile("پرتاب توپ")
    scene.param("angle", value=45)
    scene.goal("برد را به ۳۰ متر برسان", metric="range", target=30, tolerance=1)
"""
from __future__ import annotations

from typing import Any, Sequence

__all__ = ["Scene", "SCHEMA_VERSION"]
SCHEMA_VERSION = 1

# id: (label, unit, min, max, step, default)
_PARAMS: dict[str, dict[str, tuple[str, str, float, float, float, float]]] = {
    "projectile": {
        "v0": ("سرعت اولیه", "m/s", 1, 40, 1, 20),
        "angle": ("زاویه پرتاب", "°", 5, 85, 1, 45),
        "g": ("شتاب گرانش", "m/s²", 1, 25, 0.1, 9.8),
    },
    "pendulum": {
        "length": ("طول آونگ", "m", 0.5, 6, 0.1, 2),
        "theta0": ("زاویه اولیه", "°", 2, 80, 1, 30),
        "g": ("شتاب گرانش", "m/s²", 1, 25, 0.1, 9.8),
    },
    "spring": {
        "mass": ("جرم", "kg", 0.1, 10, 0.1, 1),
        "k": ("ثابت فنر", "N/m", 1, 100, 1, 20),
        "amplitude": ("دامنه", "m", 0.2, 3, 0.1, 1.5),
    },
    "incline": {
        "angle": ("زاویه سطح", "°", 0, 60, 1, 30),
        "mu": ("ضریب اصطکاک", "", 0, 1.5, 0.05, 0.2),
        "mass": ("جرم", "kg", 0.5, 20, 0.5, 2),
        "g": ("شتاب گرانش", "m/s²", 1, 25, 0.1, 9.8),
    },
    "collision": {
        "m1": ("جرم اول", "kg", 0.5, 10, 0.5, 2),
        "m2": ("جرم دوم", "kg", 0.5, 10, 0.5, 1),
        "v1": ("سرعت اول", "m/s", 0, 10, 0.5, 4),
        "v2": ("سرعت دوم", "m/s", -10, 0, 0.5, -2),
        "e": ("ضریب بازگشت", "", 0, 1, 0.05, 1),
    },
    "custom": {},
    "molecule": {},
    "molecule_builder": {},
    "atom": {},
    "reaction": {},
}


def _vec(value: Sequence[float | str], name: str) -> list[Any]:
    items = list(value)
    if len(items) != 3:
        raise ValueError(f"{name} باید سه مؤلفه داشته باشد")
    return items


class Scene:
    def __init__(self, template: str, title: str, description: str = "", duration: float = 6):
        if template not in _PARAMS:
            raise ValueError(f"قالب ناشناخته: {template}")
        self.template = template
        self.title = title
        self.description = description
        self.duration = duration
        self._params = {
            key: {"id": key, "label": v[0], "unit": v[1], "min": v[2], "max": v[3], "step": v[4], "value": v[5]}
            for key, v in _PARAMS[template].items()
        }
        self._objects: list[dict[str, Any]] = []
        self._goal: dict[str, Any] | None = None
        self._chem: dict[str, Any] = {}
        self._options = {"rotate": True, "zoom": True, "drag": True, "vectors": True, "graph": True}
        self._video: dict[str, Any] = {"duration": 8, "fps": 30, "camera": [], "params": [],
                                       "labels": [], "subtitles": []}

    # ---- templates
    @classmethod
    def projectile(cls, title: str, **kw: Any) -> "Scene":
        return cls("projectile", title, **kw)

    @classmethod
    def pendulum(cls, title: str, **kw: Any) -> "Scene":
        return cls("pendulum", title, **kw)

    @classmethod
    def spring(cls, title: str, **kw: Any) -> "Scene":
        return cls("spring", title, **kw)

    @classmethod
    def incline(cls, title: str, **kw: Any) -> "Scene":
        return cls("incline", title, **kw)

    @classmethod
    def collision(cls, title: str, **kw: Any) -> "Scene":
        return cls("collision", title, **kw)

    @classmethod
    def custom(cls, title: str, **kw: Any) -> "Scene":
        return cls("custom", title, **kw)

    @classmethod
    def molecule(cls, title: str, name: str = "H2O", **kw: Any) -> "Scene":
        scene = cls("molecule", title, **kw)
        scene._chem = {"molecule": name}
        return scene

    @classmethod
    def molecule_builder(cls, title: str, elements: Sequence[str] = ("H", "H", "O"), **kw: Any) -> "Scene":
        scene = cls("molecule_builder", title, **kw)
        scene._chem = {"elements": list(elements)}
        return scene

    @classmethod
    def atom(cls, title: str, element: str = "C", **kw: Any) -> "Scene":
        scene = cls("atom", title, **kw)
        scene._chem = {"element": element}
        return scene

    @classmethod
    def reaction(cls, title: str, name: str = "water", **kw: Any) -> "Scene":
        scene = cls("reaction", title, **kw)
        scene._chem = {"reaction": name}
        return scene

    # ---- content
    def param(self, id: str, *, value: float | None = None, min: float | None = None,
              max: float | None = None, step: float | None = None,
              label: str | None = None, unit: str | None = None) -> "Scene":
        if id not in self._params:
            if None in (value, min, max):
                raise ValueError(f"پارامتر جدید {id} به value و min و max نیاز دارد")
            self._params[id] = {"id": id, "label": label or id, "unit": unit or "", "step": step or 1}
        updates = {"value": value, "min": min, "max": max, "step": step, "label": label, "unit": unit}
        self._params[id].update({k: v for k, v in updates.items() if v is not None})
        return self

    def object(self, id: str, *, shape: str = "sphere", position: Sequence[float | str] = (0, 0, 0),
               size: float = 0.5, color: str = "#f59e0b", label: str = "", draggable: bool = False) -> "Scene":
        """position items may be numbers or formulas of t and parameter ids, e.g. "2*cos(t)"."""
        self._objects.append({"id": id, "shape": shape, "position": [str(p) for p in _vec(position, "position")],
                              "size": size, "color": color, "label": label, "draggable": draggable})
        return self

    def goal(self, text: str, *, metric: str, target: float, tolerance: float = 0.5) -> "Scene":
        self._goal = {"text": text, "metric": metric, "target": target, "tolerance": tolerance}
        return self

    def interactions(self, **flags: bool) -> "Scene":
        unknown = set(flags) - set(self._options)
        if unknown:
            raise ValueError(f"تعامل ناشناخته: {', '.join(unknown)}")
        self._options.update(flags)
        return self

    # ---- video timeline
    def video(self, duration: float = 8, fps: int = 30) -> "Scene":
        self._video.update(duration=duration, fps=fps)
        return self

    def camera(self, t: float, position: Sequence[float], target: Sequence[float] = (0, 0, 0)) -> "Scene":
        self._video["camera"].append({"t": t, "position": _vec(position, "position"), "target": _vec(target, "target")})
        return self

    def set_param(self, t: float, id: str, value: float) -> "Scene":
        self._video["params"].append({"t": t, "id": id, "value": value})
        return self

    def label(self, t: float, end: float, text: str, position: Sequence[float] = (0, 0, 0)) -> "Scene":
        self._video["labels"].append({"t": t, "end": end, "text": text, "position": _vec(position, "position")})
        return self

    def subtitle(self, t: float, end: float, text: str) -> "Scene":
        self._video["subtitles"].append({"t": t, "end": end, "text": text})
        return self

    def to_dict(self) -> dict[str, Any]:
        return {
            "version": SCHEMA_VERSION, "template": self.template, "title": self.title,
            "description": self.description, "duration": self.duration,
            "params": list(self._params.values()), "objects": self._objects, "goal": self._goal,
            "chemistry": self._chem, "interactions": self._options, "video": self._video,
        }
