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


def _student_jobs() -> dict[str, str]:
    from deeptutor.multi_user.identity import list_user_info

    return {
        str(user["id"]): str(user["job"])
        for user in list_user_info()
        if user["role"] == "student" and not user["disabled"]
    }


def shareable_kb_names(user_id: str) -> set[str]:
    """Admin knowledge bases this account may attach to a class."""
    from deeptutor.multi_user.knowledge_access import admin_kb_manager, granted_kb_names

    if _account_role(user_id) == "admin":
        return set(admin_kb_manager().list_knowledge_bases())
    return granted_kb_names(user_id)


def get_classroom_service() -> ClassroomService:
    return ClassroomService(
        _db_path(),
        _account_role,
        lambda user_id, name: name in shareable_kb_names(user_id),
        _student_jobs,
    )


def class_kb_names(user_id: str) -> set[str]:
    """Class knowledge bases of ``user_id``, without creating an unused database."""
    return get_classroom_service().class_kb_names(user_id) if _db_path().exists() else set()


def has_classes(user_id: str) -> bool:
    """Whether a student is in a class, or one is marked for their job."""
    return _db_path().exists() and bool(get_classroom_service().my_classes(user_id))


def join_required_classes(user_id: str, previous_job: str | None = None) -> None:
    if _db_path().exists():
        get_classroom_service().join_required_classes(user_id, previous_job)


def managed_class_names(user_id: str) -> list[str]:
    """Names of the classes a teacher or admin manages."""
    if not _db_path().exists() or _account_role(user_id) not in ("teacher", "admin"):
        return []
    return [row["name"] for row in get_classroom_service().list_classes(user_id)]


def manages_classes(user_id: str) -> bool:
    return bool(managed_class_names(user_id))
