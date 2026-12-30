"""Classes, quizzes and class question banks. Every access rule lives here."""

from __future__ import annotations

from collections.abc import Callable, Iterator
from contextlib import contextmanager
from datetime import date, datetime, timezone
import json
from pathlib import Path
import sqlite3
from typing import Any
import unicodedata
from uuid import uuid4

from deeptutor.classroom.dashboard import (
    ClassRecords,
    QuizRecord,
    SubmissionRecord,
    class_overview,
    question_averages,
    quiz_average,
)
from deeptutor.core.errors import AccessError, ValidationError

from .certificate import render_certificate
from .guideline import next_step, parse_guideline, steps_of

MAX_GUIDELINE_CHARACTERS = 20_000
MAX_FULL_NAME_CHARACTERS = 100
MAX_PROGRAM_CHARACTERS = 120
MAX_LEVEL_CHARACTERS = 60
LISTED_NOTIFICATIONS = 20
MAX_JOB_CHARACTERS = 100
MAX_JOBS = 100

# In the order a student should take the classes.
PRIORITIES = ("required", "recommended", "none")

_SCHEMA = """
CREATE TABLE IF NOT EXISTS classes (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, owner TEXT NOT NULL,
    knowledge_bases TEXT NOT NULL DEFAULT '{}');
CREATE TABLE IF NOT EXISTS members (
    class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    student TEXT NOT NULL, PRIMARY KEY (class_id, student));
CREATE TABLE IF NOT EXISTS quizzes (
    id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    title TEXT NOT NULL, questions TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS submissions (
    id TEXT PRIMARY KEY, quiz_id TEXT NOT NULL REFERENCES quizzes(id) ON DELETE CASCADE,
    student TEXT NOT NULL, answers TEXT NOT NULL, points TEXT NOT NULL,
    UNIQUE (quiz_id, student));
CREATE TABLE IF NOT EXISTS bank (
    id TEXT PRIMARY KEY, class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    question TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS guidelines (
    class_id TEXT PRIMARY KEY REFERENCES classes(id) ON DELETE CASCADE,
    content TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS guideline_ticks (
    class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    student TEXT NOT NULL, step TEXT NOT NULL,
    PRIMARY KEY (class_id, student, step));
-- AUTOINCREMENT: a certificate number is never reused, even after deletion.
CREATE TABLE IF NOT EXISTS certificates (
    number INTEGER PRIMARY KEY AUTOINCREMENT, id TEXT NOT NULL UNIQUE,
    class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    class_name TEXT NOT NULL, student TEXT NOT NULL, full_name TEXT NOT NULL,
    program TEXT NOT NULL, level TEXT NOT NULL, issued_on TEXT NOT NULL,
    issued_by TEXT NOT NULL, UNIQUE (class_id, student));
CREATE TABLE IF NOT EXISTS notifications (
    id TEXT PRIMARY KEY, user TEXT NOT NULL, kind TEXT NOT NULL,
    class_id TEXT NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    certificate_id TEXT REFERENCES certificates(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL, read INTEGER NOT NULL DEFAULT 0);
CREATE INDEX IF NOT EXISTS notifications_by_user ON notifications (user);
"""

# Columns newer than the first release of their table.
_ADDED_COLUMNS = {
    "classes": {
        "priority": "TEXT NOT NULL DEFAULT 'none'",
        "jobs": "TEXT NOT NULL DEFAULT '[]'",
    },
    "quizzes": {"due_on": "TEXT"},
    "notifications": {
        "submission_id": "TEXT REFERENCES submissions(id) ON DELETE CASCADE",
    },
}


def _add_missing_columns(db: sqlite3.Connection) -> None:
    for table, columns in _ADDED_COLUMNS.items():
        existing = {row["name"] for row in db.execute(f"PRAGMA table_info({table})")}
        for name, definition in columns.items():
            if name not in existing:
                db.execute(f"ALTER TABLE {table} ADD COLUMN {name} {definition}")


def _today() -> str:
    return date.today().isoformat()


def _text(value: Any, label: str, limit: int = 10_000) -> str:
    if not isinstance(value, str) or not value.strip() or len(value) > limit:
        raise ValidationError(f"{label} must be a non-empty text of at most {limit} characters")
    return value.strip()


def _printed_text(value: Any, label: str, limit: int) -> str:
    """One line with composed accents, so the certificate font draws it correctly."""
    if isinstance(value, str):
        value = " ".join(unicodedata.normalize("NFC", value).split())
    return _text(value, label, limit)


def _certificate(row: sqlite3.Row) -> dict[str, Any]:
    record = {key: row[key] for key in row.keys() if key != "number"}
    year = row["issued_on"][:4]
    return record | {"code": f"NHG-{year}-{row['number']:06d}"}


def _is_int(value: Any, low: int, high: int) -> bool:
    return type(value) is int and low <= value <= high


def validate_question(raw: Any) -> dict[str, Any]:
    """Validate one question and return only the fields the spec defines."""
    if not isinstance(raw, dict) or raw.get("type") not in ("choice", "written"):
        raise ValidationError("A question must be of type 'choice' or 'written'")
    if not _is_int(raw.get("points"), 1, 1000):
        raise ValidationError("Points must be a whole number from 1 to 1000")
    question = {
        "type": raw["type"],
        "prompt": _text(raw.get("prompt"), "Question"),
        "points": raw["points"],
    }
    if raw["type"] == "choice":
        options = raw.get("options")
        if not isinstance(options, list) or not 2 <= len(options) <= 20:
            raise ValidationError("A multiple-choice question needs 2 to 20 options")
        question["options"] = [_text(option, "Option", 1000) for option in options]
        if not _is_int(raw.get("answer"), 0, len(options) - 1):
            raise ValidationError("Mark which option is correct")
        question["answer"] = raw["answer"]
    return question


