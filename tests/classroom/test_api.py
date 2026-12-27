"""Roles and routes over HTTP; correct answers never reach a student."""

import json

from deeptutor.services import auth as auth_service

CHOICE = {"type": "choice", "prompt": "1+1", "options": ["1", "2"], "answer": 1, "points": 2}
WRITTEN = {"type": "written", "prompt": "why", "points": 5}


def make_class(client, school):
    class_id = client("tina", "POST", "/classes", json={"name": "CS"}).json()["id"]
    added = client(
        "tina", "POST", f"/classes/{class_id}/students", json={"student_id": school.people["sam"]}
    )
    assert added.status_code == 200, added.text
    return class_id


def test_requires_login(client):
    assert client("", "GET", "/classes").status_code == 401


def test_hidden_without_multi_user_login(client, monkeypatch):
    monkeypatch.setattr(auth_service, "AUTH_ENABLED", False)
    assert client("root", "GET", "/classes").status_code == 404


def test_roles(client, school):
    class_id = make_class(client, school)
    for user in ("sam", "uma"):
        assert client(user, "POST", "/classes", json={"name": "x"}).status_code == 403
        assert client(user, "GET", "/students").status_code == 403
        assert client(user, "GET", "/knowledge-bases").status_code == 403
    assert client("tom", "GET", f"/classes/{class_id}").status_code == 403
    assert client("sue", "GET", f"/classes/{class_id}").status_code == 403
    assert client("sam", "DELETE", f"/classes/{class_id}").status_code == 403
    assert client("root", "PATCH", f"/classes/{class_id}", json={"name": "C"}).status_code == 200
    assert client("tina", "GET", "/knowledge-bases").json() == {"names": ["cs"]}
    assert "students" not in client("sam", "GET", f"/classes/{class_id}").json()
    teacher_view = client("tina", "GET", f"/classes/{class_id}").json()
    assert teacher_view["students"] == [{"id": school.people["sam"], "username": "sam"}]


def test_quiz_flow_never_leaks_answers(client, school):
    class_id = make_class(client, school)
    questions = [CHOICE, WRITTEN]
    created = client(
        "tina", "POST", f"/classes/{class_id}/quizzes", json={"title": "q", "questions": questions}
    )
    quiz_id = created.json()["id"]
    client("tina", "POST", f"/classes/{class_id}/bank", json=CHOICE)

    def student_views():
        paths = (
            f"/classes/{class_id}",
            f"/classes/{class_id}/bank",
            f"/quizzes/{quiz_id}",
            "/my/quizzes",
            "/my/progress",
        )
        for path in paths:
            response = client("sam", "GET", path)
            assert response.status_code == 200, (path, response.text)
            yield response.json()

    assert '"answer":' not in json.dumps(list(student_views()))
    assert client("sam", "GET", f"/classes/{class_id}/grades").status_code == 403

    for bad in ([True, "x"], ["1", "x"], [5, "x"], [1]):
        response = client("sam", "POST", f"/quizzes/{quiz_id}/submission", json={"answers": bad})
        assert response.status_code == 422, bad
    submitted = client("sam", "POST", f"/quizzes/{quiz_id}/submission", json={"answers": [1, "x"]})
    assert submitted.json()["status"] == "pending"
    again = client("sam", "POST", f"/quizzes/{quiz_id}/submission", json={"answers": [1, "x"]})
    assert again.status_code == 409
    edit = client("tina", "PUT", f"/quizzes/{quiz_id}", json={"title": "q", "questions": questions})
    assert edit.status_code == 409

    grades = client("tina", "GET", f"/classes/{class_id}/grades").json()["students"]
    assert grades[0]["username"] == "sam" and grades[0]["completion"] == 100
    submission_id = grades[0]["grades"][0]["id"]
    path = f"/submissions/{submission_id}/grades"
    assert client("sam", "PUT", path, json={"grades": {"1": 5}}).status_code == 403
    assert client("tina", "PUT", path, json={"grades": {"0": 1}}).status_code == 422
    assert client("tina", "PUT", path, json={"grades": {"1": 4}}).json()["score"] == 6
    assert client("tina", "DELETE", f"/classes/{class_id}").status_code == 200
    assert client("sam", "GET", "/my/progress").json() == {"classes": []}
