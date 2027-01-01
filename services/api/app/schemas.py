from typing import Annotated, Literal

from pydantic import BaseModel, BeforeValidator, ConfigDict, Field, StringConstraints

PERSIAN_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


def latin_digits(value: object) -> object:
    """Usernames and invite codes are shown with Persian digits, so accept them typed that way too."""
    return value.translate(PERSIAN_DIGITS) if isinstance(value, str) else value


Username = Annotated[
    str, BeforeValidator(latin_digits),
    StringConstraints(strip_whitespace=True, to_lower=True, pattern=r"^[A-Za-z0-9_.]{3,32}$"),
]
Password = Annotated[str, Field(min_length=8, max_length=128)]
Name = Annotated[str, StringConstraints(strip_whitespace=True, min_length=2, max_length=60)]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Status = Literal["draft", "published"]


class Body(BaseModel):
    model_config = ConfigDict(extra="forbid")


Font = Literal["vazirmatn", "sahel", "samim", "shabnam", "naskh"]


class Register(Body):
    username: Username
    password: Password
    display_name: Name


class Login(Body):
    username: Annotated[str, BeforeValidator(latin_digits), StringConstraints(strip_whitespace=True, to_lower=True, max_length=32)]
    password: Annotated[str, Field(max_length=128)]


class Refresh(Body):
    refresh_token: str | None = None


class DeleteAccount(Body):
    password: Annotated[str, Field(max_length=128)]


class ChangePassword(Body):
    current_password: Annotated[str, Field(max_length=128)]
    new_password: Password


class TeacherRequestIn(Body):
    note: Annotated[str, Field(max_length=300)] = ""


class Decision(Body):
    approve: bool


class UserPatch(Body):
    is_active: bool


class CourseIn(Body):
    title: Title
    description: Annotated[str, Field(max_length=1000)] = ""


class CoursePatch(Body):
    title: Title | None = None
    description: Annotated[str, Field(max_length=1000)] | None = None
    status: Status | None = None


class Join(Body):
    code: Annotated[str, BeforeValidator(latin_digits), StringConstraints(strip_whitespace=True, to_upper=True, max_length=12)]


class TitleIn(Body):
    title: Title


class NodePatch(Body):
    title: Title | None = None
    status: Status | None = None


class ChapterOrder(Body):
    id: str
    topic_ids: list[str]


class Order(Body):
    chapters: Annotated[list[ChapterOrder], Field(max_length=200)]


class JobIn(Body):
    kind: Literal["manim", "scene_compile", "scene_video"]
    code: Annotated[str, Field(max_length=20_000)] = ""
    quality: Literal["preview", "final"] = "preview"
    source_job_id: str | None = None
