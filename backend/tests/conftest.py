import os
import sys
import tempfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Never touch the developer's real database or secret file during tests.
os.environ["FINPILOT_LIVE_NEWS"] = "0"
os.environ.pop("FINPILOT_HEADLINES_CSV", None)
_SESSION_DIR = Path(tempfile.mkdtemp(prefix="finpilot-tests-"))
os.environ["FINPILOT_DB_PATH"] = str(_SESSION_DIR / "session.sqlite3")
os.environ["FINPILOT_JWT_SECRET"] = "finpilot-test-secret-0123456789-abcdefghijklmnop"
for name in ("FINPILOT_ADMIN_EMAIL", "FINPILOT_ADMIN_PASSWORD", "FINPILOT_DEMO_EMAIL", "FINPILOT_DEMO_PASSWORD"):
    os.environ.pop(name, None)

ADMIN_CREDENTIALS = {"email": "admin@finpilot.local", "password": "Admin@12345"}
DEMO_CREDENTIALS = {"email": "demo@finpilot.local", "password": "Demo@12345"}


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("FINPILOT_DB_PATH", str(tmp_path / "test.sqlite3"))
    from app.api.auth import reset_login_throttle
    from app.main import app

    reset_login_throttle()
    with TestClient(app) as test_client:
        yield test_client
    reset_login_throttle()


def auth_header(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def register(client, email="ana@example.com", password="Secret123", full_name="Ana Lee"):
    return client.post(
        "/api/v1/auth/register",
        json={"full_name": full_name, "email": email, "password": password},
    )


def login(client, email, password):
    return client.post("/api/v1/auth/login", json={"email": email, "password": password})
