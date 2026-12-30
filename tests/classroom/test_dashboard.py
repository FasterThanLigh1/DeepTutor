"""The dashboards list open work and results, only for the classes a person manages."""

import sqlite3

import pytest

from deeptutor.classroom.service import ClassroomService

CHOICE = {"type": "choice", "prompt": "1+1", "options": ["1", "2"], "answer": 1, "points": 1}
WRITTEN = {"type": "written", "prompt": "Why?", "points": 3}
PAST, FUTURE = "2020-01-01", "2999-01-01"


def get(client, user, path="/dashboard"):
    response = client(user, "GET", path)
    assert response.status_code == 200, response.text
    return response.json()


def new_quiz(client, class_id, *questions, title="Essay", due_on=None):
    body = {"title": title, "questions": list(questions), "due_on": due_on}
    response = client("tina", "POST", f"/classes/{class_id}/quizzes", json=body)
    assert response.status_code == 200, response.text
    return response.json()["id"]


def submit(client, user, quiz_id, *answers):
    body = {"answers": list(answers)}
    return client(user, "POST", f"/quizzes/{quiz_id}/submission", json=body).json()["id"]


def grade(client, submission_id, points):
    body = {"grades": {"1": points}}
    assert client("tina", "PUT", f"/submissions/{submission_id}/grades", json=body).is_success


def students(rows):
    return [row["username"] for row in rows]


def kinds(client, user):
    return [item["kind"] for item in get(client, user, "/notifications")["items"]]


@pytest.fixture
def class_id(client, school):
    """Tina's class with sam and sue."""
    class_id = school.new_class("CS")
    for name in ("sam", "sue"):
        body = {"student_id": school.people[name]}
        client("tina", "POST", f"/classes/{class_id}/students", json=body)
    return class_id


def test_work_moves_from_marking_to_certificate(client, school, class_id):
    submission_id = submit(client, "sam", new_quiz(client, class_id, CHOICE, WRITTEN), 1, "x")
    board = get(client, "tina")
    assert [row["submission_id"] for row in board["to_mark"]] == [submission_id]
    assert board["certificates_due"] == []

    grade(client, submission_id, 3)
    board = get(client, "tina")
    assert board["to_mark"] == []
    assert students(board["certificates_due"]) == ["sam"]

    certificate = {"student_id": school.people["sam"], "full_name": "Sam"}
    client("tina", "POST", f"/classes/{class_id}/certificates", json=certificate)
    assert get(client, "tina")["certificates_due"] == []


def test_only_quizzes_past_their_due_date_are_overdue(client, class_id):
    first = new_quiz(client, class_id, CHOICE, title="First", due_on=PAST)
    second = new_quiz(client, class_id, CHOICE, title="Second", due_on=FUTURE)
    new_quiz(client, class_id, CHOICE, title="No date")
    submit(client, "sam", first, 1)
    overdue = get(client, "tina")["overdue"]
    assert [(row["username"], row["quiz_titles"]) for row in overdue] == [("sue", ["First"])]

    client("tina", "PUT", f"/quizzes/{second}/due-date", json={"due_on": PAST})
    overdue = get(client, "tina")["overdue"]
    assert [(row["username"], len(row["quiz_titles"])) for row in overdue] == [
        ("sue", 2),
        ("sam", 1),
    ]
    client("tina", "PUT", f"/quizzes/{first}/due-date", json={"due_on": None})
    assert get(client, "sam", f"/quizzes/{first}")["due_on"] is None


def test_due_dates_are_checked_and_belong_to_the_teacher(client, class_id):
    path = f"/quizzes/{new_quiz(client, class_id, CHOICE)}/due-date"
    assert client("tina", "PUT", path, json={"due_on": "soon"}).status_code == 422
    assert client("tom", "PUT", path, json={"due_on": PAST}).status_code == 403
    assert client("sam", "PUT", path, json={"due_on": FUTURE}).status_code == 403


