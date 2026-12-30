"""Books shared with everyone after an admin approves them. Every access rule lives here."""

from __future__ import annotations

from collections.abc import Callable, Iterator
from contextlib import closing, contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
import logging
from pathlib import Path
import re
import shutil
import sqlite3
from typing import Any
from uuid import uuid4

from deeptutor.core.errors import AccessError, ValidationError
from deeptutor.utils.filenames import fit_filename_bytes, safe_filename

logger = logging.getLogger(__name__)

BOOK_EXTENSIONS = (".pdf", ".epub")
MAX_TITLE_CHARACTERS = 300
MAX_AUTHOR_CHARACTERS = 200
MAX_SUBJECT_CHARACTERS = 80
MAX_REASON_CHARACTERS = 1_000
COVER_NAME = "cover.jpg"
# Leaves room for the suffixes document parsers add to a file name.
MAX_COPY_NAME_BYTES = 200

PENDING = "pending"
APPROVED = "approved"
REJECTED = "rejected"

_BOOK_ID_RE = re.compile(r"^[0-9a-f]{32}$")

_SCHEMA = """
CREATE TABLE IF NOT EXISTS books (
    id TEXT PRIMARY KEY, content_id TEXT NOT NULL,
    title TEXT NOT NULL, author TEXT NOT NULL, subject TEXT NOT NULL,
    filename TEXT NOT NULL, mime TEXT NOT NULL, format TEXT NOT NULL,
    byte_size INTEGER NOT NULL, unit_count INTEGER NOT NULL,
    uploader TEXT NOT NULL, uploader_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending', reason TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL, reviewed_by TEXT, reviewed_at TEXT);
CREATE INDEX IF NOT EXISTS books_by_status ON books (status, title);
-- The same file can be waiting or shared only once; rejected copies may pile up.
CREATE UNIQUE INDEX IF NOT EXISTS one_live_copy ON books (content_id)
    WHERE status <> 'rejected';
"""


@dataclass(frozen=True, slots=True)
class Actor:
    """The account behind a request."""

    id: str
    name: str
    is_admin: bool


@dataclass(frozen=True, slots=True)
class BookDetails:
    title: str
    author: str
    subject: str


@dataclass(frozen=True, slots=True)
class StoredFile:
    """Facts about a book file already extracted into its own directory."""

    content_id: str
    filename: str
    mime: str
    format: str
    byte_size: int
    unit_count: int


def new_book_id() -> str:
    return uuid4().hex


def _now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _line(value: Any, label: str, limit: int) -> str:
    text = " ".join(value.split()) if isinstance(value, str) else ""
    if not text:
        raise ValidationError(f"{label} is required")
    if len(text) > limit:
        raise ValidationError(f"{label} can have at most {limit} characters")
    return text


def book_details(title: Any, author: Any, subject: Any) -> BookDetails:
    return BookDetails(
        title=_line(title, "Title", MAX_TITLE_CHARACTERS),
        author=_line(author, "Author", MAX_AUTHOR_CHARACTERS),
        subject=_line(subject, "Subject", MAX_SUBJECT_CHARACTERS),
    )


def _may_read(actor: Actor, row: sqlite3.Row) -> bool:
    return row["status"] == APPROVED or actor.is_admin or row["uploader"] == actor.id


