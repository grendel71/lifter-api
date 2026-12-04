import uuid

import pytest
from pydantic import ValidationError

from api.leaderboard.requestclass import LifterResponse, UpdateUser
from api.leaderboard.schema import Lifter


@pytest.mark.parametrize("bodyweight", [-1, 10000, 185.5])
def test_bodyweight_rejects_values_outside_integer_lbs_range(bodyweight):
    with pytest.raises(ValidationError):
        UpdateUser(bodyweight=bodyweight)


@pytest.mark.parametrize("bodyweight", [0, 185, 9999])
def test_bodyweight_accepts_integer_lbs_in_range(bodyweight):
    update = UpdateUser(bodyweight=bodyweight)
    assert update.model_dump(exclude_unset=True, exclude_none=True) == {
        "bodyweight": bodyweight
    }


@pytest.mark.parametrize(
    "payload", [{"name": "New name"}, {"name": "New name", "bodyweight": None}]
)
def test_omitted_or_null_bodyweight_preserves_partial_updates(payload):
    update = UpdateUser(**payload)
    assert update.model_dump(exclude_unset=True, exclude_none=True) == {
        "name": "New name"
    }


def test_lifter_response_returns_bodyweight_without_adding_it_to_total():
    response = LifterResponse(
        lifter_id=uuid.uuid4(), squat=315, bench=225, deadlift=405, bodyweight=185
    )
    assert response.model_dump()["bodyweight"] == 185
    assert response.total == 945
    assert response.model_dump()["total"] == 945


def test_lifter_bodyweight_column_has_persistent_zero_server_default():
    column = Lifter.__table__.columns["bodyweight"]
    assert not column.nullable
    assert column.type.python_type is int
    assert column.server_default.arg == "0"
