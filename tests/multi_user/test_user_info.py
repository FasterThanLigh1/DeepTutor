"""User information: storage, the two routes, and what teachers receive."""

from __future__ import annotations

import pytest

# Fixtures imported from other test modules are "redefined" by each test that uses them.
# ruff: noqa: F811
from deeptutor.multi_user import identity
from tests.classroom.conftest import client, people, school  # noqa: F401
from tests.multi_user.test_profile_router import _auth, profile_client  # noqa: F401

KEYS = ("full_name", "company", "department", "job")
EMPTY = dict.fromkeys(KEYS, "")
INFO = {"full_name": "Nguyễn Văn An", "company": "NHG", "department": "IT", "job": "Dev"}


def stored(username: str) -> dict[str, str]:
    row = next(u for u in identity.list_user_info() if u["username"] == username)
    return {key: row[key] for key in KEYS}


def test_storage_trims_limits_and_clears(mu_isolated_root):
    identity.save_user("an", "h")
    assert stored("an") == EMPTY
    assert identity.set_user_info("an", INFO | {"full_name": "  Nguyễn Văn An "})
    assert stored("an") == INFO
    with pytest.raises(ValueError):
        identity.set_user_info("an", {"job": "x" * 101})
    assert stored("an") == INFO
    assert identity.set_user_info("an", {"job": "x" * 100})
    assert stored("an") == EMPTY | {"job": "x" * 100}
    assert identity.set_user_info("nobody", INFO) is False


def test_account_changes_keep_the_information(mu_isolated_root):
    identity.save_user("boss", "h")
    identity.save_user("an", "h")
    identity.set_user_info("an", INFO)
    identity.save_user("an", "h2")
    identity.set_password("an", "h3")
    identity.set_role("an", "teacher")
    identity.set_avatar("an", "icon:cat:red")
    assert stored("an") == INFO


def test_users_edit_their_own_and_admins_edit_anyone(profile_client):
    client, _ = profile_client
    own = client.put(
        "/api/auth/profile/info", headers=_auth("user-token"), json=INFO | {"job": " Dev "}
    )
    assert own.status_code == 200, own.text
    assert own.json() == INFO
    profile = client.get("/api/auth/profile", headers=_auth("user-token")).json()
    assert {key: profile[key] for key in KEYS} == INFO

    edited = client.put(
        "/api/auth/users/bob/info", headers=_auth("admin-token"), json={"company": "Acme"}
    )
    assert edited.status_code == 200, edited.text
    assert stored("bob") == EMPTY | {"company": "Acme"}
    listed = client.get("/api/auth/users", headers=_auth("admin-token")).json()
    assert next(u for u in listed if u["username"] == "bob")["company"] == "Acme"


def test_routes_refuse_bad_requests(profile_client):
    client, _ = profile_client
    url = "/api/auth/users/sam/info"
    assert client.put(url, json=INFO).status_code == 401
    assert client.put("/api/auth/profile/info", json=INFO).status_code == 401
    assert client.put(url, headers=_auth("user-token"), json=INFO).status_code == 403
    assert client.put(url, headers=_auth("standard-token"), json=INFO).status_code == 403
    too_long = {"full_name": "x" * 101}
    assert client.put(url, headers=_auth("admin-token"), json=too_long).status_code == 422
    missing = client.put("/api/auth/users/nobody/info", headers=_auth("admin-token"), json=INFO)
    assert missing.status_code == 404
    assert stored("sam") == EMPTY


def test_pocketbase_mode_has_no_user_information(profile_client, monkeypatch):
    import deeptutor.api.routers.auth as auth_router

    client, _ = profile_client
    monkeypatch.setattr(auth_router, "POCKETBASE_ENABLED", True)
    profile = client.get("/api/auth/profile", headers=_auth("user-token")).json()
    assert profile["full_name"] is None
    response = client.put("/api/auth/profile/info", headers=_auth("user-token"), json=INFO)
    assert response.status_code == 400


def test_teachers_receive_only_the_full_name(client, school):
    identity.set_user_info("sam", INFO)
    class_id = school.new_class("CS")
    sam = school.people["sam"]
    client("tina", "POST", f"/classes/{class_id}/students", json={"student_id": sam})

    choice = {"type": "choice", "prompt": "1+1", "options": ["1", "2"], "answer": 1, "points": 2}
    quiz = client(
        "tina", "POST", f"/classes/{class_id}/quizzes", json={"title": "q", "questions": [choice]}
    ).json()
    client("sam", "POST", f"/quizzes/{quiz['id']}/submission", json={"answers": [1]})

    rows = [
        client("tina", "GET", "/students").json()["students"],
        client("tina", "GET", f"/classes/{class_id}").json()["students"],
        client("tina", "GET", f"/classes/{class_id}/guideline").json()["students"],
        client("tina", "GET", f"/classes/{class_id}/grades").json()["students"],
    ]
    for students in rows:
        row = next(r for r in students if r["username"] == "sam")
        assert row["full_name"] == INFO["full_name"]
        assert not {"company", "department", "job"} & set(row)

    certificate = client(
        "tina",
        "POST",
        f"/classes/{class_id}/certificates",
        json={"student_id": sam, "full_name": "Printed Name", "program": "CS"},
    )
    assert certificate.status_code == 200, certificate.text
    assert certificate.json()["full_name"] == "Printed Name"
    identity.set_user_info("sam", INFO | {"full_name": "Renamed"})
    listed = client("tina", "GET", "/certificates").json()["certificates"]
    assert [c["full_name"] for c in listed] == ["Printed Name"]
