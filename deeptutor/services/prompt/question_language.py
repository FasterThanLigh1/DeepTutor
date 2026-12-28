"""Answer a Vietnamese question in Vietnamese, whatever the account default is."""

from __future__ import annotations

import re
import unicodedata

VIETNAMESE = "vi"
MIN_VIETNAMESE_SHARE = 0.5
# Below this many words ("ok", "2", "continue") a message has no language of its own.
MIN_WORDS_TO_CHANGE_LANGUAGE = 3

_FENCED_CODE = re.compile(r"```.*?(?:```|\Z)", re.DOTALL)
_WORD = re.compile(r"[^\W\d_]{2,}")
# Letters no other major language uses: "à" is also French and "ă" also Romanian.
_VIETNAMESE_LETTER = re.compile(r"[đơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉĩịọỏốồổỗộớờởỡợụủũứừửữựỳỵỷỹ]")
# Common words typed without accents. Words that are also common in English,
# French, Spanish or Portuguese ("la", "de", "the", "em") are left out.
_UNACCENTED_WORDS = frozenset(
    "toi minh ban muon lam bai khong duoc nhung cua voi giup gi nao cau hoi hoc lop "
    "kiem tra giai thich viet trong nguoi nhu xem nay roi chua nhieu tai mot "
    "xin chao cam on nghia vi du hieu biet phuong trinh dich tieng".split()
)
_AMBIGUOUS_ACCENTED_WORDS = frozenset(
    "năm xin chào là gì và có mình cho bài tôi làm không trình tính hình nói thì mà cô".split()
)


def _vietnamese_share(words: list[str]) -> float:
    if any(_VIETNAMESE_LETTER.search(word) for word in words):
        matches = [
            word for word in words if not word.isascii() or word in _UNACCENTED_WORDS
        ]
    else:
        matches = [
            word
            for word in words
            if word in _UNACCENTED_WORDS or word in _AMBIGUOUS_ACCENTED_WORDS
        ]
        if len(matches) < 2:
            return 0.0
    return len(matches) / len(words)


def resolve_question_language(
    question: str, *, default: str, previous: str | None = None
) -> str:
    """Return ``vi`` for a Vietnamese question, otherwise *default*.

    ``previous`` is the language of the last reply. It decides for messages too
    short to tell, so "ok" does not switch a Vietnamese conversation to English.
    """
    text = unicodedata.normalize("NFC", _FENCED_CODE.sub(" ", question or "")).lower()
    words = _WORD.findall(text)
    if words and _vietnamese_share(words) >= MIN_VIETNAMESE_SHARE:
        return VIETNAMESE
    if previous == VIETNAMESE and len(words) < MIN_WORDS_TO_CHANGE_LANGUAGE:
        return VIETNAMESE
    return default


__all__ = ["resolve_question_language"]
