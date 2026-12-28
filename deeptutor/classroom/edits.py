"""Class changes the AI proposes and the teacher approves.

``prepare_edit`` checks a change and describes it without saving anything.
``apply_edit`` saves a prepared change once the teacher approved it.
"""

from __future__ import annotations

from collections.abc import Callable
import difflib
import hashlib
import json
from typing import Any

from deeptutor.core.errors import AccessError, ValidationError
from deeptutor.services.i18n import t

from .service import (
    ClassroomService,
    validate_guideline,
    validate_question,
    validate_questions,
    validate_title,
)

MAX_PREVIEW_BYTES = 40_000
MAX_BANK_QUESTIONS_PER_EDIT = 50
DIFF_CONTEXT_LINES = 2

Edit = dict[str, Any]
Preview = dict[str, str]


def _digest(value: Any) -> str:
    return hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()


def _managed_class(service: ClassroomService, actor: str, class_id: Any) -> dict[str, Any]:
    klass = service.get_class(actor, str(class_id or ""))
    if not klass["can_manage"]:
        raise AccessError(403, "Only the class teacher or an admin can do this")
    return klass


# -- questions as the model writes them ---------------------------------


def _as_written_by_model(question: dict[str, Any]) -> dict[str, Any]:
    """The correct answer as its option text, which is harder to get wrong than an index."""
    written = {key: value for key, value in question.items() if key not in ("id", "answer")}
    if question["type"] == "choice":
        written["correct_option"] = question["options"][question["answer"]]
    return written


def _question_from_model(raw: Any, current: dict[str, Any] | None = None) -> dict[str, Any]:
    """Validate a question; fields missing from an edit keep their current value."""
    if not isinstance(raw, dict):
        raise ValidationError("Every question must be an object")
    given = {key: value for key, value in raw.items() if value is not None}
    question = (_as_written_by_model(current) if current else {}) | given
    if question.get("type") == "choice":
        options = question.get("options")
        correct = question.get("correct_option")
        if not isinstance(options, list) or options.count(correct) != 1:
            raise ValidationError("correct_option must be the exact text of one of the options")
        question["answer"] = options.index(correct)
    return validate_question(question)


def _question_list(raw: Any) -> list[Any]:
    if not isinstance(raw, list) or not raw:
        raise ValidationError("questions must be a list with at least one question")
    return raw


# -- what the teacher reads before approving ------------------------------


def _question_lines(question: dict[str, Any], heading: str, language: str) -> list[str]:
    points = t("classroom.edit.points", language=language, points=question["points"])
    lines = [f"{heading} ({points})", *question["prompt"].splitlines()]
    if question["type"] == "written":
        return [*lines, t("classroom.edit.written", language=language)]
    correct = t("classroom.edit.correct", language=language)
    return lines + [
        f"- {option}" + (f" ✓ {correct}" if index == question["answer"] else "")
        for index, option in enumerate(question["options"])
    ]


def _heading(number: int, language: str) -> str:
    return t("classroom.edit.question", language=language, number=number)


def _questions_markdown(questions: list[dict[str, Any]], language: str) -> str:
    sections = []
    for number, question in enumerate(questions, start=1):
        heading, *body = _question_lines(question, _heading(number, language), language)
        prompt_end = len(question["prompt"].splitlines())
        prompt, rest = "\n".join(body[:prompt_end]), "\n".join(body[prompt_end:])
        sections.append(f"**{heading}**\n\n{prompt}\n\n{rest}")
    return "\n\n".join(sections)


def _diff_lines(before: list[str], after: list[str], context: int) -> list[str]:
    """Unified diff without file headers; an ellipsis stands for skipped lines."""
    changes = list(difflib.unified_diff(before, after, n=context, lineterm=""))[2:]
    lines = [" …" if line.startswith("@@") else line for line in changes]
    return lines[1:]


def _markdown_preview(content: str) -> Preview:
    return {"format": "markdown", "content": content}


def _diff_preview(lines: list[str]) -> Preview:
    return {"format": "diff", "content": "\n".join(lines)}


# -- one function per action ----------------------------------------------


