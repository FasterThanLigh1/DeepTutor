"""Copying Shared Library books into knowledge bases."""

from __future__ import annotations

import pytest

from deeptutor.api.routers import auth, knowledge
from tests.api.test_knowledge_router import _FakeInitializer, _ready_kb_manager
from tests.library.conftest import pdf_bytes

BOOK_NAME = "Biology - A. Author.pdf"


@pytest.fixture
def manager(client, tmp_path, monkeypatch):
    """A ready knowledge base named ``kb`` whose indexing is skipped."""
    fake = _ready_kb_manager(tmp_path)

    async def skip_indexing(*_args, **_kwargs):
        return None

    monkeypatch.setattr(knowledge, "get_kb_manager", lambda: fake)
    monkeypatch.setattr(knowledge, "_kb_base_dir", fake.base_dir)
    monkeypatch.setattr(knowledge, "KnowledgeBaseInitializer", _FakeInitializer)
    monkeypatch.setattr(knowledge, "run_initialization_task", skip_indexing)
    monkeypatch.setattr(knowledge, "run_upload_processing_task", skip_indexing)
    client.app.include_router(
        knowledge.router, prefix="/api", dependencies=[auth.Depends(auth.require_auth)]
    )
    return fake


def _raw_files(manager, name: str = "kb") -> dict[str, bytes]:
    raw_dir = manager.base_dir / name / "raw"
    return {path.name: path.read_bytes() for path in raw_dir.iterdir()} if raw_dir.exists() else {}


def test_new_knowledge_base_copies_books_beside_own_files(client, submit, manager):
    content = pdf_bytes("Plants")
    book_id = submit(content=content).json()["id"]
    client("root", "POST", f"/library/books/{book_id}/approve")

    response = client(
        "uma",
        "POST",
        "/knowledge-bases",
        data={"name": "science", "rag_provider": "llamaindex", "library_book_ids": [book_id]},
        files={"files": ("notes.txt", b"my notes", "text/plain")},
    )

    assert response.status_code == 200, response.text
    assert _raw_files(manager, "science") == {"notes.txt": b"my notes", BOOK_NAME: content}


def test_copy_stays_after_the_book_leaves_the_library(client, approved, manager):
    response = client(
        "uma", "POST", "/knowledge-bases/kb/upload", data={"library_book_ids": [approved]}
    )
    assert response.status_code == 200, response.text

    assert client("root", "DELETE", f"/library/books/{approved}").status_code == 204
    assert list(_raw_files(manager)) == [BOOK_NAME]


def test_books_with_the_same_title_do_not_overwrite_each_other(client, submit, manager):
    book_ids = [submit(content=pdf_bytes(text)).json()["id"] for text in ("One", "Two")]
    for book_id in book_ids:
        client("root", "POST", f"/library/books/{book_id}/approve")

    response = client(
        "uma", "POST", "/knowledge-bases/kb/upload", data={"library_book_ids": book_ids}
    )

    assert response.status_code == 200, response.text
    assert len(_raw_files(manager)) == 2


@pytest.mark.parametrize("path", ["/knowledge-bases", "/knowledge-bases/kb/upload"])
def test_only_approved_books_can_be_copied(client, submit, manager, path):
    pending = submit(user="sam").json()["id"]

    # Even the uploader and admins, who can read a pending book, cannot copy it.
    for user in ("sam", "root", "uma"):
        response = client(
            user, "POST", path, data={"name": "science", "library_book_ids": [pending]}
        )
        assert response.status_code == 404
        assert "no longer in the Shared Library" in response.json()["detail"]

    assert _raw_files(manager) == {}
    assert "science" not in manager.list_knowledge_bases()


def test_upload_needs_a_file_or_a_book(client, manager):
    assert client("uma", "POST", "/knowledge-bases/kb/upload").status_code == 400
