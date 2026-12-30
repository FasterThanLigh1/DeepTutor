"""Required and recommended classes: who they apply to, who joins, what students see."""

import pytest

# Fixtures imported from other test modules are "redefined" by each test that uses them.
# ruff: noqa: F811
from deeptutor.agents._shared.tool_composition import user_has_classes
from deeptutor.classroom import get_classroom_service
from deeptutor.core.errors import AccessError
from deeptutor.multi_user import identity
from deeptutor.tools.classroom import StudyGuidelineTool
from tests.classroom.test_tools import run
from tests.multi_user.test_profile_router import _auth, profile_client  # noqa: F401

ENGINEER = "Software Engineer"
QUESTION = {"type": "choice", "prompt": "p", "options": ["a", "b"], "answer": 1, "points": 1}


def set_job(username: str, job: str) -> None:
    identity.set_user_info(username, {"job": job})


def test_required_adds_matching_students_once_and_never_removes(school):
    root, sam, sue = (school.people[name] for name in ("root", "sam", "sue"))
    service = get_classroom_service()
    set_job("sam", "  software   ENGINEER ")
    set_job("tina", ENGINEER)
    class_id = school.new_class("CS")

    service.set_priority(root, class_id, "required", [ENGINEER])
    service.set_priority(root, class_id, "required", [ENGINEER])
    assert service.get_class(root, class_id)["students"] == [sam]
    assert [row["kind"] for row in service.list_notifications(sam)["items"]] == ["student_added"]
    assert service.my_classes(sue) == []

    service.set_priority(root, class_id, "none", [ENGINEER])
    detail = service.get_class(root, class_id)
    assert (detail["priority"], detail["jobs"], detail["students"]) == ("none", [], [sam])


def test_no_jobs_means_everyone_and_recommended_adds_nobody(school):
    root, sam, sue = (school.people[name] for name in ("root", "sam", "sue"))
    service = get_classroom_service()
    recommended, required = school.new_class("A"), school.new_class("B")
    service.set_priority(root, recommended, "recommended", [])
    service.set_priority(root, required, "required", [])

    assert service.get_class(root, required)["students"] == [sam, sue]
    assert service.get_class(root, recommended)["students"] == []
    assert service.my_classes(sam) == [
        {"id": required, "name": "B", "priority": "required", "member": True, "finished": False},
        {
            "id": recommended,
            "name": "A",
            "priority": "recommended",
            "member": False,
            "finished": False,
        },
    ]
    with pytest.raises(AccessError):
        service.get_class(sam, recommended)


def test_a_removed_student_returns_only_for_a_new_reason(school):
    root, sam = school.people["root"], school.people["sam"]
    service = get_classroom_service()
    set_job("sam", "Dev")
    class_id = school.new_class("CS")
    service.set_priority(root, class_id, "required", ["Dev", "QA"])
    service.remove_student(root, class_id, sam)

    set_job("sam", "QA")
    service.join_required_classes(sam, "Dev")
    assert service.get_class(root, class_id)["students"] == []
    service.join_required_classes(sam, "Chef")
    assert service.get_class(root, class_id)["students"] == [sam]


def test_only_admins_mark_a_class_or_see_the_mark(client, school):
    class_id = school.new_class("CS")
    set_job("sam", "dev")
    set_job("sue", "Dev")
    url, body = f"/classes/{class_id}/priority", {"priority": "recommended", "jobs": ["Dev"]}
    for user in ("tina", "sam"):
        assert client(user, "PUT", url, json=body).status_code == 403
        assert client(user, "GET", "/jobs").status_code == 403
    assert client("root", "PUT", url, json=body).status_code == 200
    assert client("root", "PUT", url, json={"priority": "urgent"}).status_code == 422
    assert client("root", "PUT", url, json=body | {"jobs": [" "]}).status_code == 422
    assert client("root", "GET", "/jobs").json() == {"jobs": ["Dev"]}
    assert client("root", "GET", f"/classes/{class_id}").json()["jobs"] == ["Dev"]
    assert "priority" not in client("tina", "GET", f"/classes/{class_id}").json()
    mine = client("sam", "GET", "/my/classes").json()["classes"]
    assert [(row["name"], row["member"]) for row in mine] == [("CS", False)]


def test_a_new_role_or_job_joins_the_required_classes(profile_client):
    http, users = profile_client
    admin, sam = users["alice"]["id"], users["sam"]["id"]
    service = get_classroom_service()
    for_all = service.create_class(admin, "All")["id"]
    for_devs = service.create_class(admin, "Devs")["id"]
    service.set_priority(admin, for_all, "required", [])
    service.set_priority(admin, for_devs, "required", ["Dev"])

    def joined():
        return [row["name"] for row in service.list_classes(sam)]

    role = http.put(
        "/api/auth/users/sam/role", headers=_auth("admin-token"), json={"role": "student"}
    )
    assert role.status_code == 200, role.text
    assert joined() == ["All"]
    info = http.put("/api/auth/profile/info", headers=_auth("standard-token"), json={"job": "dev"})
    assert info.status_code == 200, info.text
    assert joined() == ["All", "Devs"]


def test_a_job_is_saved_even_when_joining_fails(profile_client, monkeypatch):
    http, _ = profile_client

    def fail(*args):
        raise OSError("disk full")

    monkeypatch.setattr("deeptutor.classroom.join_required_classes", fail)
    response = http.put("/api/auth/profile/info", headers=_auth("user-token"), json={"job": "Dev"})
    assert response.status_code == 200
    assert response.json()["job"] == "Dev"


def test_the_ai_names_unfinished_required_classes_first(school, as_user):
    root, sam = school.people["root"], school.people["sam"]
    service = get_classroom_service()
    recommended, required = school.new_class("Algebra"), school.new_class("Safety")
    service.set_priority(root, recommended, "recommended", [])
    with as_user(sam, role="student"):
        assert user_has_classes()
        assert "Algebra (not in it yet" in run(StudyGuidelineTool())

    service.set_priority(root, required, "required", [])
    quiz = service.create_quiz(root, required, "Q", [QUESTION])["id"]
    with as_user(sam, role="student"):
        before = run(StudyGuidelineTool())
        service.submit_quiz(sam, quiz, [1])
        after = run(StudyGuidelineTool())
    assert "finish these first" in before
    assert before.index("Safety") < before.index("Algebra")
    assert f"/classes/{recommended}" not in before
    assert "finish these first" not in after and "Algebra" in after
