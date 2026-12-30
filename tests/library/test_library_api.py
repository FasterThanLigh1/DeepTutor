from __future__ import annotations

from deeptutor.multi_user.identity import delete_user, set_user_info
from tests.library.conftest import pdf_bytes


def _titles(response) -> list[str]:
    assert response.status_code == 200, response.text
    return [book["title"] for book in response.json()["books"]]


def test_login_is_required(client):
    assert client("", "GET", "/library/books").status_code == 401


def test_pending_book_is_visible_only_to_its_uploader_and_admins(client, submit):
    response = submit()
    assert response.status_code == 201, response.text
    book = response.json()
    assert (book["status"], book["format"], book["has_cover"]) == ("pending", "pdf", True)

    assert _titles(client("uma", "GET", "/library/books")) == []
    assert _titles(client("sam", "GET", "/library/submissions")) == ["Biology"]
    assert _titles(client("root", "GET", "/library/pending")) == ["Biology"]
    assert client("sam", "GET", "/library/pending").status_code == 403
    for action in ("file", "cover"):
        path = f"/library/books/{book['id']}/{action}"
        assert client("uma", "GET", path).status_code == 404
        assert client("root", "GET", path).status_code == 200
    assert client("uma", "POST", f"/library/books/{book['id']}/open").status_code == 404


def test_only_admins_review(client, submit):
    book_id = submit().json()["id"]
    assert client("sam", "POST", f"/library/books/{book_id}/approve").status_code == 403
    rejection = client("sam", "POST", f"/library/books/{book_id}/reject", json={"reason": "Mine"})
    assert rejection.status_code == 403


def test_only_admins_are_told_they_can_review(client):
    assert client("root", "GET", "/library/books").json()["can_review"] is True
    assert client("sam", "GET", "/library/books").json()["can_review"] is False


def test_approved_book_is_shared_with_everyone(client, approved):
    books = client("uma", "GET", "/library/books").json()["books"]
    assert [book["id"] for book in books] == [approved]
    assert _titles(client("sam", "GET", "/library/submissions")) == []

    download = client("uma", "GET", f"/library/books/{approved}/file")
    assert download.content.startswith(b"%PDF")
    assert download.headers["content-disposition"].startswith('attachment; filename="biology.pdf"')
    assert client("root", "POST", f"/library/books/{approved}/approve").status_code == 409


def test_everyone_sees_the_uploaders_full_name_or_username(client, approved):
    def uploader_name() -> str:
        (book,) = client("uma", "GET", "/library/books").json()["books"]
        return book["uploader_name"]

    assert uploader_name() == "sam"
    set_user_info("sam", {"full_name": "Sam Example"})
    assert uploader_name() == "Sam Example"
    delete_user("sam")
    assert uploader_name() == "sam"


def test_rejection_needs_a_reason_and_the_uploader_sees_it(client, submit):
    book_id = submit().json()["id"]
    path = f"/library/books/{book_id}/reject"
    assert client("root", "POST", path, json={"reason": "  "}).status_code == 422
    assert client("root", "POST", path, json={"reason": "Pages missing"}).status_code == 200

    (book,) = client("sam", "GET", "/library/submissions").json()["books"]
    assert (book["status"], book["reason"]) == ("rejected", "Pages missing")


def test_same_file_is_refused_until_the_first_copy_is_rejected(client, submit):
    content = pdf_bytes()
    first = submit(content=content).json()["id"]
    duplicate = submit("uma", "Same book", content)
    assert duplicate.status_code == 422
    assert duplicate.json()["detail"] == "This file is already waiting for approval"

    client("root", "POST", f"/library/books/{first}/reject", json={"reason": "Wrong title"})
    assert submit("uma", "Same book", content).status_code == 201


def test_bad_uploads_are_refused_and_leave_no_files(client, submit):
    from deeptutor.library import get_library_service

    details = {"title": "T", "author": "A", "subject": "S"}
    wrong_type = client(
        "sam", "POST", "/library/books", data=details, files={"file": ("a.docx", b"x")}
    )
    assert wrong_type.status_code == 422
    assert submit(content=b"not a pdf").status_code == 422
    assert submit(cover=("cover.png", b"not an image", "image/png")).status_code == 422
    assert submit(title=" ").status_code == 422

    books_root = get_library_service().books_root
    assert not books_root.exists() or list(books_root.iterdir()) == []


def test_uploader_withdraws_only_unshared_books(client, submit, approved):
    assert client("sam", "DELETE", f"/library/books/{approved}").status_code == 403
    waiting = submit(title="Chemistry", content=pdf_bytes("Atoms")).json()["id"]
    assert client("uma", "DELETE", f"/library/books/{waiting}").status_code == 404
    assert client("sam", "DELETE", f"/library/books/{waiting}").status_code == 204
    assert _titles(client("sam", "GET", "/library/submissions")) == []
