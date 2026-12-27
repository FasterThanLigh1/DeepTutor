"""``my_quizzes`` / ``my_grades``: mounted for class members, scoped to the session."""

import asyncio

from deeptutor.agents._shared.tool_composition import (
    ToolMountFlags,
    compose_enabled_tools,
    user_has_classes,
)
from deeptutor.classroom import get_classroom_service
from deeptutor.tools.classroom import MyGradesTool, MyQuizzesTool

NAMES = {"my_quizzes", "my_grades"}


class Registry:
    def get_enabled(self, names):
        return []


def composed(flag):
    return set(
        compose_enabled_tools(
            registry=Registry(),
            requested_tools=[],
            optional_whitelist=[],
            mount_flags=ToolMountFlags(has_classes=flag),
        )
    )


def run(tool, **kwargs):
    return asyncio.run(tool.execute(**kwargs)).content


def test_mounted_only_for_class_members(school, as_user):
    assert NAMES <= composed(True)
    assert not NAMES & composed(False)
    tina, sam = school.people["tina"], school.people["sam"]
    with as_user(sam, role="student"):
        assert not user_has_classes()
    service = get_classroom_service()
    service.add_student(tina, service.create_class(tina, "CS")["id"], sam)
    with as_user(sam, role="student"):
        assert user_has_classes()
    with as_user(tina, role="teacher"):
        assert not user_has_classes()


def test_reports_only_the_session_users_work(school, as_user):
    tina, sam, sue = (school.people[name] for name in ("tina", "sam", "sue"))
    service = get_classroom_service()
    class_id = service.create_class(tina, "CS")["id"]
    for student in (sam, sue):
        service.add_student(tina, class_id, student)
    question = {
        "type": "choice",
        "prompt": "p",
        "options": ["a", "SECRET"],
        "answer": 1,
        "points": 3,
    }
    done = service.create_quiz(tina, class_id, "Done", [question])["id"]
    todo = service.create_quiz(tina, class_id, "Todo", [question])["id"]
    service.submit_quiz(sam, done, [1])

    with as_user(sam, role="student"):
        pending, grades = run(MyQuizzesTool(), user_id=sue), run(MyGradesTool(), user_id=sue)
    assert f"(/classes/quizzes/{todo})" in pending and "Done" not in pending
    assert "Done: 3/3" in grades and "completion 50%" in grades
    assert "SECRET" not in pending + grades
