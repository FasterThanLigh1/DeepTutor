"""The deployment's classroom service, wired to the multi-user stores."""

from __future__ import annotations

from pathlib import Path

from .service import ClassroomService


def _db_path() -> Path:
    from deeptutor.multi_user import paths

    return paths.SYSTEM_ROOT / "classroom.db"


def _account_role(user_id: str) -> str | None:
    from deeptutor.multi_user.identity import get_user_by_id

    found = get_user_by_id(user_id)
    if found is None or found[1].get("disabled"):
        return None
    return str(found[1].get("role") or "user")


def shareable_kb_names(user_id: str) -> set[str]:
    """Admin knowledge bases this account may attach to a class."""
    from deeptutor.multi_user.knowledge_access import admin_kb_manager, granted_kb_names

    if _account_role(user_id) == "admin":
        return set(admin_kb_manager().list_knowledge_bases())
    return granted_kb_names(user_id)


def get_classroom_service() -> ClassroomService:
    return ClassroomService(
        _db_path(), _account_role, lambda user_id, name: name in shareable_kb_names(user_id)
    )


def class_kb_names(user_id: str) -> set[str]:
    """Class knowledge bases of ``user_id``, without creating an unused database."""
    return get_classroom_service().class_kb_names(user_id) if _db_path().exists() else set()


def is_class_member(user_id: str) -> bool:
    return (
        _db_path().exists()
        and _account_role(user_id) == "student"
        and bool(get_classroom_service().list_classes(user_id))
    )


def managed_class_names(user_id: str) -> list[str]:
    """Names of the classes a teacher or admin manages."""
    if not _db_path().exists() or _account_role(user_id) not in ("teacher", "admin"):
        return []
    return [row["name"] for row in get_classroom_service().list_classes(user_id)]


def manages_classes(user_id: str) -> bool:
    return bool(managed_class_names(user_id))