def validate_questions(raw: Any) -> list[dict[str, Any]]:
    if not isinstance(raw, list) or not 1 <= len(raw) <= 200:
        raise ValidationError("A quiz needs 1 to 200 questions")
    return [validate_question(item) for item in raw]


def validate_title(raw: Any) -> str:
    return _text(raw, "Title", 200)


def validate_due_date(raw: str | None) -> str | None:
    if raw is None:
        return None
    try:
        return date.fromisoformat(raw).isoformat()
    except (TypeError, ValueError) as exc:
        raise ValidationError("Choose a valid due date") from exc


def validate_guideline(content: str) -> str:
    if len(content) > MAX_GUIDELINE_CHARACTERS:
        raise ValidationError(
            f"The guideline is too long. Keep it under {MAX_GUIDELINE_CHARACTERS} characters"
        )
    return content


def _job_key(job: str) -> str:
    """Jobs are typed by hand, so letter case and spacing do not matter."""
    return " ".join(unicodedata.normalize("NFC", job).split()).casefold()


def unique_jobs(jobs: list[str]) -> list[str]:
    return list({_job_key(job): job for job in jobs}.values())


def validate_jobs(raw: list[str]) -> list[str]:
    if len(raw) > MAX_JOBS:
        raise ValidationError(f"Choose at most {MAX_JOBS} jobs")
    return unique_jobs([_text(job, "Job", MAX_JOB_CHARACTERS) for job in raw])


def _priority_for(klass: sqlite3.Row, job: str) -> str:
    """The class's priority for someone with ``job``; no listed jobs means everyone."""
    keys = [_job_key(listed) for listed in json.loads(klass["jobs"])]
    return klass["priority"] if not keys or _job_key(job) in keys else "none"


def _without_answer(question: dict[str, Any]) -> dict[str, Any]:
    return {key: value for key, value in question.items() if key != "answer"}


def _without_id(question: dict[str, Any]) -> dict[str, Any]:
    return {key: value for key, value in question.items() if key != "id"}


def _result(submission_id: str, questions: list[dict], points: dict[str, int]) -> dict[str, Any]:
    """``points`` maps question index to awarded points; ungraded written ones are absent."""
    return {
        "id": submission_id,
        "status": "graded" if len(points) == len(questions) else "pending",
        "score": sum(points.values()),
        "max_score": sum(question["points"] for question in questions),
    }


def _completion(submitted: int, assigned: int) -> int:
    return round(100 * submitted / assigned) if assigned else 0


