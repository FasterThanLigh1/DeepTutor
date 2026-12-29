"""Who gets a certificate, who may see it, and what the PDF says."""

import unicodedata

import pytest

from deeptutor.classroom.service import ClassroomService
from deeptutor.core.errors import AccessError, ValidationError

CHOICE = {"type": "choice", "prompt": "1+1", "options": ["1", "2"], "answer": 1, "points": 2}
WRITTEN = {"type": "written", "prompt": "why", "points": 5}
ROLES = {"root": "admin", "tina": "teacher", "tom": "teacher", "sam": "student", "sue": "student"}


@pytest.fixture
def service(tmp_path):
    return ClassroomService(tmp_path / "c.db", ROLES.get, lambda user, kb: True)


@pytest.fixture
def class_id(service):
    class_id = service.create_class("root", "CS")["id"]
    service.set_teacher("root", class_id, "tina")
    service.add_student("tina", class_id, "sam")
    return class_id


def finish(service, class_id, student="sam"):
    quiz_id = service.create_quiz("tina", class_id, "one", [CHOICE])["id"]
    service.submit_quiz(student, quiz_id, [1])


def test_needs_every_quiz_submitted_and_graded(service, class_id):
    def eligible():
        return service.class_grades("tina", class_id)[0]["eligible"]

    assert not eligible()  # A class without quizzes has nothing to finish.
    quiz_id = service.create_quiz("tina", class_id, "one", [WRITTEN])["id"]
    submission = service.submit_quiz("sam", quiz_id, ["x"])
    assert not eligible()
    with pytest.raises(AccessError):
        service.issue_certificate("tina", class_id, "sam", "Sam")
    service.grade_submission("tina", submission["id"], {0: 0})
    assert eligible()


def test_one_per_student_and_numbers_are_not_reused(service, class_id):
    finish(service, class_id)
    first = service.issue_certificate("tina", class_id, "sam", "Sam")
    with pytest.raises(AccessError):
        service.issue_certificate("root", class_id, "sam", "Sam")
    service.delete_certificate("tina", first["id"])
    assert service.issue_certificate("tina", class_id, "sam", "Sam")["code"] != first["code"]


@pytest.mark.parametrize(
    "fields",
    [
        {"full_name": " "},
        {"full_name": "x" * 101},
        {"program": ""},
        {"program": "x" * 121},
        {"level": "x" * 61},
    ],
)
def test_refuses_bad_input(service, class_id, fields):
    finish(service, class_id)
    with pytest.raises(ValidationError):
        service.issue_certificate("tina", class_id, "sam", **({"full_name": "Sam"} | fields))


def test_pdf_has_the_entered_details(service, class_id):
    pymupdf = pytest.importorskip("pymupdf")
    finish(service, class_id)
    # Decomposed accents, as some keyboards type them.
    name = unicodedata.normalize("NFD", "Trần Quốc Bảo")
    record = service.issue_certificate("tina", class_id, "sam", name, "Kỹ năng số")
    data = service.certificate_pdf("sam", record["id"])
    with pymupdf.open(stream=data, filetype="pdf") as doc:
        text = " ".join(unicodedata.normalize("NFC", doc[0].get_text()).split())
    for expected in ("Trần Quốc Bảo", "Kỹ năng số", record["code"], "Awarded to"):
        assert expected in text
    for absent in ("Minh Anh", "NHG-AIL", "Cấp độ"):
        assert absent not in text


def test_access_over_http(client, school):
    class_id = school.new_class("CS")
    path = f"/classes/{class_id}"
    for student in ("sam", "sue"):
        body = {"student_id": school.people[student]}
        assert client("tina", "POST", f"{path}/students", json=body).status_code == 200
    quiz = client("tina", "POST", f"{path}/quizzes", json={"title": "q", "questions": [CHOICE]})
    client("sam", "POST", f"/quizzes/{quiz.json()['id']}/submission", json={"answers": [1]})
    body = {"student_id": school.people["sam"], "full_name": "Sam"}

    assert client("sam", "POST", f"{path}/certificates", json=body).status_code == 403
    issued = client("tina", "POST", f"{path}/certificates", json=body)
    assert issued.status_code == 200, issued.text
    assert (issued.json()["student"], issued.json()["issued_by"]) == ("sam", "tina")
    certificate = f"/certificates/{issued.json()['id']}"

    mine = client("sam", "GET", "/certificates").json()["certificates"]
    assert mine == [issued.json() | {"can_delete": False}]
    assert client("tina", "GET", "/certificates").json()["certificates"][0]["can_delete"]
    assert client("sue", "GET", "/certificates").json() == {"certificates": []}
    assert client("sue", "GET", f"{certificate}/pdf").status_code == 403
    assert client("tom", "GET", f"{certificate}/pdf").status_code == 403
    assert client("sam", "DELETE", certificate).status_code == 403
    assert client("root", "DELETE", certificate).status_code == 200
    assert client("sam", "GET", f"{certificate}/pdf").status_code == 404
