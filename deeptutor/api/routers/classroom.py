"""Classes, quizzes, class question banks, certificates and notifications.

Identity comes only from the session; the rules live in ``ClassroomService``.
"""

from __future__ import annotations

from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel

from deeptutor.api.utils.http_headers import content_disposition
from deeptutor.classroom import get_classroom_service, shareable_kb_names
from deeptutor.classroom.service import unique_jobs
from deeptutor.core.errors import ValidationError
from deeptutor.multi_user.context import get_current_user
from deeptutor.multi_user.identity import list_user_info
from deeptutor.services import auth
from deeptutor.services.pocketbase_client import is_pocketbase_enabled


def require_classroom() -> None:
    if not auth.AUTH_ENABLED or is_pocketbase_enabled():
        raise HTTPException(404, "Classes need multi-user login")


router = APIRouter(dependencies=[Depends(require_classroom)])


class NameBody(BaseModel):
    name: str


class StudentBody(BaseModel):
    student_id: str


class TeacherBody(BaseModel):
    teacher_id: str | None


class PriorityBody(BaseModel):
    priority: str
    jobs: list[str] = []


class KnowledgeBasesBody(BaseModel):
    names: list[str]


class GuidelineBody(BaseModel):
    content: str


class GuidelineStepBody(BaseModel):
    done: bool


class QuizBody(BaseModel):
    title: str
    questions: list[dict[str, Any]]


class NewQuizBody(QuizBody):
    due_on: str | None = None


class DueDateBody(BaseModel):
    due_on: str | None


class SubmissionBody(BaseModel):
    # Any, not int | str: coercion would turn a bad answer into a valid one.
    answers: list[Any]


class GradesBody(BaseModel):
    grades: dict[str, Any]


class CertificateBody(BaseModel):
    student_id: str
    full_name: str
    program: str | None = None
    level: str = ""


def _call(method: str, *args: Any) -> Any:
    """Run a service method as the signed-in user."""
    try:
        return getattr(get_classroom_service(), method)(get_current_user().id, *args)
    except ValidationError as exc:
        raise HTTPException(422, exc.message) from exc


def _usernames() -> dict[str, str]:
    return {str(user["id"]): str(user["username"]) for user in list_user_info()}


def _student_names() -> dict[str, dict[str, str]]:
    """What a teacher may know about each account: username and full name only."""
    return {
        str(user["id"]): {"username": str(user["username"]), "full_name": str(user["full_name"])}
        for user in list_user_info()
    }


def _named(student_id: str, names: dict[str, dict[str, str]]) -> dict[str, str]:
    return names.get(student_id, {"username": student_id, "full_name": ""})


def _accounts(role: str) -> list[dict[str, str]]:
    names = _student_names()
    return [
        {"id": str(user["id"]), **names[str(user["id"])]}
        for user in list_user_info()
        if user.get("role") == role and not user.get("disabled")
    ]


def _require_teacher() -> None:
    if get_current_user().role not in ("admin", "teacher"):
        raise HTTPException(403, "Only teachers and admins can do this")


@router.get("/classes")
def list_classes() -> dict[str, Any]:
    role = get_current_user().role
    return {
        "classes": _call("list_classes"),
        "can_create": role == "admin",
        "dashboard": role if role in ("admin", "teacher") else None,
    }


@router.get("/dashboard")
def teacher_dashboard() -> dict[str, Any]:
    names = _student_names()
    board = _call("teacher_dashboard")
    for section in ("to_mark", "overdue", "certificates_due"):
        board[section] = [row | _named(row["student"], names) for row in board[section]]
    return board


@router.get("/overview")
def admin_overview() -> dict[str, Any]:
    names = _student_names()
    classes = _call("admin_overview")
    for klass in classes:
        klass["teacher"] = _named(klass["teacher"], names) if klass["teacher"] else None
    return {
        "classes": classes,
        "students": len(_accounts("student")),
        "teachers": _accounts("teacher"),
    }


