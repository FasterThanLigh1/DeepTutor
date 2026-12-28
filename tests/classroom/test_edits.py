"""The AI proposes class changes; only the teacher's approval saves them."""

import asyncio
from types import SimpleNamespace

import pytest

from deeptutor.agents._shared.tool_composition import user_teaches_classes
from deeptutor.agents.loop.pipeline import AgenticLoopPipeline
from deeptutor.classroom import get_classroom_service
from deeptutor.core.context import UnifiedContext
from deeptutor.tools.classroom import ClassMaterialsTool, EditClassMaterialsTool

CHOICE = {
    "type": "choice",
    "prompt": "What does KPI stand for?",
    "points": 2,
    "options": ["Key Performance Indicator", "Key Process Input"],
    "correct_option": "Key Performance Indicator",
}
STORED = {key: value for key, value in CHOICE.items() if key != "correct_option"} | {"answer": 0}
WRITTEN = {"type": "written", "prompt": "Explain an OKR.", "points": 3}


@pytest.fixture
def teacher(school, as_user):
    service = get_classroom_service()
    tina = school.people["tina"]
    class_id = service.create_class(tina, "Management")["id"]
    with as_user(tina, role="teacher"):
        yield SimpleNamespace(service=service, id=tina, class_id=class_id, people=school.people)


def propose(**args):
    return asyncio.run(EditClassMaterialsTool().execute(**args))


def reply(result, text):
    dispatch = SimpleNamespace(
        pause_payload={"tool_name": "edit_class_materials"},
        pause_tool_call_id="call",
        tool_metadata_by_id={"call": result.metadata},
    )
    answers = [{"questionId": "class_edit_approval", "text": text}]
    return asyncio.run(AgenticLoopPipeline._resolve_class_edit(dispatch, text, answers))


def preview(result):
    return result.metadata["ask_user"]["preview"]


def test_new_guideline_is_saved_only_after_approval(teacher):
    args = {"action": "set_guideline", "class_id": teacher.class_id, "content": "1. Learn KPIs"}
    result = propose(**args)
    assert result.pause_for_user
    assert preview(result) == {"format": "markdown", "content": "1. Learn KPIs"}

    def saved():
        return teacher.service.get_guideline(teacher.id, teacher.class_id)["content"]

    assert "nothing was saved" in reply(result, "Cancel")
    assert "nothing was saved" in reply(result, "")
    assert saved() == ""
    assert f"/classes/{teacher.class_id}" in reply(result, "Save")
    assert saved() == "1. Learn KPIs"


def test_guideline_change_shows_a_diff_and_refuses_a_stale_save(teacher):
    teacher.service.set_guideline(teacher.id, teacher.class_id, "1. KPI\n2. OKR")
    args = {"action": "set_guideline", "class_id": teacher.class_id}
    result = propose(**args, content="1. KPI\n2. OKR\n3. Review")
    assert preview(result) == {"format": "diff", "content": " 1. KPI\n 2. OKR\n+3. Review"}

    teacher.service.set_guideline(teacher.id, teacher.class_id, "1. Something newer")
    assert "not saved" in reply(result, "Save")
    content = teacher.service.get_guideline(teacher.id, teacher.class_id)["content"]
    assert content == "1. Something newer"


def test_empty_or_unchanged_guideline_is_refused(teacher):
    args = {"action": "set_guideline", "class_id": teacher.class_id}
    assert not propose(**args, content="  ").success
    teacher.service.set_guideline(teacher.id, teacher.class_id, "1. KPI")
    assert not propose(**args, content="1. KPI").success


def test_create_quiz_in_vietnamese(teacher):
    result = propose(
        action="create_quiz",
        class_id=teacher.class_id,
        title="KPI",
        questions=[CHOICE, WRITTEN],
        _language="vi",
    )
    assert "✓ Đáp án đúng" in preview(result)["content"]
    assert "saved" in reply(result, "Lưu")
    quizzes = teacher.service.get_class(teacher.id, teacher.class_id)["quizzes"]
    questions = teacher.service.get_quiz(teacher.id, quizzes[0]["id"])["questions"]
    assert questions == [STORED, WRITTEN]


def test_update_quiz_changes_and_adds_but_never_removes(teacher):
    quiz_id = teacher.service.create_quiz(teacher.id, teacher.class_id, "KPI", [STORED, WRITTEN])[
        "id"
    ]
    result = propose(
        action="update_quiz",
        quiz_id=quiz_id,
        questions=[{"number": 2, "points": 5}, WRITTEN | {"prompt": "New"}],
    )
    assert "What does KPI" not in preview(result)["content"]
    reply(result, "Save")
    questions = teacher.service.get_quiz(teacher.id, quiz_id)["questions"]
    assert questions == [STORED, WRITTEN | {"points": 5}, WRITTEN | {"prompt": "New"}]
    assert not propose(action="update_quiz", quiz_id=quiz_id, questions=[{"number": 9}]).success
    assert not propose(action="update_quiz", quiz_id=quiz_id).success


