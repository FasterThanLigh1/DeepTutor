"""Seeded accounts and an HTTP client for the Shared Library and the reader."""

from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
import pymupdf
import pytest

from deeptutor.api.routers import auth, library, reading
from deeptutor.core.errors import AccessError
from deeptutor.services.auth import TokenPayload
from deeptutor.services.workspace.activity import WorkspaceActivityMiddleware
from tests.multi_user.conftest import as_user, make_user, mu_isolated_root, seed_user  # noqa: F401


def pdf_bytes(text: str = "Cells are the unit of life.") -> bytes:
    with pymupdf.open() as document:
        document.new_page().insert_text((72, 72), text)
        return document.tobytes()


@pytest.fixture
def people(seed_user):  # noqa: F811
    roles = {"root": "admin", "sam": "student", "uma": "user"}
    return {name: seed_user(name, role=role)["id"] for name, role in roles.items()}


@pytest.fixture
def client(people, monkeypatch):
    from deeptutor.multi_user.identity import get_user

    def decode(token):
        record = get_user(token)
        if record is None:
            return None
        return TokenPayload(username=token, role=record["role"], user_id=record["id"])

    monkeypatch.setattr(auth, "AUTH_ENABLED", True)
    monkeypatch.setattr("deeptutor.services.auth.AUTH_ENABLED", True)
    monkeypatch.setattr(auth, "decode_token", decode)

    app = FastAPI()
    app.add_middleware(WorkspaceActivityMiddleware)
    signed_in = [auth.Depends(auth.require_auth)]
    app.include_router(library.router, prefix="/api/library", dependencies=signed_in)
    app.include_router(reading.router, prefix="/api/reading", dependencies=signed_in)

    @app.exception_handler(AccessError)
    async def access_error(request: Request, exc: AccessError):
        return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)

    with TestClient(app) as test_client:

        def call(user: str, method: str, path: str, **kwargs):
            headers = {"Authorization": f"Bearer {user}"} if user else {}
            return test_client.request(method, f"/api{path}", headers=headers, **kwargs)

        call.app = app
        yield call


@pytest.fixture
def submit(client):
    def _submit(user: str = "sam", title: str = "Biology", content: bytes | None = None, **files):
        return client(
            user,
            "POST",
            "/library/books",
            data={"title": title, "author": "A. Author", "subject": "Science"},
            files={"file": ("biology.pdf", content or pdf_bytes(), "application/pdf"), **files},
        )

    return _submit


@pytest.fixture
def approved(client, submit):
    book_id = submit().json()["id"]
    assert client("root", "POST", f"/library/books/{book_id}/approve").status_code == 200
    return book_id
