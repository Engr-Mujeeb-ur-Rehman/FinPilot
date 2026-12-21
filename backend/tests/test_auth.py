import sqlite3

from conftest import ADMIN_CREDENTIALS, DEMO_CREDENTIALS, auth_header, login, register


# ---------------------------------------------------------------- registration


def test_register_returns_token_and_user(client):
    response = register(client, email="  Ana@Example.com ")
    assert response.status_code == 201
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["user"]["email"] == "ana@example.com"
    assert body["user"]["role"] == "user"
    assert body["user"]["full_name"] == "Ana Lee"

    me = client.get("/api/v1/auth/me", headers=auth_header(body["access_token"]))
    assert me.status_code == 200
    assert me.json()["email"] == "ana@example.com"


def test_register_creates_preferences_and_portfolio(client):
    token = register(client).json()["access_token"]
    prefs = client.get("/api/v1/preferences", headers=auth_header(token))
    assert prefs.status_code == 200
    assert prefs.json()["risk_level"] == "moderate"
    portfolios = client.get("/api/v1/portfolios", headers=auth_header(token)).json()
    assert len(portfolios) == 1 and portfolios[0]["holdings"] == []


def test_register_rejects_duplicate_email(client):
    assert register(client).status_code == 201
    duplicate = register(client, email="ANA@example.com")
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"]["code"] == "EMAIL_TAKEN"


def test_register_validates_input(client):
    assert register(client, email="not-an-email").json()["detail"]["code"] == "INVALID_EMAIL"
    assert register(client, password="short1").json()["detail"]["code"] == "WEAK_PASSWORD"
    assert register(client, password="lettersonly").json()["detail"]["code"] == "WEAK_PASSWORD"
    assert register(client, full_name=" ").json()["detail"]["code"] == "INVALID_NAME"


# ---------------------------------------------------------------- login/logout


def test_login_success_and_failure(client):
    register(client)
    bad = login(client, "ana@example.com", "WrongPass1")
    assert bad.status_code == 401
    assert bad.json()["detail"]["code"] == "INVALID_CREDENTIALS"

    unknown = login(client, "nobody@example.com", "Secret123")
    assert unknown.status_code == 401
    assert unknown.json()["detail"]["code"] == "INVALID_CREDENTIALS"

    good = login(client, "ANA@example.com", "Secret123")
    assert good.status_code == 200
    assert good.json()["user"]["last_login_at"] is not None


def test_logout_revokes_token(client):
    token = register(client).json()["access_token"]
    assert client.post("/api/v1/auth/logout", headers=auth_header(token)).status_code == 204
    after = client.get("/api/v1/auth/me", headers=auth_header(token))
    assert after.status_code == 401
    assert after.json()["detail"]["code"] == "SESSION_REVOKED"


def test_invalid_and_missing_tokens_are_rejected(client):
    assert client.get("/api/v1/auth/me").json()["detail"]["code"] == "AUTH_REQUIRED"
    bad = client.get("/api/v1/auth/me", headers=auth_header("not-a-jwt"))
    assert bad.status_code == 401
    assert bad.json()["detail"]["code"] == "INVALID_TOKEN"


def test_login_throttles_repeated_failures(client):
    register(client)
    for _ in range(5):
        assert login(client, "ana@example.com", "WrongPass1").status_code == 401
    blocked = login(client, "ana@example.com", "Secret123")
    assert blocked.status_code == 429
    assert blocked.json()["detail"]["code"] == "TOO_MANY_ATTEMPTS"


def test_admin_can_review_login_activity(client):
    register(client)
    assert login(client, "ana@example.com", "WrongPass1").status_code == 401
    assert login(client, "ana@example.com", "Secret123").status_code == 200
    user_token = login(client, "demo@finpilot.local", "Demo@12345").json()["access_token"]
    assert client.get("/api/v1/admin/login-events", headers=auth_header(user_token)).status_code == 403
    admin_token = login(client, "admin@finpilot.local", "Admin@12345").json()["access_token"]
    events = client.get("/api/v1/admin/login-events", headers=auth_header(admin_token))
    assert events.status_code == 200
    assert [(event["email"], event["outcome"]) for event in events.json() if event["email"] == "ana@example.com"][:2] == [("ana@example.com", "success"), ("ana@example.com", "failed")]
    assert "password" not in events.json()[0]


