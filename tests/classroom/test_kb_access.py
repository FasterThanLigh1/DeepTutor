"""Class knowledge bases are read-only for members and end with membership or share."""

import pytest

from deeptutor.classroom import get_classroom_service
from deeptutor.core.errors import AccessError
from deeptutor.multi_user import knowledge_access


def access(as_user, user_id):
    with as_user(user_id, role="student"):
        listed = {item["name"] for item in knowledge_access.list_visible_knowledge_bases()}
        try:
            resource = knowledge_access.resolve_kb("admin:kb:cs")
        except AccessError:
            assert "cs" not in listed
            return False
        assert resource.read_only and "cs" in listed
        with pytest.raises(AccessError):
            knowledge_access.resolve_kb("admin:kb:cs", require_write=True)
        return True


def test_access_follows_membership_and_share(school, as_user):
    sam, tina = school.people["sam"], school.people["tina"]
    service = get_classroom_service()
    class_id = service.create_class(tina, "CS")["id"]
    with pytest.raises(AccessError):
        service.set_knowledge_bases(tina, class_id, ["secret"])
    service.set_knowledge_bases(tina, class_id, ["cs"])
    assert not access(as_user, sam)

    service.add_student(tina, class_id, sam)
    assert access(as_user, sam)

    school.share_with_tina()
    assert not access(as_user, sam)

    school.share_with_tina("cs")
    service.remove_student(tina, class_id, sam)
    assert not access(as_user, sam)


def test_admin_attachment_survives_teacher_saving(school):
    people = school.people
    service = get_classroom_service()
    class_id = service.create_class(people["tina"], "CS")["id"]
    service.add_student(people["tina"], class_id, people["sam"])
    service.set_knowledge_bases(people["root"], class_id, ["secret"])
    service.set_knowledge_bases(people["tina"], class_id, ["secret", "cs"])
    assert service.class_kb_names(people["sam"]) == {"secret", "cs"}
