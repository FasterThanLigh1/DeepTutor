"""Easy mode is saved per person, and the help contact for everyone."""

from __future__ import annotations

from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient
import pytest

from deeptutor.multi_user.easy_mode import (
    NEW_ACCOUNT_PREFERENCE,
    EasyModePreference,
    load_easy_mode,
    update_easy_mode,
)
from deeptutor.services.settings.support_contact import SupportContact, load_support_contact


@pytest.fixture
def client(seed_user, monkeypatch) -> TestClient:
    from deeptutor.api.routers import auth as auth_router
    from deeptutor.api.routers import settings as settings_router
    from deeptutor.multi_user.grants import learner_grant, save_grant
    from deeptutor.services.auth import TokenPayload

    seed_user("boss", role="admin")
    learner_id = seed_user("learner")["id"]
    people = {
        "alice": TokenPayload(username="alice", role="user", user_id="u_alice"),
        "learner": TokenPayload(username="learner", role="user", user_id=learner_id),
        "boss": TokenPayload(username="boss", role="admin", user_id="u_boss"),
        "chief": TokenPayload(username="chief", role="admin", user_id="u_chief"),
    }
    save_grant(learner_id, learner_grant(learner_id))
    monkeypatch.setattr(auth_router, "AUTH_ENABLED", True)
    monkeypatch.setattr(auth_router, "decode_token", people.get)
    app = FastAPI()
    app.include_router(
        settings_router.router,
        prefix="/api/settings",
        dependencies=[
            Depends(auth_router.require_auth),
            Depends(auth_router.require_learning_surface),
        ],
    )
    return TestClient(app)


def _as(person: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {person}"}


def test_an_existing_account_keeps_the_full_view_and_is_invited(mu_isolated_root):
    assert load_easy_mode("u_old") == EasyModePreference(
        enabled=False, text_size="normal", intro="invite"
    )


def test_only_new_accounts_start_in_easy_mode(mu_isolated_root, monkeypatch):
    from deeptutor.multi_user.identity import load_users
    from deeptutor.services import auth as auth_service

    monkeypatch.setattr(auth_service, "hash_password", lambda password: f"hash-{password}")
    auth_service.add_user("first", "secret")
    user_id = load_users("", "")["first"]["id"]
    assert load_easy_mode(user_id) == NEW_ACCOUNT_PREFERENCE

    update_easy_mode(user_id, enabled=False, intro="done")
    auth_service.add_user("first", "new-secret")
    assert load_easy_mode(user_id).enabled is False


def test_a_corrupt_file_falls_back_to_the_defaults(mu_isolated_root, caplog):
    update_easy_mode("u_alice", enabled=True)
    path = mu_isolated_root / "data" / "system" / "easy_mode" / "u_alice.json"
    path.write_text("{broken", encoding="utf-8")
    assert load_easy_mode("u_alice") == EasyModePreference()
    assert "unreadable" in caplog.text


def test_an_unsafe_account_id_is_refused(mu_isolated_root):
    with pytest.raises(ValueError):
        load_easy_mode("../auth/users")


def test_administrators_do_not_share_their_view(client):
    saved = client.put("/api/settings/easy-mode", json={"enabled": True}, headers=_as("boss"))
    assert saved.json() == {"enabled": True, "text_size": "normal", "intro": "invite"}
    assert client.get("/api/settings/easy-mode", headers=_as("chief")).json()["enabled"] is False


def test_a_restricted_learner_can_change_their_view_and_see_the_contact(client):
    saved = client.put(
        "/api/settings/easy-mode", json={"text_size": "larger"}, headers=_as("learner")
    )
    assert saved.status_code == 200
    assert saved.json()["text_size"] == "larger"
    assert client.get("/api/settings/support-contact", headers=_as("learner")).status_code == 200


def test_an_unknown_text_size_is_rejected(client):
    response = client.put(
        "/api/settings/easy-mode", json={"text_size": "huge"}, headers=_as("alice")
    )
    assert response.status_code == 422


def test_only_an_administrator_changes_the_contact(client):
    contact = {
        "name": " Sample Person ",
        "role": "Supporter",
        "department": "Learning support",
        "phone": "000 000 000",
        "email": "help@example.com",
        "address": "Room 1, Floor 2",
    }
    for person in ("alice", "learner"):
        refused = client.put("/api/settings/support-contact", json=contact, headers=_as(person))
        assert refused.status_code == 403
    assert load_support_contact() == SupportContact()

    client.put("/api/settings/support-contact", json=contact, headers=_as("boss"))
    seen = client.get("/api/settings/support-contact", headers=_as("alice")).json()
    assert seen == {**contact, "name": "Sample Person"}