def _prepare_guideline(
    service: ClassroomService, actor: str, args: dict[str, Any], language: str
) -> tuple[Edit, Preview, str]:
    klass = _managed_class(service, actor, args.get("class_id"))
    content = args.get("content")
    if not isinstance(content, str) or not content.strip():
        raise ValidationError("content must be the full guideline text")
    content = validate_guideline(content)
    current = service.get_guideline(actor, klass["id"])["content"]
    if content == current:
        raise ValidationError("This guideline is the same as the saved one")
    edit = {"class_id": klass["id"], "content": content, "before": _digest(current)}
    if not current:
        prompt = t("classroom.edit.new_guideline", language=language, name=klass["name"])
        return edit, _markdown_preview(content), prompt
    lines = _diff_lines(current.splitlines(), content.splitlines(), DIFF_CONTEXT_LINES)
    if not lines:
        raise ValidationError("This guideline is the same as the saved one")
    prompt = t("classroom.edit.change_guideline", language=language, name=klass["name"])
    return edit, _diff_preview(lines), prompt


def _prepare_new_quiz(
    service: ClassroomService, actor: str, args: dict[str, Any], language: str
) -> tuple[Edit, Preview, str]:
    klass = _managed_class(service, actor, args.get("class_id"))
    title = validate_title(args.get("title"))
    questions = validate_questions(
        [_question_from_model(raw) for raw in _question_list(args.get("questions"))]
    )
    edit = {"class_id": klass["id"], "title": title, "questions": questions}
    prompt = t("classroom.edit.new_quiz", language=language, title=title, name=klass["name"])
    return edit, _markdown_preview(_questions_markdown(questions, language)), prompt


def _changed_quiz_questions(current: list[dict[str, Any]], raw: Any) -> list[dict[str, Any]]:
    """Questions with a ``number`` replace that one; the others are added at the end."""
    questions = list(current)
    changed: set[int] = set()
    for item in _question_list(raw):
        number = item.get("number") if isinstance(item, dict) else None
        if number is None:
            questions.append(_question_from_model(item))
            continue
        if type(number) is not int or not 1 <= number <= len(current):
            raise ValidationError(f"This quiz has no question {number}")
        if number in changed:
            raise ValidationError(f"Question {number} is listed twice")
        changed.add(number)
        questions[number - 1] = _question_from_model(item, current[number - 1])
    return validate_questions(questions)


def _prepare_quiz_change(
    service: ClassroomService, actor: str, args: dict[str, Any], language: str
) -> tuple[Edit, Preview, str]:
    quiz = service.get_quiz(actor, str(args.get("quiz_id") or ""))
    klass = _managed_class(service, actor, quiz["class_id"])
    if quiz["submissions"]:
        raise AccessError(409, "A quiz with submissions cannot be edited")
    current = quiz["questions"]
    title = quiz["title"] if args.get("title") is None else validate_title(args["title"])
    raw_questions = args.get("questions")
    questions = _changed_quiz_questions(current, raw_questions) if raw_questions else current

    lines = [f"-{quiz['title']}", f"+{title}"] if title != quiz["title"] else []
    for index, question in enumerate(questions):
        old = current[index] if index < len(current) else None
        if question == old:
            continue
        heading = _heading(index + 1, language)
        before = _question_lines(old, heading, language) if old else []
        after = _question_lines(question, heading, language)
        if lines:
            lines.append(" ")
        lines += _diff_lines(before, after, len(before) + len(after))
    if not lines:
        raise ValidationError("Nothing would change in this quiz")
    edit = {
        "quiz_id": quiz["id"],
        "title": title,
        "questions": questions,
        "before": _digest([quiz["title"], current]),
    }
    prompt = t(
        "classroom.edit.change_quiz", language=language, title=quiz["title"], name=klass["name"]
    )
    return edit, _diff_preview(lines), prompt


def _prepare_bank_questions(
    service: ClassroomService, actor: str, args: dict[str, Any], language: str
) -> tuple[Edit, Preview, str]:
    klass = _managed_class(service, actor, args.get("class_id"))
    questions = [_question_from_model(raw) for raw in _question_list(args.get("questions"))]
    if len(questions) > MAX_BANK_QUESTIONS_PER_EDIT:
        raise ValidationError(f"Add at most {MAX_BANK_QUESTIONS_PER_EDIT} questions at a time")
    edit = {"class_id": klass["id"], "questions": questions}
    prompt = t("classroom.edit.new_bank_questions", language=language, name=klass["name"])
    return edit, _markdown_preview(_questions_markdown(questions, language)), prompt