def test_quiz_with_submissions_is_locked(teacher):
    sam = teacher.people["sam"]
    quiz_id = teacher.service.create_quiz(teacher.id, teacher.class_id, "KPI", [STORED])["id"]
    result = propose(action="update_quiz", quiz_id=quiz_id, title="New")
    teacher.service.add_student(teacher.id, teacher.class_id, sam)
    teacher.service.submit_quiz(sam, quiz_id, [0])
    assert "not saved" in reply(result, "Save")
    assert not propose(action="update_quiz", quiz_id=quiz_id, title="New").success


def test_bank_questions_are_added_and_edited(teacher):
    result = propose(
        action="add_bank_questions", class_id=teacher.class_id, questions=[CHOICE, WRITTEN]
    )
    reply(result, "Save")
    first, second = teacher.service.list_bank_questions(teacher.id, teacher.class_id)
    assert first == {"id": first["id"]} | STORED

    result = propose(
        action="update_bank_question",
        class_id=teacher.class_id,
        question_id=first["id"],
        questions=[{"correct_option": "Key Process Input"}],
    )
    assert preview(result)["format"] == "diff"
    reply(result, "Save")
    bank = teacher.service.list_bank_questions(teacher.id, teacher.class_id)
    assert bank == [first | {"answer": 1}, second]


@pytest.mark.parametrize(
    "question",
    [CHOICE | {"correct_option": "Other"}, {"type": "written", "prompt": "", "points": 1}, "text"],
)
def test_invalid_questions_never_reach_the_teacher(teacher, question):
    result = propose(
        action="add_bank_questions", class_id=teacher.class_id, questions=[WRITTEN, question]
    )
    assert not result.success and not result.pause_for_user


def test_too_large_changes_and_unknown_actions_are_refused(teacher):
    big = WRITTEN | {"prompt": "x" * 9_000}
    args = {"class_id": teacher.class_id, "questions": [big] * 5}
    assert not propose(action="add_bank_questions", **args).success
    assert not propose(action="delete_quiz", **args).success


def test_only_the_class_teacher_can_read_or_propose(teacher, as_user):
    sam, tom = teacher.people["sam"], teacher.people["tom"]
    teacher.service.add_student(teacher.id, teacher.class_id, sam)
    quiz_id = teacher.service.create_quiz(teacher.id, teacher.class_id, "KPI", [STORED])["id"]
    result = propose(action="set_guideline", class_id=teacher.class_id, content="1. KPI")
    assert user_teaches_classes()
    for user, role in ((sam, "student"), (tom, "teacher")):
        with as_user(user, role=role):
            assert not user_teaches_classes()
            guideline = {"class_id": teacher.class_id, "content": "1. New"}
            assert not propose(action="set_guideline", **guideline).success
            assert not propose(action="update_quiz", quiz_id=quiz_id, title="New").success
            for args in ({"class_id": teacher.class_id}, {"quiz_id": quiz_id}):
                assert not asyncio.run(ClassMaterialsTool().execute(**args)).success
            assert "not saved" in reply(result, "Save")


def test_reading_returns_ids_answers_and_the_exact_guideline(teacher):
    teacher.service.set_guideline(teacher.id, teacher.class_id, "1. KPI")
    quiz_id = teacher.service.create_quiz(teacher.id, teacher.class_id, "Week 1", [STORED])["id"]

    def read(**args):
        return asyncio.run(ClassMaterialsTool().execute(**args)).content

    overview = read(class_id=teacher.class_id)
    assert read() == overview
    other = teacher.service.create_class(teacher.id, "Finance")["id"]
    assert other in read() and teacher.class_id in read() and quiz_id not in read()
    assert quiz_id in overview and overview.endswith("1. KPI")
    assert '"correct_option": "Key Performance Indicator"' in read(quiz_id=quiz_id)


@pytest.mark.parametrize("language", ["en", "zh"])
def test_the_prompt_says_where_class_material_is_saved(teacher, monkeypatch, language):
    config = SimpleNamespace(
        binding="openai", model="gpt-test", api_key="k", base_url="u", api_version=None
    )
    monkeypatch.setattr("deeptutor.agents.loop.pipeline.get_llm_config", lambda: config)
    pipeline = AgenticLoopPipeline(language=language)
    context = UnifiedContext(user_message="save it", language=language)

    pipeline._build_system_prompt(["edit_class_materials"], context)
    [block] = [b for b in pipeline._last_prompt_blocks if b.name == "class_teaching"]
    assert '"Management"' in block.content
    assert "`edit_class_materials`" in block.content

    pipeline._build_system_prompt([], context)
    assert all(b.name != "class_teaching" for b in pipeline._last_prompt_blocks)