def test_results_show_the_average_and_the_hardest_question(client, class_id):
    quiz_id = new_quiz(client, class_id, CHOICE, WRITTEN)
    grade(client, submit(client, "sam", quiz_id, 1, "x"), 1)
    submit(client, "sue", quiz_id, 0, "x")
    result = get(client, "tina")["quiz_results"][0]
    # Sam has 2 of 4 points; Sue's written answer is not graded yet.
    assert result["average"] == 50
    assert result["hardest"] == {"prompt": "Why?", "average": 33}
    quiz = get(client, "tina", f"/quizzes/{quiz_id}")
    assert (quiz["average"], quiz["question_averages"]) == (50, [50, 33])
    assert "question_averages" not in get(client, "sam", f"/quizzes/{quiz_id}")


def test_people_who_left_the_class_are_not_counted(client, school, class_id):
    submit(client, "sam", new_quiz(client, class_id, WRITTEN), "x")
    client("tina", "DELETE", f"/classes/{class_id}/students/{school.people['sam']}")
    board = get(client, "tina")
    assert (board["to_mark"], board["quiz_results"]) == ([], [])
    assert board["classes"][0]["submitted"] == 0


def test_marking_notifies_the_teacher_once_and_the_student_when_done(client, class_id):
    quiz_id = new_quiz(client, class_id, CHOICE, WRITTEN)
    sam, sue = (submit(client, name, quiz_id, 1, "x") for name in ("sam", "sue"))
    assert kinds(client, "tina").count("answers_to_mark") == 1
    notice = get(client, "tina", "/notifications")["items"][0]
    assert (notice["quiz_title"], notice["submission_id"]) == ("Essay", sam)

    grade(client, sam, 2)
    grade(client, sam, 3)  # A corrected grade is not news.
    assert kinds(client, "sam") == ["quiz_graded", "student_added"]
    assert get(client, "sam", "/notifications")["items"][0]["quiz_id"] == quiz_id
    assert kinds(client, "sue") == ["student_added"]
    assert "answers_to_mark" in kinds(client, "tina")
    grade(client, sue, 0)
    assert "answers_to_mark" not in kinds(client, "tina")


def test_multiple_choice_quizzes_notify_nobody(client, class_id):
    submit(client, "sam", new_quiz(client, class_id, CHOICE), 1)
    assert kinds(client, "tina") == ["teacher_assigned"]
    assert kinds(client, "sam") == ["student_added"]


def test_each_role_gets_its_own_dashboard(client, school, class_id):
    school.new_class("Maths", teacher="tom")
    client("root", "POST", "/classes", json={"name": "Physics"})
    submit(client, "sam", new_quiz(client, class_id, WRITTEN, due_on=PAST), "x")

    assert [row["name"] for row in get(client, "tina")["classes"]] == ["CS"]
    overview = get(client, "root", "/overview")
    teachers = [row["teacher"] and row["teacher"]["username"] for row in overview["classes"]]
    assert teachers == ["tina", "tom", None]
    assert (overview["classes"][0]["to_mark"], overview["classes"][0]["overdue"]) == (1, 1)
    assert (overview["students"], len(overview["teachers"])) == (2, 2)

    assert client("root", "GET", "/dashboard").status_code == 403
    assert client("tina", "GET", "/overview").status_code == 403
    assert client("sam", "GET", "/dashboard").status_code == 403
    shown = {user: get(client, user, "/classes")["dashboard"] for user in ("root", "tina", "sam")}
    assert shown == {"root": "admin", "tina": "teacher", "sam": None}


def test_a_database_from_before_due_dates_still_opens(tmp_path):
    path = tmp_path / "classroom.db"
    with sqlite3.connect(path) as old:
        old.execute(
            "CREATE TABLE classes (id TEXT PRIMARY KEY, name TEXT, owner TEXT, "
            "knowledge_bases TEXT NOT NULL DEFAULT '{}')"
        )
        old.execute(
            "CREATE TABLE quizzes (id TEXT PRIMARY KEY, class_id TEXT, title TEXT, questions TEXT)"
        )
        old.execute("INSERT INTO classes (id, name, owner) VALUES ('c', 'CS', 't')")
        old.execute("INSERT INTO quizzes VALUES ('q', 'c', 'Old', '[]')")
    service = ClassroomService(path, {"t": "teacher"}.get, lambda user, name: True)
    assert service.get_quiz("t", "q")["due_on"] is None
    service.set_quiz_due_date("t", "q", FUTURE)
    assert service.get_class("t", "c")["quizzes"][0]["due_on"] == FUTURE
