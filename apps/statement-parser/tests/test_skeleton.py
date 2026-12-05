from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_answers_ok():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_parse_stub_accepts_multipart_and_reports_not_implemented():
    response = client.post(
        "/v1/parse",
        files={"file": ("statement.pdf", b"%PDF-1.7\n", "application/pdf")},
        data={"password": "secret", "today": "2026-12-05"},
    )
    assert response.status_code == 501
    assert response.json() == {
        "code": "not_implemented",
        "message": "Parsing is not built yet.",
    }


def test_openapi_documents_parse_endpoint():
    schema = client.get("/openapi.json").json()
    assert "/v1/parse" in schema["paths"]
    assert "/health" in schema["paths"]
