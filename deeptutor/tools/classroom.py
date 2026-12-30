"""Class tools. The user always comes from the session, never the model.

Only ``edit_class_materials`` can lead to a change, and only after the teacher
approved it on a card.
"""

from __future__ import annotations

import asyncio
import json
from textwrap import indent
from typing import Any

from deeptutor.classroom.edits import EDIT_ACTIONS
from deeptutor.core.errors import AccessError, ValidationError
from deeptutor.core.tool_protocol import BaseTool, ToolDefinition, ToolParameter, ToolResult
from deeptutor.tools.builtin import _PromptHintsMixin


def _due(quiz: dict[str, Any]) -> str:
    return f", due {quiz['due_on']}" if quiz["due_on"] else ""


def _session_user() -> str:
    from deeptutor.multi_user.context import get_current_user

    return get_current_user().id


class MyQuizzesTool(_PromptHintsMixin, BaseTool):
    def get_definition(self) -> ToolDefinition:
        return ToolDefinition(
            name="my_quizzes",
            description=(
                "List the class quizzes the user still has to take, each with a link "
                "to its quiz page. Copy each [title](link) unchanged into the reply. "
                "Never contains correct answers."
            ),
            parameters=[],
        )

    async def execute(self, **kwargs: Any) -> ToolResult:
        from deeptutor.classroom import get_classroom_service

        user = _session_user()
        service = get_classroom_service()
        classes = {row["id"]: row["name"] for row in service.list_classes(user)}
        lines = [
            f"- [{quiz['title']}](/classes/quizzes/{quiz['id']}) — {classes.get(quiz['class_id'], '')}"
            f"{_due(quiz)}"
            for quiz in service.list_my_quizzes(user)
            if not quiz["submitted"]
        ]
        return ToolResult(content="\n".join(lines) or "No pending quizzes.")


class MyGradesTool(_PromptHintsMixin, BaseTool):
    def get_definition(self) -> ToolDefinition:
        return ToolDefinition(
            name="my_grades",
            description=(
                "Show the user's quiz grades and completion for each of their classes. "
                "Completion is the share of assigned quizzes submitted, not a grade."
            ),
            parameters=[],
        )

    async def execute(self, **kwargs: Any) -> ToolResult:
        from deeptutor.classroom import get_classroom_service

        lines: list[str] = []
        for row in get_classroom_service().my_progress(_session_user()):
            lines.append(f"## {row['class_name']} — completion {row['completion']}%")
            for grade in row["grades"]:
                score = f"{grade['score']}/{grade['max_score']}"
                if grade["status"] == "pending":
                    score += " so far (waiting for the teacher to grade written answers)"
                lines.append(f"- {grade['title']}: {score}")
        return ToolResult(content="\n".join(lines) or "You are not in any class.")


def _priority_lines(classes: list[dict[str, Any]]) -> list[str]:
    """Unfinished required classes, then recommended ones."""
    headings = {
        "required": (
            "Required and not finished. Tell the user to finish these first, "
            "because they are required:"
        ),
        "recommended": "Recommended for the user's role, after any required ones:",
    }
    lines: list[str] = []
    for priority, heading in headings.items():
        rows = [row for row in classes if row["priority"] == priority and not row["finished"]]
        if rows:
            lines.append(heading)
        for row in rows:
            if row["member"]:
                lines.append(f"- [{row['name']}](/classes/{row['id']})")
            else:
                lines.append(f"- {row['name']} (not in it yet: they must ask an admin to add them)")
    return lines


def _guideline_lines(row: dict[str, Any]) -> list[str]:
    from deeptutor.classroom.guideline import next_step, steps_of

    blocks, done = row["blocks"], row["done"]
    lines = [f"## [{row['class_name']}](/classes/{row['class_id']})"]
    if not blocks:
        return [*lines, "The teacher has not written a study guideline yet."]
    for block in blocks:
        if block["type"] == "step":
            mark = "x" if block["id"] in done else " "
            lines.append(f"- [{mark}] Step {block['number']}: {block['title']}")
            if block["markdown"]:
                lines.append(indent(block["markdown"], "  "))
        else:
            lines.append(block["markdown"])
    upcoming = next_step(blocks, done)
    if upcoming:
        lines.append(f"Next step: Step {upcoming['number']}: {upcoming['title']}")
    elif steps_of(blocks):
        lines.append("Every step is done.")
    return lines


