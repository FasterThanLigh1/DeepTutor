"""What teachers and admins need to know about one class, worked out from its records."""

from __future__ import annotations

from collections.abc import Collection, Mapping, Sequence
from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class QuizRecord:
    id: str
    title: str
    questions: Sequence[Mapping[str, Any]]
    # Last day to submit, as YYYY-MM-DD.
    due_on: str | None

    def is_overdue(self, today: str) -> bool:
        return self.due_on is not None and self.due_on < today


@dataclass(frozen=True)
class SubmissionRecord:
    id: str
    quiz_id: str
    student: str
    # Question index to awarded points; ungraded written answers are absent.
    points: Mapping[str, int]


@dataclass(frozen=True)
class ClassRecords:
    quizzes: Sequence[QuizRecord]
    students: Sequence[str]
    # Of ``students`` only, oldest first.
    submissions: Sequence[SubmissionRecord]
    certified: Collection[str]


def _percent(part: int, whole: int) -> int | None:
    return round(100 * part / whole) if whole else None


def is_graded(quiz: QuizRecord, submission: SubmissionRecord) -> bool:
    return len(submission.points) == len(quiz.questions)


def quiz_average(quiz: QuizRecord, submissions: Sequence[SubmissionRecord]) -> int | None:
    """Average score in percent of the fully graded submissions."""
    graded = [item for item in submissions if is_graded(quiz, item)]
    full_marks = sum(question["points"] for question in quiz.questions)
    return _percent(sum(sum(item.points.values()) for item in graded), full_marks * len(graded))


def question_averages(
    quiz: QuizRecord, submissions: Sequence[SubmissionRecord]
) -> list[int | None]:
    """Average score in percent per question, over the answers graded so far."""
    averages = []
    for index, question in enumerate(quiz.questions):
        awarded = [item.points[str(index)] for item in submissions if str(index) in item.points]
        averages.append(_percent(sum(awarded), question["points"] * len(awarded)))
    return averages


def _quiz_result(quiz: QuizRecord, submissions: Sequence[SubmissionRecord]) -> dict[str, Any]:
    scored = [
        (average, index)
        for index, average in enumerate(question_averages(quiz, submissions))
        if average is not None
    ]
    hardest = min(scored, default=None)
    return {
        "quiz_id": quiz.id,
        "quiz_title": quiz.title,
        "submitted": len(submissions),
        "average": quiz_average(quiz, submissions),
        "hardest": hardest
        and {"prompt": quiz.questions[hardest[1]]["prompt"], "average": hardest[0]},
    }


def class_overview(records: ClassRecords, today: str) -> dict[str, Any]:
    quizzes = {quiz.id: quiz for quiz in records.quizzes}
    submitted = {(item.student, item.quiz_id) for item in records.submissions}
    waiting = [item for item in records.submissions if not is_graded(quizzes[item.quiz_id], item)]
    waiting_students = {item.student for item in waiting}
    late = [quiz for quiz in records.quizzes if quiz.is_overdue(today)]
    missing = {
        student: [quiz.title for quiz in late if (student, quiz.id) not in submitted]
        for student in records.students
    }
    by_quiz = {
        quiz_id: [item for item in records.submissions if item.quiz_id == quiz_id]
        for quiz_id in quizzes
    }
    averages = [quiz_average(quiz, by_quiz[quiz.id]) for quiz in records.quizzes]
    known = [average for average in averages if average is not None]
    return {
        "summary": {
            "students": len(records.students),
            "submitted": len(records.submissions),
            "expected": len(quizzes) * len(records.students),
            "average": round(sum(known) / len(known)) if known else None,
            "to_mark": len(waiting),
            "overdue": sum(1 for titles in missing.values() if titles),
        },
        "to_mark": [
            {
                "submission_id": item.id,
                "student": item.student,
                "quiz_title": quizzes[item.quiz_id].title,
            }
            for item in waiting
        ],
        "overdue": [
            {"student": student, "quiz_titles": titles}
            for student, titles in missing.items()
            if titles
        ],
        "certificates_due": [
            {"student": student}
            for student in records.students
            if quizzes
            and all((student, quiz_id) in submitted for quiz_id in quizzes)
            and student not in waiting_students
            and student not in records.certified
        ],
        "quiz_results": [
            _quiz_result(quiz, by_quiz[quiz.id]) for quiz in records.quizzes if by_quiz[quiz.id]
        ],
    }
