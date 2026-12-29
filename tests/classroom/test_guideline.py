"""The study guideline: its steps, who may change or tick them, and what the AI reads."""

import asyncio

from deeptutor.classroom.guideline import parse_guideline, steps_of
from deeptutor.classroom.service import MAX_GUIDELINE_CHARACTERS
from deeptutor.tools.classroom import StudyGuidelineTool
from tests.classroom.test_api import make_class

GUIDELINE = """# IPMS course

Read the slides first.

1. Learn what IPMS means
   - Purpose
   - Scope

2. Learn what OKR means

## Practice
1) Write one OKR
"""


def titles(content):
    return [step["title"] for step in steps_of(parse_guideline(content))]


def test_numbered_lines_are_steps_and_indented_lines_are_their_details():
    blocks = parse_guideline(GUIDELINE.replace("\n", "\r\n"))
    assert [block["type"] for block in blocks] == ["text", "step", "step", "text", "step"]
    assert blocks[0]["markdown"] == "# IPMS course\n\nRead the slides first."
    assert blocks[1]["markdown"] == "- Purpose\n- Scope"
    assert [step["number"] for step in steps_of(blocks)] == [1, 2, 3]


def test_numbers_inside_code_or_nested_lists_are_not_steps():
    assert titles("```\n1. code\n```\n1. Real\n   1. nested\n   ```\n2. code\n   ```\n2. Next") == [
        "Real",
        "Next",
    ]
    assert titles("3 weeks of reading\n2026.5 goal") == []


def test_step_ids_survive_reordering_and_tell_repeated_steps_apart():
    first = {step["title"]: step["id"] for step in steps_of(parse_guideline("1. A\n2. B"))}
    second = {step["title"]: step["id"] for step in steps_of(parse_guideline("1. B\n2.  a"))}
    assert first["B"] == second["B"] and first["A"] == second["a"]
    repeated = steps_of(parse_guideline("1. Review\n2. Review"))
    assert repeated[0]["id"] != repeated[1]["id"]


def test_teacher_writes_students_tick_and_teacher_sees_progress(client, school):
    class_id = make_class(client, school)
    path = f"/classes/{class_id}/guideline"
    assert client("sam", "GET", path).json() == {"content": "", "blocks": [], "done": []}
    for outsider in ("sam", "sue", "tom", "uma"):
        assert client(outsider, "PUT", path, json={"content": "1. x"}).status_code == 403
    for outsider in ("sue", "tom", "uma"):
        assert client(outsider, "GET", path).status_code == 403
    assert client("tina", "PUT", path, json={"content": GUIDELINE}).status_code == 200

    view = client("sam", "GET", path).json()
    assert view["content"] == GUIDELINE and "students" not in view
    first = steps_of(view["blocks"])[0]["id"]
    step_path = f"{path}/steps/{first}"
    for not_a_member in ("tina", "sue"):
        assert client(not_a_member, "PUT", step_path, json={"done": True}).status_code == 403
    assert client("sam", "PUT", f"{path}/steps/unknown", json={"done": True}).status_code == 409
    for _ in range(2):
        assert client("sam", "PUT", step_path, json={"done": True}).status_code == 200
    assert client("sam", "GET", path).json()["done"] == [first]
    assert client("tina", "GET", path).json()["students"] == [
        {
            "student": school.people["sam"],
            "username": "sam",
            "full_name": "",
            "done": 1,
            "next": "Learn what OKR means",
        }
    ]

    client("tina", "PUT", path, json={"content": "1. New\n2. Learn what IPMS means"})
    assert client("sam", "GET", path).json()["done"] == [first]
    assert client("sam", "PUT", step_path, json={"done": False}).status_code == 200
    assert client("sam", "GET", path).json()["done"] == []

    too_long = {"content": "x" * (MAX_GUIDELINE_CHARACTERS + 1)}
    assert client("tina", "PUT", path, json=too_long).status_code == 422
    assert client("tina", "PUT", path, json={"content": " \n"}).status_code == 200
    assert client("tina", "GET", path).json()["content"] == ""


def test_ai_reads_the_session_students_steps(client, school, as_user):
    class_id = make_class(client, school)
    path = f"/classes/{class_id}/guideline"

    def ai_reads(user="sam", role="student"):
        with as_user(school.people[user], role=role):
            return asyncio.run(StudyGuidelineTool().execute(user_id="other")).content

    assert "not written a study guideline yet" in ai_reads()
    client("tina", "PUT", path, json={"content": GUIDELINE})
    steps = steps_of(client("sam", "GET", path).json()["blocks"])
    client("sam", "PUT", f"{path}/steps/{steps[0]['id']}", json={"done": True})
    text = ai_reads()
    assert f"[CS](/classes/{class_id})" in text
    assert "- [x] Step 1: Learn what IPMS means\n  - Purpose" in text
    assert "Next step: Step 2: Learn what OKR means" in text
    for step in steps[1:]:
        client("sam", "PUT", f"{path}/steps/{step['id']}", json={"done": True})
    assert "Every step is done." in ai_reads()
    assert ai_reads("sue") == "You are not in any class."