class StudyGuidelineTool(_PromptHintsMixin, BaseTool):
    def get_definition(self) -> ToolDefinition:
        return ToolDefinition(
            name="study_guideline",
            description=(
                "Read which classes the user must finish first because they are required, which "
                "are recommended for their role, and the study guideline of each class: the "
                "ordered steps, which ones the user ticked as done, and the next step. "
                "Always call it when the user asks what to learn or study, where to start or "
                "what comes next, even if they name no class. Put unfinished required classes "
                "first, and guide them in the teacher's order."
            ),
            parameters=[],
        )

    async def execute(self, **kwargs: Any) -> ToolResult:
        from deeptutor.classroom import get_classroom_service

        user, service = _session_user(), get_classroom_service()
        classes = service.my_classes(user)
        guidelines = {row["class_id"]: row for row in service.my_guidelines(user)}
        rows = [guidelines[row["id"]] for row in classes if row["id"] in guidelines]
        priorities = _priority_lines(classes)
        sections = ["\n".join(priorities)] if priorities else []
        sections += ["\n".join(_guideline_lines(row)) for row in rows]
        return ToolResult(content="\n\n".join(sections) or "You are not in any class.")


EDIT_QUESTION_ID = "class_edit_approval"


def _failure(exc: AccessError | ValidationError) -> ToolResult:
    return ToolResult(content=str(getattr(exc, "detail", None) or exc.message), success=False)


def _question_for_model(question: dict[str, Any], label: str) -> str:
    """One question as JSON, in the shape ``edit_class_materials`` accepts."""
    fields = {key: value for key, value in question.items() if key not in ("id", "answer")}
    if question["type"] == "choice":
        fields["correct_option"] = question["options"][question["answer"]]
    return f"- {label}: {json.dumps(fields, ensure_ascii=False)}"


def _class_overview(service: Any, user: str, class_id: str) -> str:
    klass = service.get_class(user, class_id)
    if not klass["can_manage"]:
        raise AccessError(403, "Only the class teacher or an admin can do this")
    quizzes = [
        f"- [{quiz['title']}](/classes/quizzes/{quiz['id']}) quiz_id={quiz['id']}, "
        + (f"{quiz['submissions']} submissions, locked" if quiz["submissions"] else "editable")
        + _due(quiz)
        for quiz in klass["quizzes"]
    ]
    bank = [
        _question_for_model(question, f"question_id={question['id']}")
        for question in service.list_bank_questions(user, class_id)
    ]
    guideline = service.get_guideline(user, class_id)["content"]
    return "\n".join(
        [
            f"# [{klass['name']}](/classes/{class_id}) class_id={class_id}",
            "## Quizzes",
            *(quizzes or ["None yet."]),
            "## Question bank",
            *(bank or ["Empty."]),
            "## Study guideline (exact saved text)",
            guideline or "Not written yet.",
        ]
    )


def _quiz_overview(service: Any, user: str, quiz_id: str) -> str:
    quiz = service.get_quiz(user, quiz_id)
    if not quiz["can_manage"]:
        raise AccessError(403, "Only the class teacher or an admin can do this")
    state = "locked, it has submissions" if quiz["submissions"] else "editable"
    questions = [
        _question_for_model(question, f"number={number}")
        for number, question in enumerate(quiz["questions"], start=1)
    ]
    return "\n".join([f"# {quiz['title']} quiz_id={quiz_id} ({state})", *questions])


class ClassMaterialsTool(_PromptHintsMixin, BaseTool):
    def get_definition(self) -> ToolDefinition:
        return ToolDefinition(
            name="class_materials",
            description=(
                "Read what the user teaches. Always call it first when they mention one of their "
                "classes, and never ask them for an id. Without arguments: their classes with "
                "ids. With class_id: that class's quizzes, question bank and saved study "
                "guideline. With quiz_id: that quiz's questions and correct answers."
            ),
            parameters=[
                ToolParameter(
                    name="class_id",
                    type="string",
                    description="A class id returned by this tool.",
                    required=False,
                ),
                ToolParameter(
                    name="quiz_id",
                    type="string",
                    description="A quiz id returned by this tool.",
                    required=False,
                ),
            ],
        )

    async def execute(self, **kwargs: Any) -> ToolResult:
        from deeptutor.classroom import get_classroom_service

        service, user = get_classroom_service(), _session_user()
        quiz_id, class_id = kwargs.get("quiz_id"), kwargs.get("class_id")
        classes = service.list_classes(user)
        if not quiz_id and not class_id and len(classes) == 1:
            class_id = classes[0]["id"]
        try:
            if quiz_id:
                return ToolResult(content=_quiz_overview(service, user, str(quiz_id)))
            if class_id:
                return ToolResult(content=_class_overview(service, user, str(class_id)))
        except (AccessError, ValidationError) as exc:
            return _failure(exc)
        lines = [f"- [{row['name']}](/classes/{row['id']}) class_id={row['id']}" for row in classes]
        return ToolResult(content="\n".join(lines) or "The user has no classes.")


