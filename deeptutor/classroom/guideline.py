"""Read the steps of a Markdown study guideline.

Every numbered line that is not indented is one step. Lines indented below it
are its details, and everything else is plain text between the steps.
"""

from __future__ import annotations

from collections import Counter
import hashlib
import re
from textwrap import dedent
from typing import Any

_STEP_LINE = re.compile(r"\d{1,9}[.)]\s+(\S.*)")
_CODE_FENCE = re.compile(r"\s*(`{3,}|~{3,})")
_STEP_ID_LENGTH = 16


def _step_id(title: str, occurrence: int) -> str:
    """Depends on the wording only, so ticks survive reordering the steps."""
    wording = " ".join(title.casefold().split())
    return hashlib.sha256(f"{wording}\n{occurrence}".encode()).hexdigest()[:_STEP_ID_LENGTH]


def parse_guideline(content: str) -> list[dict[str, Any]]:
    """Split a guideline into ``text`` and ``step`` blocks, in reading order."""
    blocks: list[dict[str, Any]] = []
    occurrences: Counter[str] = Counter()
    open_fence = ""

    for line in content.replace("\r\n", "\n").split("\n"):
        starts_step = None if open_fence else _STEP_LINE.match(line)
        if starts_step:
            title = starts_step[1].strip()
            wording = " ".join(title.casefold().split())
            occurrences[wording] += 1
            blocks.append(
                {
                    "type": "step",
                    "id": _step_id(title, occurrences[wording]),
                    "number": occurrences.total(),
                    "title": title,
                    "lines": [],
                }
            )
            continue

        belongs_to_step = bool(open_fence) or not line.strip() or line[0].isspace()
        if not blocks or (blocks[-1]["type"] == "step" and not belongs_to_step):
            blocks.append({"type": "text", "lines": []})
        blocks[-1]["lines"].append(line)

        fence = _CODE_FENCE.match(line)
        if fence and not open_fence:
            open_fence = fence[1]
        elif fence and fence[1].startswith(open_fence):
            open_fence = ""

    for block in blocks:
        block["markdown"] = dedent("\n".join(block.pop("lines"))).strip("\n")
    return [block for block in blocks if block["type"] == "step" or block["markdown"].strip()]


def steps_of(blocks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [block for block in blocks if block["type"] == "step"]


def next_step(blocks: list[dict[str, Any]], done: set[str]) -> dict[str, Any] | None:
    return next((step for step in steps_of(blocks) if step["id"] not in done), None)
