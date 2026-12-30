"""The deployment's Shared Library, wired to the signed-in account."""

from __future__ import annotations

from pathlib import Path

from .service import Actor, LibraryService


def get_library_service() -> LibraryService:
    from deeptutor.multi_user import paths

    return LibraryService(
        paths.SYSTEM_ROOT / "library.db", paths.SYSTEM_ROOT / "library", _display_names
    )


def _display_names() -> dict[str, str]:
    """Each account's full name, or its username when no full name is set."""
    from deeptutor.multi_user.identity import list_user_info

    return {
        str(user["id"]): str(user["full_name"]).strip() or str(user["username"])
        for user in list_user_info()
    }


def current_actor() -> Actor:
    from deeptutor.multi_user.context import get_current_user

    user = get_current_user()
    return Actor(id=user.id, name=user.username, is_admin=user.is_admin)


def readable_content_dir(book_id: str) -> Path | None:
    """Shared content the current account may read now; None once a book is removed."""
    return get_library_service().content_dir(current_actor(), book_id)


__all__ = [
    "Actor",
    "LibraryService",
    "current_actor",
    "get_library_service",
    "readable_content_dir",
]
