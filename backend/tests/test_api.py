import time
from fastapi.testclient import TestClient
from conftest import png_bytes
from app.main import app
import app.providers.simulation as sim


def new_project(c):
    return c.post("/api/projects", json={"name": "t"}).json()["id"]


def upload(c, pid, data=None, name="shoe.png", view="front"):
    return c.post(f"/api/projects/{pid}/images", files={"file": (name, data or png_bytes(), "image/png")}, data={"view": view})


def test_health_reports_simulation():
    with TestClient(app) as c:
        h = c.get("/api/health").json()
        assert h["simulation"] is True and h["ready"] is True


def test_upload_validation():
    with TestClient(app) as c:
        pid = new_project(c)
        assert upload(c, pid, b"GIF89a", "x.gif").status_code == 400          # extension
        assert upload(c, pid, b"not an image", "x.png").status_code == 400    # extension ok, bytes are not
        assert upload(c, pid, png_bytes(size=(16, 16))).status_code == 400    # too small
        ok = upload(c, pid)
        assert ok.status_code == 200 and ok.json()["analysis"]["kind"] == "local-basic"


def test_image_limit():
    with TestClient(app) as c:
        pid = new_project(c)
        for _ in range(4):
            assert upload(c, pid).status_code == 200
        assert upload(c, pid).status_code == 400


def test_generate_needs_images_and_blocks_parallel_runs():
    sim.DURATION = 1.0
    with TestClient(app) as c:
        pid = new_project(c)
        assert c.post(f"/api/projects/{pid}/generate", json={}).status_code == 400
        upload(c, pid)
        assert c.post(f"/api/projects/{pid}/generate", json={}).status_code == 200
        assert c.post(f"/api/projects/{pid}/generate", json={}).status_code == 409
        for _ in range(30):
            t = c.get(f"/api/projects/{pid}").json()["tasks"][0]
            if t["status"] not in ("pending", "running"):
                break
            time.sleep(0.3)
        # A simulated run must never look like a real result.
        assert t["status"] == "simulated" and t["simulated"] and not t["models"]


def test_files_are_served_only_from_the_project_folder():
    with TestClient(app) as c:
        pid = new_project(c)
        stored = upload(c, pid).json()["stored"]
        assert c.get(f"/api/files/{pid}/images/{stored}").status_code == 200
        assert c.get(f"/api/files/{pid}/%2e%2e/project.json").status_code == 404
        assert c.get("/api/files/not-a-uuid/x").status_code == 404


def test_delete_project_removes_it():
    with TestClient(app) as c:
        pid = new_project(c)
        assert c.delete(f"/api/projects/{pid}").status_code == 200
        assert c.get(f"/api/projects/{pid}").status_code == 404