class ClassroomService:
    def __init__(
        self,
        db_path: Path,
        account_role: Callable[[str], str | None],
        kb_allowed: Callable[[str, str], bool],
        student_jobs: Callable[[], dict[str, str]] = dict,
    ) -> None:
        """``student_jobs`` maps every active student account to its job, or to ""."""
        self.db_path = Path(db_path)
        self.account_role = account_role
        self.kb_allowed = kb_allowed
        self.student_jobs = student_jobs

    @contextmanager
    def _db(self) -> Iterator[sqlite3.Connection]:
        """One write-locked transaction, so checks and writes cannot interleave."""
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        conn = sqlite3.connect(self.db_path, timeout=30, isolation_level=None)
        try:
            conn.row_factory = sqlite3.Row
            conn.execute("PRAGMA foreign_keys = ON")
            conn.executescript(_SCHEMA)
            conn.execute("BEGIN IMMEDIATE")
            _add_missing_columns(conn)
            yield conn
            conn.execute("COMMIT")
        finally:
            conn.close()  # An open transaction rolls back.

    # -- access ---------------------------------------------------------

    def _class(self, db: sqlite3.Connection, class_id: str) -> sqlite3.Row:
        row = db.execute("SELECT * FROM classes WHERE id = ?", (class_id,)).fetchone()
        if row is None:
            raise AccessError(404, "Class not found")
        return row

    def _manages(self, actor: str, klass: sqlite3.Row) -> bool:
        role = self.account_role(actor)
        return role == "admin" or (role == "teacher" and klass["owner"] == actor)

    def _managed(self, db: sqlite3.Connection, actor: str, class_id: str) -> sqlite3.Row:
        klass = self._class(db, class_id)
        if not self._manages(actor, klass):
            raise AccessError(403, "Only the class teacher or an admin can do this")
        return klass

    def _require_admin(self, actor: str) -> None:
        if self.account_role(actor) != "admin":
            raise AccessError(403, "Only admins can do this")

    def _teacher(self, klass: sqlite3.Row) -> str | None:
        """The assigned teacher; a class owned by an admin or a lost account has none."""
        owner = klass["owner"]
        return owner if self.account_role(owner) == "teacher" else None

    def _is_member(self, db: sqlite3.Connection, user: str, class_id: str) -> bool:
        if self.account_role(user) != "student":
            return False
        query = "SELECT 1 FROM members WHERE class_id = ? AND student = ?"
        return db.execute(query, (class_id, user)).fetchone() is not None

    def _member_classes(self, db: sqlite3.Connection, user: str) -> list[sqlite3.Row]:
        if self.account_role(user) != "student":
            return []
        return db.execute(
            "SELECT classes.* FROM classes JOIN members ON members.class_id = classes.id "
            "WHERE members.student = ? ORDER BY classes.name",
            (user,),
        ).fetchall()

    def _viewed(self, db: sqlite3.Connection, actor: str, class_id: str) -> bool:
        """Refuse outsiders; return whether ``actor`` manages the class."""
        if self._manages(actor, self._class(db, class_id)):
            return True
        if not self._is_member(db, actor, class_id):
            raise AccessError(403, "You are not in this class")
        return False

    def _quiz(self, db: sqlite3.Connection, quiz_id: str) -> sqlite3.Row:
        row = db.execute("SELECT * FROM quizzes WHERE id = ?", (quiz_id,)).fetchone()
        if row is None:
            raise AccessError(404, "Quiz not found")
        return row

    # -- classes --------------------------------------------------------

    def create_class(self, actor: str, name: str) -> dict[str, Any]:
        self._require_admin(actor)
        class_id, name = uuid4().hex, _text(name, "Class name", 200)
        with self._db() as db:
            db.execute(
                "INSERT INTO classes (id, name, owner) VALUES (?, ?, ?)", (class_id, name, actor)
            )
        return {"id": class_id, "name": name}

    def list_classes(self, actor: str) -> list[dict[str, Any]]:
        role = self.account_role(actor)
        with self._db() as db:
            if role == "admin":
                rows = db.execute("SELECT * FROM classes ORDER BY name").fetchall()
            elif role == "teacher":
                query = "SELECT * FROM classes WHERE owner = ? ORDER BY name"
                rows = db.execute(query, (actor,)).fetchall()
            else:
                rows = self._member_classes(db, actor)
        return [{"id": row["id"], "name": row["name"]} for row in rows]

    def get_class(self, actor: str, class_id: str) -> dict[str, Any]:
        with self._db() as db:
            can_manage = self._viewed(db, actor, class_id)
            klass = self._class(db, class_id)
            quizzes = db.execute(
                "SELECT id, title, due_on, "
                "EXISTS (SELECT 1 FROM submissions WHERE quiz_id = quizzes.id "
                "AND student = ?) AS submitted, "
                "(SELECT COUNT(*) FROM submissions WHERE quiz_id = quizzes.id) AS submissions "
                "FROM quizzes WHERE class_id = ? ORDER BY rowid",
                (actor, class_id),
            ).fetchall()
            query = "SELECT student FROM members WHERE class_id = ? ORDER BY rowid"
            students = [row["student"] for row in db.execute(query, (class_id,))]
        record = {
            "id": class_id,
            "name": klass["name"],
            "can_manage": can_manage,
            "can_administer": self.account_role(actor) == "admin",
            "knowledge_bases": self._effective_kbs(klass),
            "quizzes": [
                {
                    "id": q["id"],
                    "title": q["title"],
                    "due_on": q["due_on"],
                    "submitted": bool(q["submitted"]),
                }
                | ({"submissions": q["submissions"]} if can_manage else {})
                for q in quizzes
            ],
        }
        if can_manage:
            record["students"] = students
            record["teacher"] = self._teacher(klass)
        if record["can_administer"]:
            record["priority"] = klass["priority"]
            record["jobs"] = json.loads(klass["jobs"])
        return record

    def rename_class(self, actor: str, class_id: str, name: str) -> dict[str, Any]:
        self._require_admin(actor)
        name = _text(name, "Class name", 200)
        with self._db() as db:
            self._class(db, class_id)
            db.execute("UPDATE classes SET name = ? WHERE id = ?", (name, class_id))
        return {"id": class_id, "name": name}

    def delete_class(self, actor: str, class_id: str) -> None:
        self._require_admin(actor)
        with self._db() as db:
            self._class(db, class_id)
            db.execute("DELETE FROM classes WHERE id = ?", (class_id,))

    def set_teacher(self, actor: str, class_id: str, teacher: str | None) -> None:
        """Give the class to one teacher, replacing any other; ``None`` leaves it to admins."""
        self._require_admin(actor)
        if teacher is not None and self.account_role(teacher) != "teacher":
            raise ValidationError("Choose an active teacher account")
        with self._db() as db:
            previous = self._class(db, class_id)["owner"]
            db.execute("UPDATE classes SET owner = ? WHERE id = ?", (teacher or "", class_id))
            if previous == (teacher or ""):
                return
            self._withdraw(db, previous, ("teacher_assigned", "answers_to_mark"), class_id)
            if teacher:
                self._notify(db, teacher, "teacher_assigned", class_id)

    def add_student(self, actor: str, class_id: str, student: str) -> None:
        with self._db() as db:
            self._managed(db, actor, class_id)
            if self.account_role(student) != "student":
                raise AccessError(403, "Only student accounts can be added to a class")
            self._add_member(db, class_id, student)

    def _add_member(self, db: sqlite3.Connection, class_id: str, student: str) -> None:
        added = db.execute(
            "INSERT OR IGNORE INTO members VALUES (?, ?)", (class_id, student)
        ).rowcount
        if added:
            self._notify(db, student, "student_added", class_id)

    def remove_student(self, actor: str, class_id: str, student: str) -> None:
        with self._db() as db:
            self._managed(db, actor, class_id)
            db.execute(
                "DELETE FROM members WHERE class_id = ? AND student = ?", (class_id, student)
            )
            self._withdraw(db, student, ("student_added", "quiz_graded"), class_id)

    # -- priority -------------------------------------------------------

    def set_priority(self, actor: str, class_id: str, priority: str, jobs: list[str]) -> None:
        """Mark the class for some jobs, or for everyone without ``jobs``.

        A required class takes in every matching student. Nobody is ever removed.
        """
        self._require_admin(actor)
        if priority not in PRIORITIES:
            raise ValidationError("Choose required, recommended or none")
        jobs = validate_jobs(jobs) if priority != "none" else []
        with self._db() as db:
            self._class(db, class_id)
            db.execute(
                "UPDATE classes SET priority = ?, jobs = ? WHERE id = ?",
                (priority, json.dumps(jobs, ensure_ascii=False), class_id),
            )
            klass = self._class(db, class_id)
            for student, job in self.student_jobs().items():
                if _priority_for(klass, job) == "required":
                    self._add_member(db, class_id, student)

    def join_required_classes(self, student: str, previous_job: str | None = None) -> None:
        """Add a student whose account changed to the classes it now requires.

        Classes ``previous_job`` already required are skipped, so someone removed
        from one is not put back. ``None`` means the account just became a student.
        """
        job = self.student_jobs().get(student)
        if job is None:
            return
        with self._db() as db:
            rows = db.execute("SELECT * FROM classes WHERE priority = 'required'").fetchall()
            for klass in rows:
                already = (
                    previous_job is not None and _priority_for(klass, previous_job) == "required"
                )
                if not already and _priority_for(klass, job) == "required":
                    self._add_member(db, klass["id"], student)

    def my_classes(self, student: str) -> list[dict[str, Any]]:
        """The student's classes and those marked for their job, required ones first.

        Of a class they are not in, only the name and the priority are given.
        """
        job = self.student_jobs().get(student)
        if job is None:
            return []
        with self._db() as db:
            joined = {klass["id"] for klass in self._member_classes(db, student)}
            classes = [
                {
                    "id": klass["id"],
                    "name": klass["name"],
                    "priority": _priority_for(klass, job),
                    "member": klass["id"] in joined,
                    "finished": self._eligible(db, klass["id"], student),
                }
                for klass in db.execute("SELECT * FROM classes ORDER BY name").fetchall()
            ]
        listed = [row for row in classes if row["member"] or row["priority"] != "none"]
        return sorted(listed, key=lambda row: PRIORITIES.index(row["priority"]))

    # -- knowledge bases ------------------------------------------------

    def _effective_kbs(self, klass: sqlite3.Row) -> list[str]:
        """Attachments whose attacher (teacher or admin) may still share them."""
        attached = json.loads(klass["knowledge_bases"])
        return sorted(name for name, by in attached.items() if self.kb_allowed(by, name))

    def set_knowledge_bases(self, actor: str, class_id: str, names: list[str]) -> None:
        with self._db() as db:
            klass = self._managed(db, actor, class_id)
            before = json.loads(klass["knowledge_bases"])
            attached = {}
            for name in names:
                # Keep the original attacher, so a teacher can save a list
                # that includes what an admin attached.
                by = before.get(name)
                if by is None or not self.kb_allowed(by, name):
                    if not self.kb_allowed(actor, name):
                        raise AccessError(403, f"Knowledge base '{name}' is not shared with you")
                    by = actor
                attached[name] = by
            db.execute(
                "UPDATE classes SET knowledge_bases = ? WHERE id = ?",
                (json.dumps(attached), class_id),
            )

    def class_kb_names(self, user_id: str) -> set[str]:
        with self._db() as db:
            classes = self._member_classes(db, user_id)
        return {name for klass in classes for name in self._effective_kbs(klass)}

    # -- study guideline ------------------------------------------------

    def _guideline(self, db: sqlite3.Connection, class_id: str) -> str:
        query = "SELECT content FROM guidelines WHERE class_id = ?"
        row = db.execute(query, (class_id,)).fetchone()
        return row["content"] if row else ""

    def _ticks(self, db: sqlite3.Connection, class_id: str, student: str) -> set[str]:
        query = "SELECT step FROM guideline_ticks WHERE class_id = ? AND student = ?"
        return {row["step"] for row in db.execute(query, (class_id, student))}

    def get_guideline(self, actor: str, class_id: str) -> dict[str, Any]:
        """The guideline, with the student's own ticks or, for a teacher, everyone's progress."""
        with self._db() as db:
            can_manage = self._viewed(db, actor, class_id)
            content = self._guideline(db, class_id)
            blocks = parse_guideline(content)
            record = {"content": content, "blocks": blocks, "done": []}
            if not can_manage:
                ticks = self._ticks(db, class_id, actor)
                record["done"] = [step["id"] for step in steps_of(blocks) if step["id"] in ticks]
                return record
            query = "SELECT student FROM members WHERE class_id = ? ORDER BY rowid"
            record["students"] = [
                self._guideline_progress(
                    blocks, row["student"], self._ticks(db, class_id, row["student"])
                )
                for row in db.execute(query, (class_id,)).fetchall()
            ]
        return record

    def _guideline_progress(
        self, blocks: list[dict[str, Any]], student: str, ticks: set[str]
    ) -> dict[str, Any]:
        upcoming = next_step(blocks, ticks)
        return {
            "student": student,
            "done": sum(step["id"] in ticks for step in steps_of(blocks)),
            "next": upcoming["title"] if upcoming else None,
        }

    def set_guideline(self, actor: str, class_id: str, content: str) -> None:
        """Save the Markdown text; an empty text removes the guideline."""
        validate_guideline(content)
        with self._db() as db:
            self._managed(db, actor, class_id)
            if content.strip():
                db.execute("INSERT OR REPLACE INTO guidelines VALUES (?, ?)", (class_id, content))
            else:
                db.execute("DELETE FROM guidelines WHERE class_id = ?", (class_id,))

    def tick_guideline_step(self, student: str, class_id: str, step_id: str, done: bool) -> None:
        with self._db() as db:
            self._class(db, class_id)
            if not self._is_member(db, student, class_id):
                raise AccessError(403, "Only students of this class can tick steps")
            steps = steps_of(parse_guideline(self._guideline(db, class_id)))
            if step_id not in {step["id"] for step in steps}:
                raise AccessError(409, "Your teacher changed the guideline. Reload the page")
            tick = (class_id, student, step_id)
            if done:
                db.execute("INSERT OR IGNORE INTO guideline_ticks VALUES (?, ?, ?)", tick)
            else:
                db.execute(
                    "DELETE FROM guideline_ticks WHERE class_id = ? AND student = ? AND step = ?",
                    tick,
                )

    def my_guidelines(self, student: str) -> list[dict[str, Any]]:
        with self._db() as db:
            return [
                {
                    "class_id": klass["id"],
                    "class_name": klass["name"],
                    "blocks": parse_guideline(self._guideline(db, klass["id"])),
                    "done": self._ticks(db, klass["id"], student),
                }
                for klass in self._member_classes(db, student)
            ]

    # -- quizzes --------------------------------------------------------

    def create_quiz(
        self,
        actor: str,
        class_id: str,
        title: str,
        questions: list[dict],
        due_on: str | None = None,
    ) -> dict[str, Any]:
        quiz_id = uuid4().hex
        with self._db() as db:
            self._managed(db, actor, class_id)
            title = validate_title(title)
            db.execute(
                "INSERT INTO quizzes (id, class_id, title, questions, due_on) "
                "VALUES (?, ?, ?, ?, ?)",
                (
                    quiz_id,
                    class_id,
                    title,
                    json.dumps(validate_questions(questions)),
                    validate_due_date(due_on),
                ),
            )
        return {"id": quiz_id, "class_id": class_id, "title": title}

    def update_quiz(
        self, actor: str, quiz_id: str, title: str, questions: list[dict]
    ) -> dict[str, Any]:
        with self._db() as db:
            class_id = self._quiz(db, quiz_id)["class_id"]
            self._managed(db, actor, class_id)
            if db.execute("SELECT 1 FROM submissions WHERE quiz_id = ?", (quiz_id,)).fetchone():
                raise AccessError(409, "A quiz with submissions cannot be edited")
            title = validate_title(title)
            db.execute(
                "UPDATE quizzes SET title = ?, questions = ? WHERE id = ?",
                (title, json.dumps(validate_questions(questions)), quiz_id),
            )
        return {"id": quiz_id, "class_id": class_id, "title": title}

    def set_quiz_due_date(self, actor: str, quiz_id: str, due_on: str | None) -> None:
        """Allowed after submissions too, so a teacher can give more time."""
        with self._db() as db:
            self._managed(db, actor, self._quiz(db, quiz_id)["class_id"])
            db.execute(
                "UPDATE quizzes SET due_on = ? WHERE id = ?", (validate_due_date(due_on), quiz_id)
            )

    def delete_quiz(self, actor: str, quiz_id: str) -> None:
        with self._db() as db:
            self._managed(db, actor, self._quiz(db, quiz_id)["class_id"])
            db.execute("DELETE FROM quizzes WHERE id = ?", (quiz_id,))

    def get_quiz(self, actor: str, quiz_id: str) -> dict[str, Any]:
        with self._db() as db:
            quiz = self._quiz(db, quiz_id)
            can_manage = self._viewed(db, actor, quiz["class_id"])
            count = db.execute(
                "SELECT COUNT(*) FROM submissions WHERE quiz_id = ?", (quiz_id,)
            ).fetchone()[0]
            records = self._records(db, quiz["class_id"]) if can_manage else None
            mine = db.execute(
                "SELECT * FROM submissions WHERE quiz_id = ? AND student = ?", (quiz_id, actor)
            ).fetchone()
        questions = json.loads(quiz["questions"])
        record = {
            "id": quiz_id,
            "class_id": quiz["class_id"],
            "title": quiz["title"],
            "due_on": quiz["due_on"],
            "can_manage": can_manage,
            "questions": questions if can_manage else [_without_answer(q) for q in questions],
            "submission": None,
        }
        if records is not None:
            quiz_record = next(item for item in records.quizzes if item.id == quiz_id)
            submissions = [item for item in records.submissions if item.quiz_id == quiz_id]
            record["submissions"] = count
            record["average"] = quiz_average(quiz_record, submissions)
            record["question_averages"] = question_averages(quiz_record, submissions)
        if mine is not None:
            record["submission"] = _result(mine["id"], questions, json.loads(mine["points"])) | {
                "answers": json.loads(mine["answers"])
            }
        return record

    def submit_quiz(self, student: str, quiz_id: str, answers: list) -> dict[str, Any]:
        submission_id = uuid4().hex
        with self._db() as db:
            quiz = self._quiz(db, quiz_id)
            if not self._is_member(db, student, quiz["class_id"]):
                raise AccessError(403, "You are not in this class")
            questions = json.loads(quiz["questions"])
            if not isinstance(answers, list) or len(answers) != len(questions):
                raise ValidationError("Answer every question")
            points: dict[str, int] = {}
            for index, (question, answer) in enumerate(zip(questions, answers)):
                if question["type"] == "choice":
                    if not _is_int(answer, 0, len(question["options"]) - 1):
                        raise ValidationError("Choose one option for each multiple-choice question")
                    points[str(index)] = question["points"] if answer == question["answer"] else 0
                elif not isinstance(answer, str) or len(answer) > 20_000:
                    raise ValidationError("A written answer must be text")
            try:
                db.execute(
                    "INSERT INTO submissions VALUES (?, ?, ?, ?, ?)",
                    (submission_id, quiz_id, student, json.dumps(answers), json.dumps(points)),
                )
            except sqlite3.IntegrityError as exc:
                raise AccessError(409, "You have already submitted this quiz") from exc
            if len(points) < len(questions):
                self._notify_answers_to_mark(db, quiz, submission_id)
        return _result(submission_id, questions, points)

    def grade_submission(
        self, actor: str, submission_id: str, grades: dict[int, int]
    ) -> dict[str, Any]:
        with self._db() as db:
            row = db.execute(
                "SELECT submissions.points, submissions.student, submissions.quiz_id, "
                "quizzes.class_id, quizzes.title, quizzes.questions, quizzes.due_on "
                "FROM submissions JOIN quizzes ON quizzes.id = submissions.quiz_id "
                "WHERE submissions.id = ?",
                (submission_id,),
            ).fetchone()
            if row is None:
                raise AccessError(404, "Submission not found")
            self._managed(db, actor, row["class_id"])
            questions = json.loads(row["questions"])
            points = json.loads(row["points"])
            was_waiting = len(points) < len(questions)
            for key, value in grades.items():
                index = int(key) if str(key).isdecimal() else -1
                if not 0 <= index < len(questions) or questions[index]["type"] != "written":
                    raise ValidationError("Only written questions can be graded")
                if not _is_int(value, 0, questions[index]["points"]):
                    raise ValidationError(f"Points must be 0 to {questions[index]['points']}")
                points[str(index)] = value
            db.execute(
                "UPDATE submissions SET points = ? WHERE id = ?",
                (json.dumps(points), submission_id),
            )
            if was_waiting and len(points) == len(questions):
                if self._is_member(db, row["student"], row["class_id"]):
                    self._notify(
                        db,
                        row["student"],
                        "quiz_graded",
                        row["class_id"],
                        submission_id=submission_id,
                    )
                self._withdraw_if_marked(
                    db, QuizRecord(row["quiz_id"], row["title"], questions, row["due_on"])
                )
        return _result(submission_id, questions, points)

    def list_my_quizzes(self, student: str) -> list[dict[str, Any]]:
        with self._db() as db:
            return [
                {
                    "id": row["id"],
                    "class_id": klass["id"],
                    "title": row["title"],
                    "due_on": row["due_on"],
                    "submitted": row["submission_id"] is not None,
                }
                for klass in self._member_classes(db, student)
                for row in self._student_rows(db, klass["id"], student)
            ]

    def _student_rows(
        self, db: sqlite3.Connection, class_id: str, student: str
    ) -> list[sqlite3.Row]:
        return db.execute(
            "SELECT quizzes.id, quizzes.title, quizzes.due_on, quizzes.questions, "
            "submissions.id AS submission_id, submissions.answers, submissions.points "
            "FROM quizzes LEFT JOIN submissions "
            "ON submissions.quiz_id = quizzes.id AND submissions.student = ? "
            "WHERE quizzes.class_id = ? ORDER BY quizzes.rowid",
            (student, class_id),
        ).fetchall()

    def _progress(
        self, db: sqlite3.Connection, class_id: str, student: str, *, detail: bool = False
    ) -> dict[str, Any]:
        rows = self._student_rows(db, class_id, student)
        grades = []
        for row in rows:
            if row["submission_id"] is None:
                continue
            questions = json.loads(row["questions"])
            points = json.loads(row["points"])
            grade = _result(row["submission_id"], questions, points)
            grade |= {"quiz_id": row["id"], "title": row["title"]}
            if detail:  # For the teacher marking written answers.
                answers = json.loads(row["answers"])
                grade["written"] = [
                    {
                        "index": index,
                        "prompt": question["prompt"],
                        "answer": answers[index],
                        "max_points": question["points"],
                        "points": points.get(str(index)),
                    }
                    for index, question in enumerate(questions)
                    if question["type"] == "written"
                ]
            grades.append(grade)
        return {"completion": _completion(len(grades), len(rows)), "grades": grades}

    def my_progress(self, student: str) -> list[dict[str, Any]]:
        with self._db() as db:
            return [
                {"class_id": klass["id"], "class_name": klass["name"]}
                | self._progress(db, klass["id"], student)
                for klass in self._member_classes(db, student)
            ]

    def class_grades(self, actor: str, class_id: str) -> list[dict[str, Any]]:
        with self._db() as db:
            self._managed(db, actor, class_id)
            query = "SELECT student FROM members WHERE class_id = ? ORDER BY rowid"
            issued = dict(
                db.execute(
                    "SELECT student, id FROM certificates WHERE class_id = ?", (class_id,)
                ).fetchall()
            )
            return [
                {
                    "student": row["student"],
                    "eligible": self._eligible(db, class_id, row["student"]),
                    "certificate_id": issued.get(row["student"]),
                }
                | self._progress(db, class_id, row["student"], detail=True)
                for row in db.execute(query, (class_id,)).fetchall()
            ]

    def teacher_dashboard(self, teacher: str) -> dict[str, list[dict[str, Any]]]:
        """Open work and quiz results across the classes the teacher is assigned to."""
        if self.account_role(teacher) != "teacher":
            raise AccessError(403, "Only teachers can do this")
        board: dict[str, list[dict[str, Any]]] = {
            "classes": [],
            "to_mark": [],
            "overdue": [],
            "certificates_due": [],
            "quiz_results": [],
        }
        with self._db() as db:
            query = "SELECT * FROM classes WHERE owner = ? ORDER BY name"
            for klass in db.execute(query, (teacher,)).fetchall():
                overview = class_overview(self._records(db, klass["id"]), _today())
                summary = overview.pop("summary")
                board["classes"].append({"id": klass["id"], "name": klass["name"]} | summary)
                names = {"class_id": klass["id"], "class_name": klass["name"]}
                for section, rows in overview.items():
                    board[section] += [names | row for row in rows]
        board["overdue"].sort(key=lambda row: -len(row["quiz_titles"]))
        return board

    def admin_overview(self, actor: str) -> list[dict[str, Any]]:
        """Every class with its teacher and figures, for comparing them."""
        self._require_admin(actor)
        with self._db() as db:
            return [
                {"id": klass["id"], "name": klass["name"], "teacher": self._teacher(klass)}
                | class_overview(self._records(db, klass["id"]), _today())["summary"]
                for klass in db.execute("SELECT * FROM classes ORDER BY name").fetchall()
            ]

    def _records(self, db: sqlite3.Connection, class_id: str) -> ClassRecords:
        quizzes = db.execute(
            "SELECT id, title, questions, due_on FROM quizzes WHERE class_id = ? ORDER BY rowid",
            (class_id,),
        ).fetchall()
        members = db.execute(
            "SELECT student FROM members WHERE class_id = ? ORDER BY rowid", (class_id,)
        ).fetchall()
        # A disabled account has no role, and nobody can act on its work.
        students = [
            row["student"] for row in members if self.account_role(row["student"]) == "student"
        ]
        submissions = db.execute(
            "SELECT submissions.id, quiz_id, student, points FROM submissions "
            "JOIN quizzes ON quizzes.id = submissions.quiz_id "
            "WHERE quizzes.class_id = ? ORDER BY submissions.rowid",
            (class_id,),
        ).fetchall()
        certificates = db.execute(
            "SELECT student FROM certificates WHERE class_id = ?", (class_id,)
        ).fetchall()
        return ClassRecords(
            quizzes=[
                QuizRecord(row["id"], row["title"], json.loads(row["questions"]), row["due_on"])
                for row in quizzes
            ],
            students=students,
            submissions=[
                SubmissionRecord(
                    row["id"], row["quiz_id"], row["student"], json.loads(row["points"])
                )
                for row in submissions
                if row["student"] in students
            ],
            certified={row["student"] for row in certificates},
        )

    # -- certificates ---------------------------------------------------

    def _eligible(self, db: sqlite3.Connection, class_id: str, student: str) -> bool:
        """In the class, which has quizzes, and every one is submitted and graded."""
        rows = self._student_rows(db, class_id, student)
        return (
            self._is_member(db, student, class_id)
            and bool(rows)
            and all(
                row["submission_id"] is not None
                and len(json.loads(row["points"])) == len(json.loads(row["questions"]))
                for row in rows
            )
        )

    def issue_certificate(
        self,
        actor: str,
        class_id: str,
        student: str,
        full_name: str,
        program: str | None = None,
        level: str = "",
    ) -> dict[str, Any]:
        certificate_id = uuid4().hex
        with self._db() as db:
            klass = self._managed(db, actor, class_id)
            full_name = _printed_text(full_name, "Full name", MAX_FULL_NAME_CHARACTERS)
            program = _printed_text(
                klass["name"] if program is None else program,
                "Program name",
                MAX_PROGRAM_CHARACTERS,
            )
            if level.strip():
                level = _printed_text(level, "Level", MAX_LEVEL_CHARACTERS)
            else:
                level = ""
            if not self._eligible(db, class_id, student):
                raise AccessError(409, "This student has not finished every quiz of the class")
            try:
                db.execute(
                    "INSERT INTO certificates (id, class_id, class_name, student, full_name, "
                    "program, level, issued_on, issued_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        certificate_id,
                        class_id,
                        klass["name"],
                        student,
                        full_name,
                        program,
                        level,
                        date.today().isoformat(),
                        actor,
                    ),
                )
            except sqlite3.IntegrityError as exc:
                raise AccessError(409, "This student already has a certificate") from exc
            self._notify(db, student, "certificate_issued", class_id, certificate_id=certificate_id)
            return _certificate(self._certificate_row(db, certificate_id))

    def _certificate_row(self, db: sqlite3.Connection, certificate_id: str) -> sqlite3.Row:
        query = "SELECT * FROM certificates WHERE id = ?"
        row = db.execute(query, (certificate_id,)).fetchone()
        if row is None:
            raise AccessError(404, "Certificate not found")
        return row

    def list_certificates(self, actor: str) -> list[dict[str, Any]]:
        """Newest first: your own, plus those of the classes you manage."""
        with self._db() as db:
            managed = {
                klass["id"]
                for klass in db.execute("SELECT * FROM classes").fetchall()
                if self._manages(actor, klass)
            }
            rows = db.execute("SELECT * FROM certificates ORDER BY number DESC").fetchall()
        return [
            _certificate(row) | {"can_delete": row["class_id"] in managed}
            for row in rows
            if row["student"] == actor or row["class_id"] in managed
        ]

    def certificate_pdf(self, actor: str, certificate_id: str) -> bytes:
        with self._db() as db:
            row = self._certificate_row(db, certificate_id)
            if row["student"] != actor:
                self._managed(db, actor, row["class_id"])
        return render_certificate(_certificate(row))

    def delete_certificate(self, actor: str, certificate_id: str) -> None:
        with self._db() as db:
            self._managed(db, actor, self._certificate_row(db, certificate_id)["class_id"])
            db.execute("DELETE FROM certificates WHERE id = ?", (certificate_id,))

    # -- notifications --------------------------------------------------

    def _notify(
        self,
        db: sqlite3.Connection,
        user: str,
        kind: str,
        class_id: str,
        *,
        certificate_id: str | None = None,
        submission_id: str | None = None,
    ) -> None:
        db.execute(
            "INSERT INTO notifications "
            "(id, user, kind, class_id, certificate_id, submission_id, created_at) "
            "VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                uuid4().hex,
                user,
                kind,
                class_id,
                certificate_id,
                submission_id,
                datetime.now(timezone.utc).isoformat(),
            ),
        )

    def _withdraw(
        self, db: sqlite3.Connection, user: str, kinds: tuple[str, ...], class_id: str
    ) -> None:
        for kind in kinds:
            db.execute(
                "DELETE FROM notifications WHERE user = ? AND kind = ? AND class_id = ?",
                (user, kind, class_id),
            )

    def _notify_answers_to_mark(
        self, db: sqlite3.Connection, quiz: sqlite3.Row, submission_id: str
    ) -> None:
        """One unread notice per quiz, however many students submit."""
        teacher = self._teacher(self._class(db, quiz["class_id"]))
        if teacher is None:
            return
        unread = db.execute(
            "SELECT 1 FROM notifications "
            "JOIN submissions ON submissions.id = notifications.submission_id "
            "WHERE user = ? AND kind = 'answers_to_mark' AND read = 0 AND quiz_id = ?",
            (teacher, quiz["id"]),
        ).fetchone()
        if unread is None:
            self._notify(
                db, teacher, "answers_to_mark", quiz["class_id"], submission_id=submission_id
            )

    def _withdraw_if_marked(self, db: sqlite3.Connection, quiz: QuizRecord) -> None:
        rows = db.execute("SELECT points FROM submissions WHERE quiz_id = ?", (quiz.id,))
        if any(len(json.loads(row["points"])) < len(quiz.questions) for row in rows):
            return
        db.execute(
            "DELETE FROM notifications WHERE kind = 'answers_to_mark' "
            "AND submission_id IN (SELECT id FROM submissions WHERE quiz_id = ?)",
            (quiz.id,),
        )

    def list_notifications(self, actor: str) -> dict[str, Any]:
        """The latest ones, newest first; ``unread`` also counts those not listed."""
        with self._db() as db:
            rows = db.execute(
                "SELECT notifications.id, kind, notifications.class_id, classes.name AS class_name, "
                "created_at, read, submission_id, quiz_id, quizzes.title AS quiz_title "
                "FROM notifications "
                "JOIN classes ON classes.id = notifications.class_id "
                "LEFT JOIN submissions ON submissions.id = notifications.submission_id "
                "LEFT JOIN quizzes ON quizzes.id = submissions.quiz_id "
                "WHERE user = ? ORDER BY notifications.rowid DESC LIMIT ?",
                (actor, LISTED_NOTIFICATIONS),
            ).fetchall()
            unread = db.execute(
                "SELECT COUNT(*) FROM notifications WHERE user = ? AND read = 0", (actor,)
            ).fetchone()[0]
        return {
            "items": [dict(row) | {"read": bool(row["read"])} for row in rows],
            "unread": unread,
        }

    def mark_notification_read(self, actor: str, notification_id: str) -> None:
        with self._db() as db:
            query = "UPDATE notifications SET read = 1 WHERE id = ? AND user = ?"
            if not db.execute(query, (notification_id, actor)).rowcount:
                raise AccessError(404, "Notification not found")

    def mark_all_notifications_read(self, actor: str) -> None:
        with self._db() as db:
            db.execute("UPDATE notifications SET read = 1 WHERE user = ?", (actor,))

    # -- question bank --------------------------------------------------

    def add_bank_question(self, actor: str, class_id: str, question: dict) -> dict[str, Any]:
        return self.add_bank_questions(actor, class_id, [question])[0]

    def add_bank_questions(
        self, actor: str, class_id: str, questions: list[dict]
    ) -> list[dict[str, Any]]:
        """Add every question, or none of them when one is invalid."""
        with self._db() as db:
            self._managed(db, actor, class_id)
            added = [{"id": uuid4().hex} | validate_question(question) for question in questions]
            db.executemany(
                "INSERT INTO bank VALUES (?, ?, ?)",
                [(row["id"], class_id, json.dumps(_without_id(row))) for row in added],
            )
        return added

    def update_bank_question(self, actor: str, question_id: str, question: dict) -> dict[str, Any]:
        with self._db() as db:
            self._managed(db, actor, self._bank_class_id(db, question_id))
            question = validate_question(question)
            db.execute(
                "UPDATE bank SET question = ? WHERE id = ?", (json.dumps(question), question_id)
            )
        return {"id": question_id} | question

    def list_bank_questions(self, actor: str, class_id: str) -> list[dict[str, Any]]:
        with self._db() as db:
            can_manage = self._viewed(db, actor, class_id)
            query = "SELECT * FROM bank WHERE class_id = ? ORDER BY rowid"
            rows = db.execute(query, (class_id,)).fetchall()
        questions = [{"id": row["id"]} | json.loads(row["question"]) for row in rows]
        return questions if can_manage else [_without_answer(q) for q in questions]

    def _bank_class_id(self, db: sqlite3.Connection, question_id: str) -> str:
        row = db.execute("SELECT class_id FROM bank WHERE id = ?", (question_id,)).fetchone()
        if row is None:
            raise AccessError(404, "Question not found")
        return row["class_id"]

    def delete_bank_question(self, actor: str, question_id: str) -> None:
        with self._db() as db:
            self._managed(db, actor, self._bank_class_id(db, question_id))
            db.execute("DELETE FROM bank WHERE id = ?", (question_id,))
