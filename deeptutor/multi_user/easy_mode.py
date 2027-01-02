"""Easy mode: the simple view for people who are new to the app.

Saved per person rather than in ``interface.json``: every administrator shares
one workspace, so one administrator's choice there would change the view of all
the others.
"""

from __future__ import annotations

from dataclasses import asdict, dataclass, replace
import json
import logging
from pathlib import Path
import re
import threading
from typing import Any, Literal, get_args

from deeptutor.services.file_io import atomic_write_json

from . import paths

logger = logging.getLogger(__name__)

TextSize = Literal["normal", "large", "larger"]
IntroStep = Literal["welcome", "invite", "done"]

_SAFE_USER_ID = re.compile(r"[A-Za-z0-9_-]+")
_write_lock = threading.Lock()


@dataclass(frozen=True)
class EasyModePreference:
    """One person's view. The defaults describe accounts older than Easy mode."""

    enabled: bool = False
    text_size: TextSize = "normal"
    intro: IntroStep = "invite"


NEW_ACCOUNT_PREFERENCE = EasyModePreference(enabled=True, text_size="large", intro="welcome")


def _preference_file(user_id: str) -> Path:
    if not _SAFE_USER_ID.fullmatch(user_id):
        raise ValueError("This account id cannot be used as a file name.")
    return paths.SYSTEM_ROOT / "easy_mode" / f"{user_id}.json"


def _from_stored(stored: dict[str, Any]) -> EasyModePreference:
    defaults = EasyModePreference()
    enabled = stored.get("enabled")
    text_size = stored.get("text_size")
    intro = stored.get("intro")
    return EasyModePreference(
        enabled=enabled if isinstance(enabled, bool) else defaults.enabled,
        text_size=text_size if text_size in get_args(TextSize) else defaults.text_size,
        intro=intro if intro in get_args(IntroStep) else defaults.intro,
    )


def load_easy_mode(user_id: str) -> EasyModePreference:
    """Return the saved view, or the defaults when it is missing or unreadable."""
    path = _preference_file(user_id)
    try:
        stored = json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return EasyModePreference()
    except (OSError, ValueError):
        logger.warning("Easy mode file %s is unreadable; using defaults", path, exc_info=True)
        return EasyModePreference()
    if not isinstance(stored, dict):
        logger.warning("Easy mode file %s is not an object; using defaults", path)
        return EasyModePreference()
    return _from_stored(stored)


def update_easy_mode(user_id: str, **changes: Any) -> EasyModePreference:
    """Change only the given fields and return the saved view."""
    with _write_lock:
        updated = replace(load_easy_mode(user_id), **changes)
        atomic_write_json(_preference_file(user_id), asdict(updated))
    return updated


def start_new_account_in_easy_mode(user_id: str) -> None:
    """Give a new account the simple view. Never blocks creating the account."""
    try:
        update_easy_mode(user_id, **asdict(NEW_ACCOUNT_PREFERENCE))
    except (OSError, ValueError):
        logger.warning("Could not start account %r in Easy mode", user_id, exc_info=True)


__all__ = [
    "EasyModePreference",
    "IntroStep",
    "TextSize",
    "load_easy_mode",
    "start_new_account_in_easy_mode",
    "update_easy_mode",
]
