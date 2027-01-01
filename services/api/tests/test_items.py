"""Ordered section content and per-activity fonts."""


def test_sequence_is_ordered_and_reorderable(world):
    w = world
    topic = w.topic["id"]
    base = f"/api/topics/{topic}"
    lesson = w.teacher.post(f"{base}/items", json={"kind": "lesson", "title": "درسنامه", "body": "$x^2$"}).json()
    lab = w.teacher.post(f"{base}/items", json={"kind": "lab", "title": "آزمایش"}).json()
    created = w.teacher.post(f"{base}/assignments", json={"title": "تمرین", "font": "sahel"})
    assert created.status_code == 201 and created.json()["font"] == "sahel"

    items = w.student.get(base).json()["items"]
    assert [i["kind"] for i in items] == ["lesson", "lab", "assignment"]
    assert items[2]["assignment"]["id"] == created.json()["id"] and items[2]["font"] == "sahel"

    ids = [items[2]["id"], lesson["id"], lab["id"]]
    assert w.teacher.put(f"{base}/items/order", json={"ids": ids}).status_code == 200
    assert [i["id"] for i in w.student.get(base).json()["items"]] == ids
    assert w.teacher.put(f"{base}/items/order", json={"ids": ids[:2]}).status_code == 400


def test_only_the_owner_edits_items_and_deleting_an_item_deletes_its_assignment(world):
    w = world
    base = f"/api/topics/{w.topic['id']}"
    assignment = w.teacher.post(f"{base}/assignments", json={"title": "تمرین"}).json()
    item = w.teacher.get(base).json()["items"][0]
    assert w.student.post(f"{base}/items", json={"kind": "lesson", "title": "x"}).status_code == 403
    assert w.other.delete(f"/api/items/{item['id']}").status_code == 404
    assert w.teacher.delete(f"/api/items/{item['id']}").status_code == 204
    assert w.teacher.get(f"/api/assignments/{assignment['id']}").status_code == 404
    assert w.teacher.get(base).json()["items"] == []


def test_unknown_font_is_rejected(world):
    url = f"/api/topics/{world.topic['id']}/assignments"
    assert world.teacher.post(url, json={"title": "t", "font": "comic"}).status_code == 422


def test_persian_digits_are_accepted_in_usernames(world):
    response = world.teacher.post("/api/auth/register", json={
        "username": "ali۱۲۳", "password": "password-123", "display_name": "علی"})
    assert response.status_code == 201 and response.json()["user"]["username"] == "ali123"