class LibraryService:
    def __init__(
        self, db_path: Path, books_root: Path, display_names: Callable[[], dict[str, str]]
    ) -> None:
        """``display_names`` maps account ids to the names people see now."""
        self.db_path = db_path
        self.books_root = books_root
        self._display_names = display_names

    # -- storage --------------------------------------------------------

    @contextmanager
    def _write(self) -> Iterator[sqlite3.Connection]:
        """One write-locked transaction, so checks and writes cannot interleave."""
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        with closing(sqlite3.connect(self.db_path, timeout=30, isolation_level=None)) as conn:
            conn.row_factory = sqlite3.Row
            conn.executescript(_SCHEMA)
            conn.execute("BEGIN IMMEDIATE")
            yield conn
            conn.execute("COMMIT")

    def _rows(self, query: str, values: tuple[Any, ...] = ()) -> list[sqlite3.Row]:
        """Read without a write lock: the reader asks once per page of a book."""
        if not self.db_path.is_file():
            return []
        with closing(sqlite3.connect(self.db_path, timeout=30)) as conn:
            conn.row_factory = sqlite3.Row
            return conn.execute(query, values).fetchall()

    def book_root(self, book_id: str) -> Path:
        if not _BOOK_ID_RE.fullmatch(book_id):
            raise AccessError(404, "Book not found")
        return self.books_root / book_id

    # -- access ---------------------------------------------------------

    def _readable(self, actor: Actor, book_id: str) -> sqlite3.Row:
        """Someone else's unapproved book looks exactly like a missing one."""
        rows = self._rows("SELECT * FROM books WHERE id = ?", (book_id,))
        if not rows or not _may_read(actor, rows[0]):
            raise AccessError(404, "This book is not in the Shared Library")
        return rows[0]

    @staticmethod
    def _require_admin(actor: Actor) -> None:
        if not actor.is_admin:
            raise AccessError(403, "Only admins can review books")

    def _payloads(self, actor: Actor, rows: list[sqlite3.Row]) -> list[dict[str, Any]]:
        names = self._display_names() if rows else {}
        return [self._payload(actor, row, names) for row in rows]

    def _payload(self, actor: Actor, row: sqlite3.Row, names: dict[str, str]) -> dict[str, Any]:
        may_see_reason = actor.is_admin or row["uploader"] == actor.id
        return {
            "id": row["id"],
            "title": row["title"],
            "author": row["author"],
            "subject": row["subject"],
            "format": row["format"],
            "byte_size": row["byte_size"],
            "status": row["status"],
            "created_at": row["created_at"],
            "has_cover": (self.book_root(row["id"]) / COVER_NAME).is_file(),
            "reason": row["reason"] if may_see_reason else "",
            # The stored username still credits people whose account is gone.
            "uploader_name": names.get(row["uploader"]) or row["uploader_name"],
        }

    # -- reading --------------------------------------------------------

    def list_books(self, actor: Actor) -> list[dict[str, Any]]:
        rows = self._rows(
            "SELECT * FROM books WHERE status = ? ORDER BY title COLLATE NOCASE, id", (APPROVED,)
        )
        return self._payloads(actor, rows)

    def list_submissions(self, actor: Actor) -> list[dict[str, Any]]:
        """The actor's own books that are not shared (yet), newest first."""
        rows = self._rows(
            "SELECT * FROM books WHERE uploader = ? AND status <> ?"
            " ORDER BY created_at DESC, rowid DESC",
            (actor.id, APPROVED),
        )
        return self._payloads(actor, rows)

    def list_pending(self, actor: Actor) -> list[dict[str, Any]]:
        """The review queue, oldest first."""
        self._require_admin(actor)
        rows = self._rows(
            "SELECT * FROM books WHERE status = ? ORDER BY created_at, rowid", (PENDING,)
        )
        return self._payloads(actor, rows)

    def get_book(self, actor: Actor, book_id: str) -> dict[str, Any]:
        row = self._readable(actor, book_id)
        (book,) = self._payloads(actor, [row])
        return book | {"filename": row["filename"], "mime": row["mime"]}

    def content_dir(self, actor: Actor, book_id: str) -> Path | None:
        """The book's shared extracted content, or None when the actor may not read it."""
        try:
            row = self._readable(actor, book_id)
        except AccessError:
            return None
        return self.book_root(book_id) / row["content_id"]

    def book_file(self, actor: Actor, book_id: str) -> Path:
        """The original uploaded file."""
        content_dir = self.content_dir(actor, book_id)
        raw_dir = content_dir / "raw" if content_dir else None
        files = [path for path in raw_dir.iterdir() if path.is_file()] if raw_dir else []
        if not files:
            raise AccessError(404, "This book is not in the Shared Library")
        return files[0]

    def copy_source(self, actor: Actor, book_id: str) -> tuple[Path, str]:
        """An approved book's file and a readable name for a copy of it."""
        row = self._readable(actor, book_id)
        if row["status"] != APPROVED:
            raise AccessError(404, "This book is not in the Shared Library")
        extension = f".{row['format']}"
        name = safe_filename(f"{row['title']} - {row['author']}") + extension
        return self.book_file(actor, book_id), fit_filename_bytes(
            name, max_bytes=MAX_COPY_NAME_BYTES, suffix=extension
        )

    def cover(self, actor: Actor, book_id: str) -> Path:
        self._readable(actor, book_id)
        path = self.book_root(book_id) / COVER_NAME
        if not path.is_file():
            raise AccessError(404, "This book has no cover")
        return path

    def is_approved(self, book_id: str) -> bool:
        return bool(
            self._rows("SELECT 1 FROM books WHERE id = ? AND status = ?", (book_id, APPROVED))
        )

    def approved_ids(self) -> set[str]:
        return {row["id"] for row in self._rows("SELECT id FROM books WHERE status = 'approved'")}

    # -- changes --------------------------------------------------------

    def submit(
        self, actor: Actor, book_id: str, details: BookDetails, stored: StoredFile
    ) -> dict[str, Any]:
        """Register an extracted book for review."""
        with self._write() as db:
            same_file = db.execute(
                "SELECT * FROM books WHERE content_id = ? AND status <> ?",
                (stored.content_id, REJECTED),
            ).fetchone()
            if same_file is not None:
                raise ValidationError(self._duplicate_message(actor, same_file))
            db.execute(
                "INSERT INTO books (id, content_id, title, author, subject, filename, mime,"
                " format, byte_size, unit_count, uploader, uploader_name, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    book_id,
                    stored.content_id,
                    details.title,
                    details.author,
                    details.subject,
                    stored.filename,
                    stored.mime,
                    stored.format,
                    stored.byte_size,
                    stored.unit_count,
                    actor.id,
                    actor.name,
                    _now(),
                ),
            )
        return self.get_book(actor, book_id)

    @staticmethod
    def _duplicate_message(actor: Actor, row: sqlite3.Row) -> str:
        if row["status"] == APPROVED:
            return f"This file is already in the Shared Library as “{row['title']}”"
        if _may_read(actor, row):
            return f"This file is already waiting for approval as “{row['title']}”"
        return "This file is already waiting for approval"

    def _review(self, actor: Actor, book_id: str, status: str, reason: str) -> dict[str, Any]:
        self._require_admin(actor)
        with self._write() as db:
            row = db.execute("SELECT status FROM books WHERE id = ?", (book_id,)).fetchone()
            if row is None:
                raise AccessError(404, "This book was removed")
            if row["status"] != PENDING:
                raise AccessError(409, f"This book is already {row['status']}")
            db.execute(
                "UPDATE books SET status = ?, reason = ?, reviewed_by = ?, reviewed_at = ?"
                " WHERE id = ?",
                (status, reason, actor.id, _now(), book_id),
            )
        return self.get_book(actor, book_id)

    def approve(self, actor: Actor, book_id: str) -> dict[str, Any]:
        return self._review(actor, book_id, APPROVED, "")

    def reject(self, actor: Actor, book_id: str, reason: Any) -> dict[str, Any]:
        self._require_admin(actor)
        return self._review(
            actor, book_id, REJECTED, _line(reason, "A reason", MAX_REASON_CHARACTERS)
        )

    def remove(self, actor: Actor, book_id: str) -> None:
        """End in-app access for everyone. Uploaders may only withdraw unshared books."""
        self._readable(actor, book_id)
        with self._write() as db:
            row = db.execute("SELECT status FROM books WHERE id = ?", (book_id,)).fetchone()
            if row is not None and row["status"] == APPROVED and not actor.is_admin:
                raise AccessError(403, "Only admins can remove a shared book")
            db.execute("DELETE FROM books WHERE id = ?", (book_id,))
        self.discard_files(book_id)

    def discard_files(self, book_id: str) -> None:
        root = self.book_root(book_id)
        try:
            shutil.rmtree(root)
        except FileNotFoundError:
            return
        except OSError:
            logger.warning("Could not delete the files of library book %s", book_id, exc_info=True)
