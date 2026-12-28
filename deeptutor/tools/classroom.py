"""Read-only class tools. The user always comes from the session, never the model."""

from __future__ import annotations

from typing import Any

from deeptutor.core.tool_protocol import BaseTool, ToolDefinition, ToolResult
from deeptutor.tools.builtin import _PromptHintsMixin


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
