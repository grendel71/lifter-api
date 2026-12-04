import uuid
from typing import Annotated

from pydantic import BaseModel, ConfigDict, Field, computed_field

Lift = Annotated[int, Field(ge=0, lt=10000)]

LB_TO_KG = 0.45359237
# DOTS coefficients (male). The app has no sex field, so one formula is used.
_DOTS = (-307.75076, 24.0900756, -0.1918759221, 0.0007391293, -0.000001093)
_DOTS_BW_KG_RANGE = (40.0, 210.0)


def calculate_dots(total_lbs: int, bodyweight_lbs: int) -> float | None:
    """DOTS score from a total and bodyweight in lbs. None when bodyweight is unset."""
    if bodyweight_lbs <= 0:
        return None
    lo, hi = _DOTS_BW_KG_RANGE
    bw = min(max(bodyweight_lbs * LB_TO_KG, lo), hi)
    denom = sum(c * bw**i for i, c in enumerate(_DOTS))
    return round(total_lbs * LB_TO_KG * 500 / denom, 2)
Bodyweight = Annotated[int, Field(ge=0, lt=10000)]


class CreateUser(BaseModel):
    name: str
    username: str
    password: str
    invite_token: str


class UserResponse(BaseModel):
    user_id: uuid.UUID


class UserPublic(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    name: str


class Login(BaseModel):
    username: str
    password: str


class LifterResponse(BaseModel):
    lifter_id: uuid.UUID
    squat: int
    bench: int
    deadlift: int
    bodyweight: int

    @computed_field
    @property
    def total(self) -> int:
        try:
            return self.squat + self.bench + self.deadlift
        except:
            return 0

    @computed_field
    @property
    def dots(self) -> float | None:
        return calculate_dots(self.squat + self.bench + self.deadlift, self.bodyweight)


class UpdateUser(BaseModel):
    name: str | None = None
    squat: Lift | None = None
    bench: Lift | None = None
    deadlift: Lift | None = None
    bodyweight: Bodyweight | None = None
