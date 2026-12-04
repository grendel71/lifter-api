"""Run against a migrated scratch DB with TEST_PG_DSN=postgresql+asyncpg://... ."""

import asyncio
import os
import uuid

import httpx
import pytest
from sqlalchemy.engine import make_url


@pytest.mark.skipif(
    not os.environ.get("TEST_PG_DSN"),
    reason="Requires an explicit scratch TEST_PG_DSN",
)
def test_bodyweight_registration_and_partial_updates(monkeypatch):
    url = make_url(os.environ["TEST_PG_DSN"])
    for key, value in {
        "PG_USER": url.username,
        "PG_PASSWORD": url.password,
        "PG_HOST": url.host,
        "PG_PORT": str(url.port or 5432),
        "PG_DB_NAME": url.database,
        "PRIVKEY": "bodyweight-test-signing-key-not-for-production",
        "MAX_INVITE_HOURS": "24",
    }.items():
        monkeypatch.setenv(key, value)

    from api.main import app
    from api.leaderboard.db import engine
    from api.leaderboard.users import create_invite_token, create_jwt_token

    async def scenario():
        user_id = None
        headers = {}
        try:
            async with httpx.AsyncClient(
                transport=httpx.ASGITransport(app=app), base_url="http://test"
            ) as client:
                response = await client.post(
                    "/api/v1/users",
                    json={
                        "name": "Bodyweight test",
                        "username": f"bodyweight-{uuid.uuid4().hex}",
                        "password": "test-password",
                        "invite_token": create_invite_token(uuid.uuid4()),
                    },
                )
                assert response.status_code == 201, response.text
                user_id = response.json()["user_id"]
                headers = {"Authorization": f"Bearer {create_jwt_token(user_id)}"}
                performance_url = f"/api/v1/users/{user_id}/performance"
                update_url = f"/api/v1/users/{user_id}/updatePerformance"

                response = await client.get(performance_url)
                assert response.status_code == 200, response.text
                assert response.json()["bodyweight"] == 0

                response = await client.put(
                    update_url, headers=headers, json={"bodyweight": 185}
                )
                assert response.status_code == 200, response.text
                response = await client.get(performance_url)
                assert response.json()["bodyweight"] == 185
                assert response.json()["total"] == 0

                response = await client.put(
                    update_url, headers=headers, json={"name": "Renamed"}
                )
                assert response.status_code == 200, response.text
                assert (await client.get(performance_url)).json()["bodyweight"] == 185

                response = await client.put(
                    update_url,
                    headers=headers,
                    json={"bodyweight": None, "bench": 225},
                )
                assert response.status_code == 200, response.text
                performance = (await client.get(performance_url)).json()
                assert performance["bodyweight"] == 185
                assert performance["total"] == 225

                for invalid in (-1, 10000, 185.5):
                    response = await client.put(
                        update_url, headers=headers, json={"bodyweight": invalid}
                    )
                    assert response.status_code == 422, response.text
                assert (await client.get(performance_url)).json()["bodyweight"] == 185

                admin_token = create_jwt_token(uuid.uuid4(), "Admin")
                admin_headers = {"Authorization": f"Bearer {admin_token}"}
                response = await client.put(
                    update_url, headers=admin_headers, json={"bodyweight": 190}
                )
                assert response.status_code == 200, response.text
                assert (await client.get(performance_url)).json()["bodyweight"] == 190

                response = await client.put(
                    update_url, headers=headers, json={"bodyweight": 0}
                )
                assert response.status_code == 200, response.text
                assert (await client.get(performance_url)).json()["bodyweight"] == 0
        finally:
            if user_id is not None:
                async with httpx.AsyncClient(
                    transport=httpx.ASGITransport(app=app), base_url="http://test"
                ) as client:
                    await client.delete(f"/api/v1/users/{user_id}", headers=headers)
            await engine.dispose()

    asyncio.run(scenario())
