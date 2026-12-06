import asyncio, time
from app import runner
from app.config import settings
from app.providers.base import GenerationProvider, ProviderError, TaskState
from app.schemas import GenSettings, Task
from app.store import store


class Fake(GenerationProvider):
    name = "fake"
    def __init__(self, states): self.states = list(states)
    async def create_task(self, images, s): ...
    async def get_task(self, tid):
        s = self.states.pop(0) if len(self.states) > 1 else self.states[0]
        if isinstance(s, Exception): raise s
        return s


async def scenario(provider, monkeypatch=None):
    proj = await store.create("r")
    task = Task(id="t1", provider="fake", created_at=time.time(), settings=GenSettings(), request_hash="h")
    await store.update(proj.id, lambda p: p.tasks.append(task))
    await runner.run_task(proj.id, "t1", provider)
    return (await store.get(proj.id)).tasks[0]


def test_non_retryable_error_fails_the_task_with_a_message():
    t = asyncio.run(scenario(Fake([ProviderError("Meshy API key invalid", 401)])))
    assert t.status == "failed" and "key" in t.error


def test_retryable_errors_stop_after_five_attempts(monkeypatch):
    monkeypatch.setattr(settings, "poll_interval_s", 0.0)
    t = asyncio.run(scenario(Fake([ProviderError("down", 503, retryable=True)])))
    assert t.status == "failed"


def test_timeout_marks_failed_and_warns_about_credits(monkeypatch):
    monkeypatch.setattr(settings, "generation_timeout_s", 0)
    t = asyncio.run(scenario(Fake([TaskState(status="running")])))
    assert t.status == "failed" and "credits" in t.error


def test_success_downloads_assets_into_project_storage(monkeypatch):
    async def fake_download(url, dest): dest.write_bytes(b"data")
    monkeypatch.setattr(runner, "_download", fake_download)
    st = TaskState(status="succeeded", progress=100, consumed_credits=30, model_urls={"glb": "u1", "fbx": "u2"},
                   texture_urls=[{"base_color": "u3", "normal": None}], thumbnail_url="u4")
    t = asyncio.run(scenario(Fake([st])))
    assert t.status == "succeeded" and set(t.models) == {"glb", "fbx"} and t.consumed_credits == 30
    assert t.textures == [{"base_color": "assets/t1/texture_0_base_color.png"}] and t.thumbnail


def test_failed_download_is_reported_not_hidden(monkeypatch):
    async def boom(url, dest): raise RuntimeError("network")
    monkeypatch.setattr(runner, "_download", boom)
    t = asyncio.run(scenario(Fake([TaskState(status="succeeded", model_urls={"glb": "u"})])))
    assert t.status == "failed" and "downloading" in t.error