@router.post("/classes")
def create_class(body: NameBody) -> dict[str, Any]:
    return _call("create_class", body.name)


@router.get("/classes/{class_id}")
def get_class(class_id: str) -> dict[str, Any]:
    record = _call("get_class", class_id)
    if "students" in record:
        names = _student_names()
        record["students"] = [{"id": uid, **_named(uid, names)} for uid in record["students"]]
    return record


@router.patch("/classes/{class_id}")
def rename_class(class_id: str, body: NameBody) -> dict[str, Any]:
    return _call("rename_class", class_id, body.name)


@router.delete("/classes/{class_id}")
def delete_class(class_id: str) -> dict[str, bool]:
    _call("delete_class", class_id)
    return {"ok": True}


@router.get("/students")
def list_students() -> dict[str, Any]:
    _require_teacher()
    return {"students": _accounts("student")}


@router.get("/teachers")
def list_teachers() -> dict[str, Any]:
    if get_current_user().role != "admin":
        raise HTTPException(403, "Only admins can do this")
    return {"teachers": _accounts("teacher")}


@router.put("/classes/{class_id}/teacher")
def set_teacher(class_id: str, body: TeacherBody) -> dict[str, bool]:
    _call("set_teacher", class_id, body.teacher_id)
    return {"ok": True}


@router.get("/jobs")
def list_jobs() -> dict[str, list[str]]:
    """The jobs written on active accounts, for marking a class."""
    if get_current_user().role != "admin":
        raise HTTPException(403, "Only admins can do this")
    jobs = [str(user["job"]) for user in list_user_info() if user["job"] and not user["disabled"]]
    return {"jobs": sorted(unique_jobs(jobs), key=str.casefold)}


@router.put("/classes/{class_id}/priority")
def set_priority(class_id: str, body: PriorityBody) -> dict[str, bool]:
    _call("set_priority", class_id, body.priority, body.jobs)
    return {"ok": True}


@router.get("/knowledge-bases")
def list_shareable_knowledge_bases() -> dict[str, list[str]]:
    _require_teacher()
    return {"names": sorted(shareable_kb_names(get_current_user().id))}


@router.post("/classes/{class_id}/students")
def add_student(class_id: str, body: StudentBody) -> dict[str, bool]:
    _call("add_student", class_id, body.student_id)
    return {"ok": True}


@router.delete("/classes/{class_id}/students/{student_id}")
def remove_student(class_id: str, student_id: str) -> dict[str, bool]:
    _call("remove_student", class_id, student_id)
    return {"ok": True}


@router.put("/classes/{class_id}/knowledge-bases")
def set_knowledge_bases(class_id: str, body: KnowledgeBasesBody) -> dict[str, bool]:
    _call("set_knowledge_bases", class_id, body.names)
    return {"ok": True}


@router.get("/classes/{class_id}/guideline")
def get_guideline(class_id: str) -> dict[str, Any]:
    record = _call("get_guideline", class_id)
    if "students" in record:
        names = _student_names()
        for row in record["students"]:
            row.update(_named(row["student"], names))
    return record


@router.put("/classes/{class_id}/guideline")
def set_guideline(class_id: str, body: GuidelineBody) -> dict[str, bool]:
    _call("set_guideline", class_id, body.content)
    return {"ok": True}


@router.put("/classes/{class_id}/guideline/steps/{step_id}")
def tick_guideline_step(class_id: str, step_id: str, body: GuidelineStepBody) -> dict[str, bool]:
    _call("tick_guideline_step", class_id, step_id, body.done)
    return {"ok": True}


@router.post("/classes/{class_id}/quizzes")
def create_quiz(class_id: str, body: NewQuizBody) -> dict[str, Any]:
    return _call("create_quiz", class_id, body.title, body.questions, body.due_on)


@router.get("/quizzes/{quiz_id}")
def get_quiz(quiz_id: str) -> dict[str, Any]:
    return _call("get_quiz", quiz_id)


