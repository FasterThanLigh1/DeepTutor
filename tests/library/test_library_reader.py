from __future__ import annotations

from deeptutor.multi_user import grants


def _open(client, user: str, book_id: str) -> str:
    response = client(user, "POST", f"/library/books/{book_id}/open")
    assert response.status_code == 200, response.text
    return response.json()["workspace_id"]


def _note(client, user: str, book_id: str):
    return client(
        user,
        "PUT",
        f"/reading/materials/{book_id}/annotations",
        json={"locator": 1, "kind": "note", "quote": "Cells", "note": "Remember"},
    )


def test_book_opens_in_the_reader_and_reopens_in_the_same_place(client, approved):
    workspace_id = _open(client, "uma", approved)
    assert _open(client, "uma", approved) == workspace_id

    detail = client("uma", "GET", f"/reading/materials/{approved}")
    assert detail.status_code == 200, detail.text
    unit = client("uma", "GET", f"/reading/materials/{approved}/units/1")
    assert "unit of life" in unit.json()["text"]
    assert client("uma", "GET", f"/reading/materials/{approved}/raw").content.startswith(b"%PDF")


def test_notes_stay_private(client, approved):
    for user in ("uma", "sam"):
        _open(client, user, approved)
    assert _note(client, "uma", approved).status_code == 200

    path = f"/reading/materials/{approved}/annotations"
    assert len(client("uma", "GET", path).json()) == 1
    assert client("sam", "GET", path).json() == []


def test_removing_a_book_ends_access_for_everyone(client, approved):
    _open(client, "uma", approved)
    _note(client, "uma", approved)
    assert client("root", "DELETE", f"/library/books/{approved}").status_code == 204

    for path in ("", "/units/1", "/raw"):
        response = client("uma", "GET", f"/reading/materials/{approved}{path}")
        assert response.status_code == 404
        assert response.json()["detail"] == "This book is no longer in the Shared Library."
    assert client("uma", "POST", f"/library/books/{approved}/open").status_code == 404


def test_a_reader_removing_the_book_from_their_reading_keeps_it_shared(client, approved):
    _open(client, "uma", approved)
    _note(client, "uma", approved)
    assert client("uma", "DELETE", f"/reading/materials/{approved}").status_code == 200
    _open(client, "sam", approved)
    assert client("sam", "GET", f"/reading/materials/{approved}/units/1").status_code == 200


def test_restricted_learner_reads_approved_books(client, people, approved):
    grants.save_grant(people["uma"], grants.learner_grant(people["uma"]))
    workspace_id = _open(client, "uma", approved)
    workspace = client("uma", "GET", f"/reading/workspaces/{workspace_id}").json()
    tabs = workspace.get("workspace", workspace)["tabs"]
    assert [tab["material"]["material_id"] for tab in tabs] == [approved]
    assert client("uma", "GET", f"/reading/materials/{approved}/units/1").status_code == 200


def test_library_books_are_not_the_admins_own_materials(client, approved):
    _open(client, "root", approved)
    _note(client, "root", approved)
    assert client("root", "GET", "/reading/materials").json() == []
