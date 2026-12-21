from __future__ import annotations

from app.db.database import get_connection, utc_now
from app.db.repositories import save_prediction_idempotent
from app.ml.experiences import similar_experiences
from app.ml.predictor import ensure_registered_active_model
from app.services.feature_engineering import FEATURE_SCHEMA_VERSION, MODEL_FEATURE_COLUMNS


def test_similar_cases_use_only_same_users_prior_resolved_outcomes(client):
    model_id, _, _ = ensure_registered_active_model()
    user_one = client.post("/api/v1/auth/register", json={
        "full_name": "One", "email": "one@example.test", "password": "TestPass123!"
    }).json()
    user_two = client.post("/api/v1/auth/register", json={
        "full_name": "Two", "email": "two@example.test", "password": "TestPass123!"
    }).json()
    first_id = user_one["user"]["id"]
    second_id = user_two["user"]["id"]
    snapshot = {name: float(index + 1) / 100 for index, name in enumerate(MODEL_FEATURE_COLUMNS)}

    def save(owner, as_of, target, multiplier=1.0):
        record, _ = save_prediction_idempotent(
            user_id=owner, model_version_id=model_id, ticker="AAPL",
            as_of_session=as_of, target_session=target, as_of_close=100.0,
            predicted_direction=1, probability_up=0.55, is_calibrated=False,
            feature_schema_version=FEATURE_SCHEMA_VERSION,
            feature_snapshot={name: value * multiplier for name, value in snapshot.items()},
        )
        return record["id"]

    prior = save(first_id, "2026-07-01", "2026-07-02")
    query = save(first_id, "2026-07-06", "2026-07-07", 1.1)
    future = save(first_id, "2026-07-09", "2026-07-10")
    private = save(second_id, "2026-07-01", "2026-07-02")
    with get_connection() as connection:
        for prediction_id in (prior, future, private):
            connection.execute(
                "INSERT INTO prediction_outcomes (prediction_id, target_close, actual_direction, actual_return, is_correct, evaluated_at) VALUES (?, 102, 1, 0.02, 1, ?)",
                (prediction_id, utc_now()),
            )

    cases = similar_experiences(first_id, query)
    assert [case["id"] for case in cases] == [str(prior)]
    assert similar_experiences(second_id, query) == []
    response = client.get(
        f"/api/v1/experiences/similar?prediction_id={query}",
        headers={"Authorization": f"Bearer {user_one['access_token']}"},
    )
    assert response.status_code == 200
    assert [item["id"] for item in response.json()] == [str(prior)]
