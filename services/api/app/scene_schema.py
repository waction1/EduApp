"""Strict server-side validation of scene3d JSON (version 1)."""
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from .formula import validate

Num = Annotated[float, Field(ge=-1000, le=1000, allow_inf_nan=False)]
Vec = Annotated[list[Num], Field(min_length=3, max_length=3)]
Ident = Annotated[str, Field(pattern=r"^[A-Za-z_][A-Za-z0-9_]{0,23}$")]
Short = Annotated[str, Field(max_length=120)]
Color = Annotated[str, Field(pattern=r"^#[0-9a-fA-F]{6}$")]
Time = Annotated[float, Field(ge=0, le=30)]
Element = Literal["H", "He", "Li", "Be", "B", "C", "N", "O", "F", "Ne", "Na", "Mg", "Al", "Si", "P", "S", "Cl", "Ar"]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Param(Strict):
    id: Ident
    label: Short
    unit: Annotated[str, Field(max_length=16)]
    min: Num
    max: Num
    step: Annotated[float, Field(gt=0, le=1000)]
    value: Num

    @model_validator(mode="after")
    def ordered(self) -> "Param":
        if not self.min <= self.value <= self.max:
            raise ValueError(f"مقدار پارامتر {self.id} بیرون از بازه است")
        return self


class SceneObject(Strict):
    id: Ident
    shape: Literal["sphere", "box", "cylinder"]
    position: Annotated[list[Annotated[str, Field(max_length=200)]], Field(min_length=3, max_length=3)]
    size: Annotated[float, Field(gt=0, le=10)]
    color: Color
    label: Short
    draggable: bool


class Goal(Strict):
    text: Short
    metric: Ident
    target: Num
    tolerance: Annotated[float, Field(ge=0, le=1000)]


class Chemistry(Strict):
    molecule: Literal["H2", "O2", "N2", "H2O", "CO2", "CH4", "NH3"] | None = None
    elements: Annotated[list[Element], Field(min_length=2, max_length=12)] | None = None
    element: Element | None = None
    reaction: Literal["water", "methane", "salt"] | None = None


class Interactions(Strict):
    rotate: bool
    zoom: bool
    drag: bool
    vectors: bool
    graph: bool


class CameraKey(Strict):
    t: Time
    position: Vec
    target: Vec


class ParamKey(Strict):
    t: Time
    id: Ident
    value: Num


class Label(Strict):
    t: Time
    end: Time
    text: Short
    position: Vec


class Subtitle(Strict):
    t: Time
    end: Time
    text: Annotated[str, Field(max_length=200)]


class Video(Strict):
    duration: Annotated[float, Field(ge=1, le=30)]
    fps: Literal[24, 30]
    camera: Annotated[list[CameraKey], Field(max_length=30)]
    params: Annotated[list[ParamKey], Field(max_length=60)]
    labels: Annotated[list[Label], Field(max_length=30)]
    subtitles: Annotated[list[Subtitle], Field(max_length=40)]


Template = Literal["projectile", "pendulum", "spring", "incline", "collision", "custom",
                   "molecule", "molecule_builder", "atom", "reaction"]
REQUIRED_PARAMS = {"projectile": {"v0", "angle", "g"}, "pendulum": {"length", "theta0", "g"},
                   "spring": {"mass", "k", "amplitude"}, "incline": {"angle", "mu", "mass", "g"},
                   "collision": {"m1", "m2", "v1", "v2", "e"}}
REQUIRED_CHEM = {"molecule": "molecule", "molecule_builder": "elements", "atom": "element", "reaction": "reaction"}
# physical parameters that would make the simulation meaningless (division by zero, sqrt of negative)
POSITIVE = {"g", "length", "mass", "k", "m1", "m2"}


class SceneDoc(Strict):
    version: Literal[1]
    template: Template
    title: Annotated[str, Field(min_length=1, max_length=120)]
    description: Annotated[str, Field(max_length=500)]
    duration: Annotated[float, Field(ge=1, le=30)]
    params: Annotated[list[Param], Field(max_length=12)]
    objects: Annotated[list[SceneObject], Field(max_length=40)]
    goal: Goal | None
    chemistry: Chemistry
    interactions: Interactions
    video: Video

    @model_validator(mode="after")
    def consistent(self) -> "SceneDoc":
        ids = [p.id for p in self.params]
        if len(ids) != len(set(ids)):
            raise ValueError("شناسه‌ی پارامتر تکراری است")
        missing = REQUIRED_PARAMS.get(self.template, set()) - set(ids)
        if missing:
            raise ValueError(f"پارامترهای لازم وجود ندارند: {', '.join(sorted(missing))}")
        for param in self.params:
            if self.template in REQUIRED_PARAMS and param.id in POSITIVE and param.min <= 0:
                raise ValueError(f"کمینه‌ی {param.id} باید مثبت باشد")
        need = REQUIRED_CHEM.get(self.template)
        if need and getattr(self.chemistry, need) is None:
            raise ValueError(f"مقدار {need} برای این قالب لازم است")
        for item in self.objects:
            for expression in item.position:
                validate(expression, set(ids) | {"t"})
        by_id = {p.id: p for p in self.params}
        for key in self.video.params:
            if key.id not in by_id or not by_id[key.id].min <= key.value <= by_id[key.id].max:
                raise ValueError(f"تغییر پارامتر {key.id} در timeline نامعتبر است")
        return self
