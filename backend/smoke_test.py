import io, os, time
os.environ.update(SIMULATION_MODE="true", DATA_DIR="/tmp/studio-test", POLL_INTERVAL_S="0.5")
from fastapi.testclient import TestClient
from PIL import Image
from app.main import app

def png(color=(200, 60, 60), size=(640, 640)):
    b = io.BytesIO(); Image.new("RGB", size, color).save(b, "PNG"); return b.getvalue()

with TestClient(app) as c:
    assert c.get("/api/health").json()["simulation"] is True
    pid = c.post("/api/projects", json={"name": "t"}).json()["id"]
    assert c.post(f"/api/projects/{pid}/images", files={"file": ("x.gif", b"GIF89a", "image/gif")}).status_code == 400
    assert c.post(f"/api/projects/{pid}/images", files={"file": ("x.png", b"notanimage", "image/png")}).status_code == 400
    r = c.post(f"/api/projects/{pid}/images", files={"file": ("shoe.png", png(), "image/png")}, data={"view": "front"})
    assert r.status_code == 200, r.text
    assert c.post(f"/api/projects/{pid}/generate", json={}).status_code == 200
    assert c.post(f"/api/projects/{pid}/generate", json={}).status_code == 409  # already running
    import app.providers.simulation as sim; sim.DURATION = 1.0
    for _ in range(40):
        t = c.get(f"/api/projects/{pid}").json()["tasks"][0]
        if t["status"] not in ("pending", "running"): break
        time.sleep(0.5)
    assert t["status"] == "simulated" and not t["models"], t
    assert c.get(f"/api/files/{pid}/../project.json").status_code == 404
    assert c.get(f"/api/files/{pid}/images/{r.json()['stored']}").status_code == 200
    assert c.delete(f"/api/projects/{pid}").status_code == 200
print("backend smoke test passed")