def test_change_password_and_other_sessions_revoked(client):
    first = register(client).json()["access_token"]
    second = login(client, "ana@example.com", "Secret123").json()["access_token"]

    wrong = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "nope", "new_password": "NewSecret456"},
        headers=auth_header(first),
    )
    assert wrong.json()["detail"]["code"] == "INVALID_CURRENT_PASSWORD"

    ok = client.post(
        "/api/v1/auth/change-password",
        json={"current_password": "Secret123", "new_password": "NewSecret456"},
        headers=auth_header(first),
    )
    assert ok.status_code == 204
    assert client.get("/api/v1/auth/me", headers=auth_header(first)).status_code == 200
    assert client.get("/api/v1/auth/me", headers=auth_header(second)).status_code == 401
    assert login(client, "ana@example.com", "Secret123").status_code == 401
    assert login(client, "ana@example.com", "NewSecret456").status_code == 200


def test_update_profile_name(client):
    token = register(client).json()["access_token"]
    updated = client.patch("/api/v1/auth/me", json={"full_name": "  Ana   Maria  "}, headers=auth_header(token))
    assert updated.status_code == 200
    assert updated.json()["full_name"] == "Ana Maria"


# ---------------------------------------------------------------- data isolation


def test_personal_routes_require_auth(client):
    assert client.get("/api/v1/preferences").status_code == 401
    assert client.get("/api/v1/portfolios").status_code == 401
    assert client.put("/api/v1/preferences", json={"risk_level": "aggressive"}).status_code == 401


def test_preferences_are_isolated_per_user(client):
    ana = register(client).json()["access_token"]
    bob = register(client, email="bob@example.com", full_name="Bob Ray").json()["access_token"]
    client.put("/api/v1/preferences", json={"risk_level": "aggressive"}, headers=auth_header(ana))
    assert client.get("/api/v1/preferences", headers=auth_header(ana)).json()["risk_level"] == "aggressive"
    assert client.get("/api/v1/preferences", headers=auth_header(bob)).json()["risk_level"] == "moderate"


def test_portfolio_of_another_user_is_hidden(client):
    demo = login(client, **DEMO_CREDENTIALS).json()["access_token"]
    demo_portfolio = client.get("/api/v1/portfolios", headers=auth_header(demo)).json()[0]
    assert demo_portfolio["holdings"][0]["ticker"] == "AAPL"

    ana = register(client).json()["access_token"]
    other = client.get(f"/api/v1/portfolios/{demo_portfolio['id']}", headers=auth_header(ana))
    assert other.status_code == 404


# ---------------------------------------------------------------- admin panel


def test_regular_user_cannot_access_admin(client):
    token = register(client).json()["access_token"]
    response = client.get("/api/v1/admin/users", headers=auth_header(token))
    assert response.status_code == 403
    assert response.json()["detail"]["code"] == "ADMIN_REQUIRED"
    assert client.get("/api/v1/admin/stats").status_code == 401


def test_admin_stats_and_user_listing(client):
    register(client)
    admin = login(client, **ADMIN_CREDENTIALS)
    assert admin.status_code == 200
    assert admin.json()["user"]["role"] == "admin"
    token = admin.json()["access_token"]

    stats = client.get("/api/v1/admin/stats", headers=auth_header(token)).json()
    assert stats["total_users"] == 3  # demo, admin, ana
    assert stats["admin_users"] == 1
    assert stats["total_holdings"] == 1

    users = client.get("/api/v1/admin/users", headers=auth_header(token)).json()
    assert {u["email"] for u in users} == {"demo@finpilot.local", "admin@finpilot.local", "ana@example.com"}
    found = client.get("/api/v1/admin/users", params={"search": "ANA"}, headers=auth_header(token)).json()
    assert [u["email"] for u in found] == ["ana@example.com"]
    admins = client.get("/api/v1/admin/users", params={"role": "admin"}, headers=auth_header(token)).json()
    assert [u["email"] for u in admins] == ["admin@finpilot.local"]


