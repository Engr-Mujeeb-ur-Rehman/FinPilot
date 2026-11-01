from fastapi.testclient import TestClient

from app.main import app


def test_health() -> None:
    response = TestClient(app).get("/api/v1/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_invalid_stock_ticker_is_rejected() -> None:
    response = TestClient(app).get("/api/v1/stocks/INVALID$$")
    assert response.status_code == 400
    assert response.json()["detail"]["code"] == "INVALID_TICKER"
