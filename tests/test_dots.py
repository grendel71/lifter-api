import uuid

import pytest

from api.leaderboard.requestclass import LifterResponse, calculate_dots


def lifter(bodyweight, squat=300, bench=200, deadlift=400):
    return LifterResponse(
        lifter_id=uuid.uuid4(),
        squat=squat,
        bench=bench,
        deadlift=deadlift,
        bodyweight=bodyweight,
    )


def test_dots_is_none_when_bodyweight_is_zero():
    resp = lifter(0)
    assert resp.dots is None
    assert resp.model_dump()["dots"] is None


def test_dots_known_value():
    # 500 kg total at 100 kg bodyweight (male) is ~307.7 DOTS.
    lbs = 1 / 0.45359237
    assert calculate_dots(round(500 * lbs), round(100 * lbs)) == pytest.approx(307.7, abs=0.5)


def test_dots_present_and_total_unchanged():
    resp = lifter(185)
    assert resp.total == 900
    assert resp.dots is not None and resp.dots > 0


def test_dots_heavier_lifter_scores_lower_for_same_total():
    assert lifter(150).dots > lifter(300).dots


def test_dots_bodyweight_is_clamped_to_stay_positive():
    assert calculate_dots(900, 9999) > 0
    assert calculate_dots(900, 1) > 0