def _bank_question(
    service: ClassroomService, actor: str, class_id: str, question_id: str
) -> dict[str, Any]:
    for question in service.list_bank_questions(actor, class_id):
        if question["id"] == question_id:
            return {key: value for key, value in question.items() if key != "id"}
    raise AccessError(404, "Question not found")


def _prepare_bank_change(
    service: ClassroomService, actor: str, args: dict[str, Any], language: str
) -> tuple[Edit, Preview, str]:
    klass = _managed_class(service, actor, args.get("class_id"))
    question_id = str(args.get("question_id") or "")
    current = _bank_question(service, actor, klass["id"], question_id)
    raw_questions = _question_list(args.get("questions"))
    if len(raw_questions) != 1:
        raise ValidationError("Change one bank question at a time")
    question = _question_from_model(raw_questions[0], current)
    heading = t("classroom.edit.bank_question", language=language)
    before = _question_lines(current, heading, language)
    after = _question_lines(question, heading, language)
    lines = _diff_lines(before, after, len(before) + len(after))
    if not lines:
        raise ValidationError("Nothing would change in this question")
    edit = {
        "class_id": klass["id"],
        "question_id": question_id,
        "question": question,
        "before": _digest(current),
    }
    prompt = t("classroom.edit.change_bank_question", language=language, name=klass["name"])
    return edit, _diff_preview(lines), prompt


_PREPARE: dict[str, Callable[..., tuple[Edit, Preview, str]]] = {
    "set_guideline": _prepare_guideline,
    "create_quiz": _prepare_new_quiz,
    "update_quiz": _prepare_quiz_change,
    "add_bank_questions": _prepare_bank_questions,
    "update_bank_question": _prepare_bank_change,
}
EDIT_ACTIONS = tuple(_PREPARE)


def prepare_edit(
    service: ClassroomService, actor: str, args: dict[str, Any], language: str
) -> tuple[Edit, Preview, str]:
    """Return the checked edit, what it changes and the question for the teacher."""
    prepare = _PREPARE.get(str(args.get("action") or ""))
    if prepare is None:
        raise ValidationError(f"action must be one of: {', '.join(EDIT_ACTIONS)}")
    edit, preview, prompt = prepare(service, actor, args, language)
    if len(preview["content"].encode()) > MAX_PREVIEW_BYTES:
        raise ValidationError("This change is too large to review. Split it into smaller changes")
    return edit | {"action": args["action"]}, preview, prompt


def _refuse_if_changed(edit: Edit, current: Any) -> None:
    if _digest(current) != edit["before"]:
        raise AccessError(409, "Someone changed this in the meantime. Read it again first")


def apply_edit(service: ClassroomService, actor: str, edit: Edit) -> str:
    """Save an approved edit and return the page where the teacher finds it."""
    action = edit["action"]
    if action == "set_guideline":
        current = service.get_guideline(actor, edit["class_id"])["content"]
        _refuse_if_changed(edit, current)
        service.set_guideline(actor, edit["class_id"], edit["content"])
    elif action == "create_quiz":
        quiz = service.create_quiz(actor, edit["class_id"], edit["title"], edit["questions"])
        return f"/classes/quizzes/{quiz['id']}"
    elif action == "update_quiz":
        quiz = service.get_quiz(actor, edit["quiz_id"])
        _refuse_if_changed(edit, [quiz["title"], quiz["questions"]])
        service.update_quiz(actor, edit["quiz_id"], edit["title"], edit["questions"])
        return f"/classes/quizzes/{edit['quiz_id']}"
    elif action == "add_bank_questions":
        service.add_bank_questions(actor, edit["class_id"], edit["questions"])
    elif action == "update_bank_question":
        current = _bank_question(service, actor, edit["class_id"], edit["question_id"])
        _refuse_if_changed(edit, current)
        service.update_bank_question(actor, edit["question_id"], edit["question"])
    else:
        raise ValidationError("Unknown change")
    return f"/classes/{edit['class_id']}"
