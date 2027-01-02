"""The person learners can reach when the app cannot help them.

One contact for the whole deployment, edited by administrators.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, fields
import json
import logging
from pathlib import Path
from typing import Any

from deeptutor.services.file_io import atomic_write_json

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class SupportContact:
    """Empty fields have not been filled in yet."""

    name: str = ""
    role: str = ""
    department: str = ""
    phone: str = ""
    email: str = ""
    address: str = ""


def _contact_file() -> Path:
    from deeptutor.multi_user.paths import get_admin_path_service

    return get_admin_path_service().get_settings_file("support_contact")


def _from_stored(stored: dict[str, Any]) -> SupportContact:
    values = {field.name: stored.get(field.name) for field in fields(SupportContact)}
    return SupportContact(
        **{name: value for name, value in values.items() if isinstance(value, str)}
    )


def load_support_contact() -> SupportContact:
    """Return the saved contact, or an empty one when missing or unreadable."""
    path = _contact_file()
    try:
        stored = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return SupportContact()
    except (OSError, ValueError):
        logger.warning("Support contact file %s is unreadable", path, exc_info=True)
        return SupportContact()
    if not isinstance(stored, dict):
        logger.warning("Support contact file %s is not an object", path)
        return SupportContact()
    return _from_stored(stored)


def save_support_contact(contact: SupportContact) -> SupportContact:
    """Replace the saved contact."""
    atomic_write_json(_contact_file(), asdict(contact))
    return contact


__all__ = ["SupportContact", "load_support_contact", "save_support_contact"]
