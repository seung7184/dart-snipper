import io
import pytest
from httpx import AsyncClient, ASGITransport
from main import app


@pytest.mark.asyncio
async def test_health():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.get("/api/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


@pytest.mark.asyncio
async def test_upload_pdf():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        fake_pdf = io.BytesIO(b"%PDF-1.4 fake content")
        resp = await client.post(
            "/api/upload",
            files={"file": ("test.pdf", fake_pdf, "application/pdf")},
        )
    assert resp.status_code == 200
    data = resp.json()
    assert data["filename"] == "test.pdf"
    assert data["type"] == "pdf"


@pytest.mark.asyncio
async def test_upload_rejects_wrong_type():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.post(
            "/api/upload",
            files={"file": ("test.txt", io.BytesIO(b"hello"), "text/plain")},
        )
    assert resp.status_code == 415


@pytest.mark.asyncio
async def test_list_files():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        resp = await client.get("/api/files")
    assert resp.status_code == 200
    assert isinstance(resp.json(), list)


@pytest.mark.asyncio
async def test_delete_file():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        fake_pdf = io.BytesIO(b"%PDF-1.4 fake content")
        upload = await client.post(
            "/api/upload",
            files={"file": ("todel.pdf", fake_pdf, "application/pdf")},
        )
        assert upload.status_code == 200
        resp = await client.delete("/api/files/todel.pdf")
    assert resp.status_code == 200
