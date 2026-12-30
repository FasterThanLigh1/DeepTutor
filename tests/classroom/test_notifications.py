"""Class events notify the right person once; only they can read the notice."""

CHOICE = {"type": "choice", "prompt": "1+1", "options": ["1", "2"], "answer": 1, "points": 1}


def inbox(client, user):
    response = client(user, "GET", "/notifications")
    assert response.status_code == 200, response.text
    return response.json()


def kinds(client, user):
    return [item["kind"] for item in inbox(client, user)["items"]]


def test_events_notify_once_and_follow_the_person(client, school):
    sam = school.people["sam"]
    class_id = school.new_class("CS")  # Also assigns tina.
    path = f"/classes/{class_id}"
    for _ in range(2):
        client("tina", "POST", f"{path}/students", json={"student_id": sam})
        client("root", "PUT", f"{path}/teacher", json={"teacher_id": school.people["tina"]})
    assert kinds(client, "tina") == ["teacher_assigned"]
    assert kinds(client, "sam") == ["student_added"]

    body = {"title": "one", "questions": [CHOICE]}
    quiz_id = client("tina", "POST", f"{path}/quizzes", json=body).json()["id"]
    client("sam", "POST", f"/quizzes/{quiz_id}/submission", json={"answers": [1]})
    certificate = {"student_id": sam, "full_name": "Sam"}
    assert client("tina", "POST", f"{path}/certificates", json=certificate).status_code == 200

    client("tina", "DELETE", f"{path}/students/{sam}")
    assert kinds(client, "sam") == ["certificate_issued"]
    client("root", "PUT", f"{path}/teacher", json={"teacher_id": school.people["tom"]})
    assert (kinds(client, "tina"), kinds(client, "tom")) == ([], ["teacher_assigned"])

    client("root", "DELETE", path)
    assert inbox(client, "sam") == {"items": [], "unread": 0}


def test_people_read_and_mark_only_their_own(client, school):
    class_id = school.new_class("CS")
    client(
        "tina", "POST", f"/classes/{class_id}/students", json={"student_id": school.people["sam"]}
    )
    notice = inbox(client, "sam")["items"][0]
    assert (notice["class_name"], notice["read"]) == ("CS", False)
    read = f"/notifications/{notice['id']}/read"

    assert client("", "GET", "/notifications").status_code == 401
    assert client("sue", "POST", read).status_code == 404
    client("sue", "POST", "/notifications/read-all")
    assert inbox(client, "sue") == {"items": [], "unread": 0}
    assert inbox(client, "sam")["unread"] == 1

    assert client("sam", "POST", read).status_code == 200
    assert inbox(client, "sam")["unread"] == 0
    client("tina", "POST", "/notifications/read-all")
    assert inbox(client, "tina")["unread"] == 0