@router.put("/quizzes/{quiz_id}")
def update_quiz(quiz_id: str, body: QuizBody) -> dict[str, Any]:
    return _call("update_quiz", quiz_id, body.title, body.questions)


@router.put("/quizzes/{quiz_id}/due-date")
def set_quiz_due_date(quiz_id: str, body: DueDateBody) -> dict[str, bool]:
    _call("set_quiz_due_date", quiz_id, body.due_on)
    return {"ok": True}


@router.delete("/quizzes/{quiz_id}")
def delete_quiz(quiz_id: str) -> dict[str, bool]:
    _call("delete_quiz", quiz_id)
    return {"ok": True}


@router.post("/quizzes/{quiz_id}/submission")
def submit_quiz(quiz_id: str, body: SubmissionBody) -> dict[str, Any]:
    return _call("submit_quiz", quiz_id, body.answers)


@router.put("/submissions/{submission_id}/grades")
def grade_submission(submission_id: str, body: GradesBody) -> dict[str, Any]:
    return _call("grade_submission", submission_id, body.grades)


@router.get("/my/classes")
def my_classes() -> dict[str, Any]:
    return {"classes": _call("my_classes")}


@router.get("/my/quizzes")
def list_my_quizzes() -> dict[str, Any]:
    return {"quizzes": _call("list_my_quizzes")}


@router.get("/my/progress")
def my_progress() -> dict[str, Any]:
    return {"classes": _call("my_progress")}


@router.get("/classes/{class_id}/grades")
def class_grades(class_id: str) -> dict[str, Any]:
    names = _student_names()
    rows = _call("class_grades", class_id)
    return {"students": [row | _named(row["student"], names) for row in rows]}


def _with_usernames(record: dict[str, Any], names: dict[str, str]) -> dict[str, Any]:
    return record | {key: names.get(record[key], record[key]) for key in ("student", "issued_by")}


@router.get("/certificates")
def list_certificates() -> dict[str, Any]:
    names = _usernames()
    records = _call("list_certificates")
    return {"certificates": [_with_usernames(record, names) for record in records]}


@router.post("/classes/{class_id}/certificates")
def issue_certificate(class_id: str, body: CertificateBody) -> dict[str, Any]:
    record = _call(
        "issue_certificate",
        class_id,
        body.student_id,
        body.full_name,
        body.program,
        body.level,
    )
    return _with_usernames(record, _usernames())


@router.get("/certificates/{certificate_id}/pdf")
def certificate_pdf(certificate_id: str) -> Response:
    return Response(
        _call("certificate_pdf", certificate_id),
        media_type="application/pdf",
        headers={
            "Content-Disposition": content_disposition("certificate.pdf", disposition="attachment")
        },
    )


@router.delete("/certificates/{certificate_id}")
def delete_certificate(certificate_id: str) -> dict[str, bool]:
    _call("delete_certificate", certificate_id)
    return {"ok": True}


@router.get("/classes/{class_id}/bank")
def list_bank_questions(class_id: str) -> dict[str, Any]:
    return {"questions": _call("list_bank_questions", class_id)}


@router.post("/classes/{class_id}/bank")
def add_bank_question(class_id: str, question: dict[str, Any]) -> dict[str, Any]:
    return _call("add_bank_question", class_id, question)


@router.delete("/bank/{question_id}")
def delete_bank_question(question_id: str) -> dict[str, bool]:
    _call("delete_bank_question", question_id)
    return {"ok": True}


@router.get("/notifications")
def list_notifications() -> dict[str, Any]:
    return _call("list_notifications")


@router.post("/notifications/read-all")
def mark_all_notifications_read() -> dict[str, bool]:
    _call("mark_all_notifications_read")
    return {"ok": True}


@router.post("/notifications/{notification_id}/read")
def mark_notification_read(notification_id: str) -> dict[str, bool]:
    _call("mark_notification_read", notification_id)
    return {"ok": True}
