"""Seeded accounts and a shared knowledge base on an isolated deployment tree."""

from __future__ import annotations

from types import SimpleNamespace

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
import pytest

from deeptutor.api.routers import auth, classroom
from deeptutor.classroom import get_classroom_service
from deeptutor.core.errors import AccessError
from deeptutor.multi_user import grants, knowledge_access
from deeptutor.services.auth import TokenPayload
from deeptutor.services.workspace.activity import WorkspaceActivityMiddleware
from tests.multi_user.conftest import as_user, make_user, mu_isolated_root, seed_user  # noqa: F401


@pytest.fixture
def people(seed_user):  # noqa: F811
    """username -> user id, one account per role used by the tests."""
    roles = {
        "root": "admin",
        "tina": "teacher",
        "tom": "teacher",
        "sam": "student",
        "sue": "student",
        "uma": "user",
    }
    return {name: seed_user(name, role=role)["id"] for name, role in roles.items()}


@pytest.fixture
def school(people, monkeypatch):
    """``cs`` and ``secret`` are admin KBs; only ``cs`` is shared with tina."""
    admin_kbs = SimpleNamespace(list_knowledge_bases=lambda: ["cs", "secret"])
    monkeypatch.setattr(knowledge_access, "admin_kb_manager", lambda: admin_kbs)

    def share(*names: str) -> None:
        grant = grants.empty_grant(people["tina"])
        grant["knowledge_bases"] = [{"resource_id": f"admin:kb:{name}"} for name in names]
        grants.save_grant(people["tina"], grant)

    def new_class(name: str, teacher: str = "tina") -> str:
        service = get_classroom_service()
        class_id = service.create_class(people["root"], name)["id"]
        service.set_teacher(people["root"], class_id, people[teacher])
        return class_id

    share("cs")
    return SimpleNamespace(people=people, share_with_tina=share, new_class=new_class)


@pytest.fixture
def client(school, monkeypatch):
    from deeptutor.multi_user.identity import get_user

    def decode(token):
        record = get_user(token)
        if record is None:
            return None
        return TokenPayload(username=token, role=record["role"], user_id=record["id"])

    monkeypatch.setattr(auth, "AUTH_ENABLED", True)
    monkeypatch.setattr("deeptutor.services.auth.AUTH_ENABLED", True)
    monkeypatch.setattr(auth, "decode_token", decode)
    monkeypatch.setattr(classroom, "is_pocketbase_enabled", lambda: False)

    app = FastAPI()
    app.add_middleware(WorkspaceActivityMiddleware)
    app.include_router(
        classroom.router,
        prefix="/api/classroom",
        dependencies=[auth.Depends(auth.require_auth)],
    )

    @app.exception_handler(AccessError)
    async def access_error(request: Request, exc: AccessError):
        return JSONResponse({"detail": exc.detail}, status_code=exc.status_code)

    with TestClient(app) as test_client:

        def call(user: str, method: str, path: str, **kwargs):
            headers = {"Authorization": f"Bearer {user}"} if user else {}
            return test_client.request(method, f"/api/classroom{path}", headers=headers, **kwargs)

        yield call