_QUESTION_SCHEMA = {
    "type": "object",
    "properties": {
        "number": {
            "type": "integer",
            "description": "update_quiz only: the question to change. Leave out to add one.",
        },
        "type": {"type": "string", "enum": ["choice", "written"]},
        "prompt": {"type": "string", "description": "The question text."},
        "points": {"type": "integer", "description": "1 to 1000. Use 1 unless told otherwise."},
        "options": {
            "type": "array",
            "items": {"type": "string"},
            "description": "choice only: 2 to 20 different options.",
        },
        "correct_option": {
            "type": "string",
            "description": "choice only: the exact text of the correct option.",
        },
    },
}


class EditClassMaterialsTool(_PromptHintsMixin, BaseTool):
    def get_definition(self) -> ToolDefinition:
        return ToolDefinition(
            name="edit_class_materials",
            description=(
                "Add or edit a class's study guideline, quizzes or question bank for its "
                "teacher. Shows the teacher the exact change and saves it only after they "
                "press Save. Read the class with class_materials before calling it, then call it "
                "instead of writing the change in the reply. One change per call; it cannot "
                "delete anything."
            ),
            parameters=[
                ToolParameter(
                    name="action",
                    type="string",
                    enum=list(EDIT_ACTIONS),
                    description=(
                        "set_guideline: class_id, content. create_quiz: class_id, title, "
                        "questions. update_quiz: quiz_id, optional title, optional questions. "
                        "add_bank_questions: class_id, questions. update_bank_question: "
                        "class_id, question_id, one question."
                    ),
                ),
                ToolParameter(name="class_id", type="string", required=False),
                ToolParameter(name="quiz_id", type="string", required=False),
                ToolParameter(name="question_id", type="string", required=False),
                ToolParameter(name="title", type="string", required=False),
                ToolParameter(
                    name="content",
                    type="string",
                    description=(
                        "The complete new guideline in Markdown: the saved text with the "
                        "requested changes. Every step is an unindented "
                        "numbered line such as '1. Learn what a KPI is'; indent its details."
                    ),
                    required=False,
                ),
                ToolParameter(
                    name="questions",
                    type="array",
                    items=_QUESTION_SCHEMA,
                    description=(
                        "New questions need type, prompt and points. When changing a question, "
                        "send only the fields that change."
                    ),
                    required=False,
                ),
            ],
        )

    async def execute(self, **kwargs: Any) -> ToolResult:
        from deeptutor.classroom import get_classroom_service
        from deeptutor.classroom.edits import prepare_edit
        from deeptutor.services.i18n import t
        from deeptutor.tools.ask_user import AskUserOption, AskUserPayload, AskUserQuestion

        language = str(kwargs.get("_language") or "en")
        try:
            edit, preview, prompt = await asyncio.to_thread(
                prepare_edit, get_classroom_service(), _session_user(), kwargs, language
            )
        except (AccessError, ValidationError) as exc:
            return _failure(exc)
        save_label = t("classroom.edit.save", language=language)
        cancel_label = t("classroom.edit.cancel", language=language)
        question = AskUserQuestion(
            id=EDIT_QUESTION_ID,
            prompt=prompt,
            options=(AskUserOption(save_label), AskUserOption(cancel_label)),
            allow_free_text=False,
        )
        card = AskUserPayload(questions=(question,), preview=preview).to_dict()
        return ToolResult(
            content="[waiting for the teacher to approve this change; nothing is saved yet]",
            metadata={"ask_user": card, "class_edit": {"edit": edit, "save_label": save_label}},
            pause_for_user=card,
        )


async def save_approved_edit(proposal: Any, replies: list[str]) -> str:
    """Save the proposed change if the teacher pressed Save; report it to the model."""
    from deeptutor.classroom import get_classroom_service
    from deeptutor.classroom.edits import apply_edit

    if not isinstance(proposal, dict):
        return "[class change not saved: the proposal was unavailable]"
    approved = str(proposal["save_label"]).casefold()
    if not any(reply.strip().casefold() == approved for reply in replies):
        return "[the teacher did not approve; nothing was saved]"
    try:
        link = await asyncio.to_thread(
            apply_edit, get_classroom_service(), _session_user(), proposal["edit"]
        )
    except (AccessError, ValidationError) as exc:
        return f"[class change not saved: {_failure(exc).content}]"
    return f"[the teacher approved and the change is saved; link: {link}]"
