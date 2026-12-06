import asyncio, sys, types
from pathlib import Path
import pytest
from conftest import png_bytes
from app.providers.base import ImageInput, ProviderError
from app.providers import hf_space
from app.providers.hf_space import HfSpaceProvider, pick_glb
from app.schemas import GenSettings


@pytest.fixture(autouse=True)
def fake_gradio_client(monkeypatch):
    m = types.ModuleType("gradio_client")
    m.handle_file = lambda p: {"handled": p}
    monkeypatch.setitem(sys.modules, "gradio_client", m)


class Status:
    def __init__(self, code): self.code = code


class FakeJob:
    def __init__(self, result=None, error=None, done=True, code="PROCESSING"):
        self._r, self._e, self._d, self._c = result, error, done, code
    def done(self): return self._d
    def status(self): return Status(self._c)
    def result(self, timeout=None):
        if self._e: raise self._e
        return self._r


class FakeClient:
    def __init__(self, job): self.job, self.calls = job, []
    def submit(self, **kw):
        self.calls.append(kw); return self.job


def images(tmp_path, views):
    out = []
    for i, v in enumerate(views):
        f = tmp_path / f"{i}.png"; f.write_bytes(png_bytes())
        out.append(ImageInput(f, v, "image/png"))
    return out


def make(job):
    client = FakeClient(job)
    return HfSpaceProvider(client_factory=lambda space, token: client), client


def test_sends_only_front_image_with_documented_defaults(tmp_path):
    p, client = make(FakeJob(done=False))
    imgs = images(tmp_path, ["back", "front"])
    asyncio.run(p.create_task(imgs, GenSettings()))
    kw = client.calls[0]
    assert kw["image"] == {"handled": str(imgs[1].path)}
    assert kw["api_name"] == "/generation_all" and kw["steps"] == 30 and kw["octree_resolution"] == 256
    assert "mv_image_front" not in kw


def test_pending_then_running_status_has_no_invented_progress(tmp_path):
    for code, expected in [("PENDING", "pending"), ("PROCESSING", "running")]:
        p, _ = make(FakeJob(done=False, code=code))
        t = asyncio.run(p.create_task(images(tmp_path, ["front"]), GenSettings()))
        st = asyncio.run(p.get_task(t.id))
        assert st.status == expected and st.progress == 0


def test_success_picks_textured_glb(tmp_path):
    obj, glb = tmp_path / "white.obj", tmp_path / "textured.glb"
    obj.write_text("o"); glb.write_bytes(b"glb")
    p, _ = make(FakeJob(result=(str(obj), str(glb), "<html/>", {}, 7)))
    t = asyncio.run(p.create_task(images(tmp_path, ["front"]), GenSettings()))
    st = asyncio.run(p.get_task(t.id))
    assert st.status == "succeeded" and st.model_urls == {"glb": "file://" + str(glb)}


def test_pick_glb_accepts_dict_outputs_and_rejects_missing():
    assert pick_glb([{"path": "/x/a.obj"}, {"path": "/x/b.glb"}]) == "/x/b.glb"
    with pytest.raises(ProviderError):
        pick_glb(("/x/a.obj", "<html/>"))


def test_quota_error_is_explained(tmp_path):
    p, _ = make(FakeJob(error=RuntimeError("ZeroGPU quota exceeded, retry in 23:10:00")))
    t = asyncio.run(p.create_task(images(tmp_path, ["front"]), GenSettings()))
    st = asyncio.run(p.get_task(t.id))
    assert st.status == "failed" and "quota" in st.error.lower() and "24h" in st.error


def test_unknown_job_after_restart_fails_honestly():
    p, _ = make(FakeJob())
    st = asyncio.run(p.get_task("hf-gone"))
    assert st.status == "failed" and "restarted" in st.error


def test_missing_output_file_fails(tmp_path):
    p, _ = make(FakeJob(result=("/nope/a.obj", "/nope/b.glb")))
    t = asyncio.run(p.create_task(images(tmp_path, ["front"]), GenSettings()))
    assert asyncio.run(p.get_task(t.id)).status == "failed"


def test_connection_failure_is_retryable_provider_error(tmp_path):
    def boom(space, token): raise OSError("dns")
    p = HfSpaceProvider(client_factory=boom)
    with pytest.raises(ProviderError) as e:
        asyncio.run(p.create_task(images(tmp_path, ["front"]), GenSettings()))
    assert e.value.retryable