def test_admin_can_disable_and_reenable_user(client):
    user = register(client).json()
    user_token, user_id = user["access_token"], user["user"]["id"]
    admin = login(client, **ADMIN_CREDENTIALS).json()["access_token"]

    disabled = client.patch(f"/api/v1/admin/users/{user_id}", json={"is_active": False}, headers=auth_header(admin))
    assert disabled.status_code == 200
    assert disabled.json()["is_active"] is False
    assert client.get("/api/v1/auth/me", headers=auth_header(user_token)).status_code == 401
    blocked = login(client, "ana@example.com", "Secret123")
    assert blocked.status_code == 403
    assert blocked.json()["detail"]["code"] == "ACCOUNT_DISABLED"

    client.patch(f"/api/v1/admin/users/{user_id}", json={"is_active": True}, headers=auth_header(admin))
    assert login(client, "ana@example.com", "Secret123").status_code == 200


def test_admin_role_promotion_takes_effect_immediately(client):
    user = register(client).json()
    admin = login(client, **ADMIN_CREDENTIALS).json()["access_token"]
    client.patch(f"/api/v1/admin/users/{user['user']['id']}", json={"role": "admin"}, headers=auth_header(admin))
    assert client.get("/api/v1/admin/stats", headers=auth_header(user["access_token"])).status_code == 200


def test_admin_cannot_lock_themselves_out(client):
    admin = login(client, **ADMIN_CREDENTIALS).json()
    token, admin_id = admin["access_token"], admin["user"]["id"]
    for change in ({"role": "user"}, {"is_active": False}):
        response = client.patch(f"/api/v1/admin/users/{admin_id}", json=change, headers=auth_header(token))
        assert response.status_code == 400
        assert response.json()["detail"]["code"] == "CANNOT_MODIFY_SELF"
    assert client.delete(f"/api/v1/admin/users/{admin_id}", headers=auth_header(token)).status_code == 400


def test_admin_can_demote_another_admin(client):
    admin = login(client, **ADMIN_CREDENTIALS).json()
    admin_id = admin["user"]["id"]
    second = register(client).json()
    client.patch(f"/api/v1/admin/users/{second['user']['id']}", json={"role": "admin"}, headers=auth_header(admin["access_token"]))
    # Second admin demotes the first; now the second is the only admin left.
    demote = client.patch(f"/api/v1/admin/users/{admin_id}", json={"role": "user"}, headers=auth_header(second["access_token"]))
    assert demote.status_code == 200
    stats = client.get("/api/v1/admin/stats", headers=auth_header(second["access_token"])).json()
    assert stats["admin_users"] == 1


def test_admin_can_delete_user(client):
    user = register(client).json()
    admin = login(client, **ADMIN_CREDENTIALS).json()["access_token"]
    assert client.delete(f"/api/v1/admin/users/{user['user']['id']}", headers=auth_header(admin)).status_code == 204
    assert client.get(f"/api/v1/admin/users/{user['user']['id']}", headers=auth_header(admin)).status_code == 404
    assert login(client, "ana@example.com", "Secret123").status_code == 401


# ---------------------------------------------------------------- migration


def test_legacy_single_user_database_is_upgraded(tmp_path, monkeypatch):
    legacy_path = tmp_path / "legacy.sqlite3"
    connection = sqlite3.connect(legacy_path)
    connection.executescript(
        """
        CREATE TABLE users (id INTEGER PRIMARY KEY, display_name TEXT NOT NULL DEFAULT 'Demo User', created_at TEXT NOT NULL);
        INSERT INTO users (display_name, created_at) VALUES ('Demo User', '2026-11-01T00:00:00+00:00');
        """
    )
    connection.commit()
    connection.close()

    monkeypatch.setenv("FINPILOT_DB_PATH", str(legacy_path))
    from fastapi.testclient import TestClient

    from app.main import app

    with TestClient(app) as client:
        demo = login(client, **DEMO_CREDENTIALS)
        assert demo.status_code == 200
        assert demo.json()["user"]["id"] == 1
        assert login(client, **ADMIN_CREDENTIALS).status_code == 200
