"""A Vietnamese question gets a Vietnamese answer, whatever the account default is."""

import unicodedata

import pytest

from deeptutor.services import i18n
from deeptutor.services.prompt.question_language import resolve_question_language
from deeptutor.services.session.sqlite_store import SQLiteSessionStore
from deeptutor.services.session.turn_runtime import TurnRuntimeManager


@pytest.mark.parametrize(
    "question",
    [
        "Quang hợp là gì?",
        "xin chào",
        "Tôi muốn làm bài kiểm tra",
        "Giải phương trình x^2 + 2x = 0",
        "Cho mình xem bài quiz của class CS",
        "toi muon lam bai kiem tra",
        "giai thich giup minh photosynthesis",
        "Sửa lỗi code này:\n```python\nfor item in items:\n    print(item)\n```",
        unicodedata.normalize("NFD", "Quang hợp là gì?"),
    ],
)
def test_vietnamese_questions(question):
    assert resolve_question_language(question, default="en") == "vi"


@pytest.mark.parametrize(
    "question",
    [
        "",
        "2 + 2",
        "I want to do quiz",
        "What does the word phở mean?",
        "Explain 'Tiếng Việt' to me",
        "Où est la vie de Marie à Paris ?",
        "No hay nada mejor que la escuela",
        "Você não pode fazer isso em casa",
        "Ce este o celulă și cum funcționează",
        "Cos'è la fotosintesi? Non lo so",
        "Can you give me a tai chi tip",
        "请解释光合作用",
    ],
)
def test_other_questions_keep_the_default(question):
    assert resolve_question_language(question, default="fr") == "fr"


def test_short_replies_stay_in_a_vietnamese_conversation():
    assert resolve_question_language("ok", default="en", previous="vi") == "vi"
    assert resolve_question_language("ok", default="en", previous="en") == "en"
    assert resolve_question_language("Please explain it again", default="en", previous="vi") == "en"


@pytest.mark.asyncio
async def test_turns_follow_the_question_unless_a_language_is_fixed(monkeypatch, tmp_path):
    store = SQLiteSessionStore(tmp_path / "question-language.db")
    runtime = TurnRuntimeManager(store)
    languages = []

    async def capture_turn(execution):
        languages.append(execution.payload["language"])
        await store.transition_turn(execution.turn_id, "completed")

    monkeypatch.setattr(runtime, "_run_turn", capture_turn)

    async def send(content, session_id=None, **extra):
        session, turn = await runtime.start_turn(
            {"session_id": session_id, "content": content, "language": "en", **extra}
        )
        await runtime._executions[turn["id"]].task
        return session["id"]

    session_id = await send("Quang hợp là gì?")
    await send("ok", session_id)
    await send("Now explain that in detail", session_id)
    await send("Quang hợp là gì?", reply_language_override="fr")
    assert languages == ["vi", "vi", "en", "fr"]


def test_vietnamese_backend_messages_are_complete():
    english, vietnamese = i18n._MESSAGES["en"], i18n._MESSAGES["vi"]
    assert vietnamese.keys() == english.keys()
    for key, text in english.items():
        fields = {part.split("}")[0] for part in text.split("{")[1:]}
        assert fields == {part.split("}")[0] for part in vietnamese[key].split("{")[1:]}, key
    assert i18n.t("api.partner_not_found", language="vi-VN") == vietnamese["api.partner_not_found"]
