"""Shared Library: books anyone can submit and read once an admin approves them.

Identity comes only from the session; the rules live in ``LibraryService``.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from pathlib import Path
import shutil
import tempfile
from typing import Any

from fastapi import APIRouter, HTTPException, UploadFile
from fastapi.params import File, Form
from fastapi.responses import FileResponse
from pydantic import BaseModel

from deeptutor.api.utils.http_headers import content_disposition
from deeptutor.core.errors import ValidationError
from deeptutor.library import current_actor, get_library_service
from deeptutor.library.service import BOOK_EXTENSIONS, StoredFile, book_details, new_book_id
from deeptutor.reading import IngestionStatus, ReadingCatalogStore, ReadingError, SourceKind
from deeptutor.reading.models import MaterialManifest
from deeptutor.reading.store import _safe_filename
from deeptutor.runtime.isolated_worker import (
    IsolatedWorkerError,
    IsolatedWorkerTimeout,
    run_in_isolated_process,
)
from deeptutor.utils.document_validator import DocumentValidator

router = APIRouter()

BYTES_PER_MB = 1024 * 1024
MAX_BOOK_BYTES = DocumentValidator.MAX_FILE_SIZE
MAX_COVER_BYTES = 10 * BYTES_PER_MB


class BookInfo(BaseModel):
    id: str
    title: str
    author: str
    subject: str
    format: str
    byte_size: int
    status: str
    created_at: str
    has_cover: bool
    reason: str
    uploader_name: str


class BookList(BaseModel):
    books: list[BookInfo]


class LibraryBooks(BookList):
    can_review: bool


class RejectBody(BaseModel):
    reason: str


class OpenedBook(BaseModel):
    workspace_id: str


async def _run(action: Callable[..., Any], *args: Any) -> Any:
    """Run blocking library work off the event loop, with readable input errors."""
    try:
        return await asyncio.to_thread(action, *args)
    except ValidationError as exc:
        raise HTTPException(422, exc.message) from exc


# -- lists --------------------------------------------------------------


@router.get("/books", response_model=LibraryBooks)
async def list_books() -> dict[str, Any]:
    actor = current_actor()
    books = await _run(get_library_service().list_books, actor)
    return {"books": books, "can_review": actor.is_admin}


@router.get("/submissions", response_model=BookList)
async def list_submissions() -> dict[str, Any]:
    return {"books": await _run(get_library_service().list_submissions, current_actor())}


@router.get("/pending", response_model=BookList)
async def list_pending() -> dict[str, Any]:
    return {"books": await _run(get_library_service().list_pending, current_actor())}


# -- submitting ---------------------------------------------------------


def _book_filename(file: UploadFile) -> str:
    """The display name, or a readable refusal for anything but PDF and EPUB."""
    filename = Path((file.filename or "").strip()).name
    if filename.lower().endswith(".epub.zip"):
        filename = filename[: -len(".zip")]
    if Path(filename).suffix.lower() not in BOOK_EXTENSIONS:
        raise HTTPException(422, "Choose a PDF or EPUB file")
    return filename


async def _save_upload(file: UploadFile, target: Path, *, label: str, max_bytes: int) -> None:
    written = 0
    with target.open("wb") as sink:
        while chunk := await file.read(BYTES_PER_MB):
            written += len(chunk)
            if written > max_bytes:
                raise HTTPException(413, f"{label} can be at most {max_bytes // BYTES_PER_MB} MB")
            sink.write(chunk)
    if written == 0:
        raise HTTPException(422, f"{label} is empty")


def _worker_error(exc: IsolatedWorkerError) -> HTTPException:
    if isinstance(exc, IsolatedWorkerTimeout):
        return HTTPException(504, "This book took too long to process. Try a smaller file.")
    is_file_problem = (exc.remote_module, exc.remote_type) == (
        ReadingError.__module__,
        ReadingError.__name__,
    )
    if is_file_problem:
        return HTTPException(422, str(exc))
    return HTTPException(500, "This book could not be processed. Try again.")


async def _extract(
    source: Path, *, root: Path, filename: str, cover: Path | None
) -> MaterialManifest:
    """Extract in a separate process: PDF decoding would block other requests."""
    try:
        manifest = await run_in_isolated_process(
            "deeptutor.runtime.worker_tasks:ingest_library_book",
            str(source.resolve()),
            kwargs={
                "root": str(root.resolve()),
                "filename": filename,
                "cover_path": str(cover.resolve()) if cover else None,
            },
        )
    except IsolatedWorkerError as exc:
        raise _worker_error(exc) from exc
    if not isinstance(manifest, MaterialManifest):
        raise HTTPException(500, "This book could not be processed. Try again.")
    return manifest


def _stored_file(manifest: MaterialManifest, filename: str) -> StoredFile:
    return StoredFile(
        content_id=manifest.material_id,
        filename=filename,
        mime=manifest.mime,
        format=Path(filename).suffix.lower().removeprefix("."),
        byte_size=manifest.byte_size,
        unit_count=manifest.unit_count,
    )


@router.post("/books", response_model=BookInfo, status_code=201)
async def submit_book(
    file: UploadFile = File(...),  # noqa: B008
    title: str = Form(...),  # noqa: B008
    author: str = Form(...),  # noqa: B008
    subject: str = Form(...),  # noqa: B008
    cover: UploadFile | None = File(default=None),  # noqa: B008
) -> dict[str, Any]:
    """Store a PDF or EPUB and put it in the review queue."""
    actor = current_actor()
    library = get_library_service()
    details = await _run(book_details, title, author, subject)
    filename = _book_filename(file)
    book_id = new_book_id()
    submitted = False
    tmp_dir = Path(tempfile.mkdtemp(prefix="dt-library-"))
    try:
        source = tmp_dir / _safe_filename(filename, fallback="book")
        await _save_upload(file, source, label="The book", max_bytes=MAX_BOOK_BYTES)
        cover_path = None
        if cover is not None and cover.filename:
            cover_path = tmp_dir / "cover.upload"
            await _save_upload(
                cover, cover_path, label="The cover image", max_bytes=MAX_COVER_BYTES
            )
        manifest = await _extract(
            source, root=library.book_root(book_id), filename=filename, cover=cover_path
        )
        book = await _run(library.submit, actor, book_id, details, _stored_file(manifest, filename))
        submitted = True
        return book
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)
        if not submitted:
            library.discard_files(book_id)


# -- reviewing ----------------------------------------------------------


@router.post("/books/{book_id}/approve", response_model=BookInfo)
async def approve_book(book_id: str) -> dict[str, Any]:
    return await _run(get_library_service().approve, current_actor(), book_id)


@router.post("/books/{book_id}/reject", response_model=BookInfo)
async def reject_book(book_id: str, body: RejectBody) -> dict[str, Any]:
    return await _run(get_library_service().reject, current_actor(), book_id, body.reason)


@router.delete("/books/{book_id}", status_code=204)
async def remove_book(book_id: str) -> None:
    await _run(get_library_service().remove, current_actor(), book_id)


# -- reading ------------------------------------------------------------


@router.get("/books/{book_id}/file", response_class=FileResponse)
async def download_book(book_id: str) -> FileResponse:
    actor, library = current_actor(), get_library_service()
    book = await _run(library.get_book, actor, book_id)
    path = await _run(library.book_file, actor, book_id)
    return FileResponse(
        path,
        media_type=book["mime"] or "application/octet-stream",
        headers={
            "Content-Disposition": content_disposition(book["filename"], disposition="attachment")
        },
    )


@router.get("/books/{book_id}/cover", response_class=FileResponse)
async def book_cover(book_id: str) -> FileResponse:
    path = await _run(get_library_service().cover, current_actor(), book_id)
    return FileResponse(
        path, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=3600"}
    )


def _open_in_reader(book: dict[str, Any]) -> str:
    """Point the reader at the shared book; only notes and position are the reader's own."""
    catalog = ReadingCatalogStore()
    book_id = book["id"]
    catalog.upsert_material(
        content_id=book_id,
        material_id=book_id,
        filename=book["filename"],
        title=book["title"],
        source_kind=SourceKind.LIBRARY,
        mime=book["mime"],
        render_mode=book["format"],
        status=IngestionStatus.READY,
    )
    opened_before = catalog.collections_for_material(book_id)
    if opened_before:
        return opened_before[0]["workspace_id"]
    return catalog.create_workspace(book["title"], [book_id]).workspace_id


@router.post("/books/{book_id}/open", response_model=OpenedBook)
async def open_book(book_id: str) -> dict[str, str]:
    book = await _run(get_library_service().get_book, current_actor(), book_id)
    return {"workspace_id": await _run(_open_in_reader, book)}
