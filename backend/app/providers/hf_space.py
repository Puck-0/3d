"""Free provider: a public Hugging Face Space called with gradio_client.

Endpoint and parameter names come from the Space's own "Use via API" page
(tencent/Hunyuan3D-2.1, endpoint /generation_all, copied by the owner on 2026-12-06).
Re-check that page if the Space is updated: parameters can change without notice.

Gradio calls are queued jobs, not provider task ids, so this class keeps the live job in memory
under a locally generated id. If the backend restarts, the job is gone (see get_task).

Honest limits (not hidden):
- The Space's default app takes ONE image. The mv_image_* fields exist in its API, but its code only
  uses them when running a multi-view model path, so only the front image is sent.
- Progress is unknown, so it is reported as 0 instead of an invented number.
"""
import asyncio
import logging
import uuid
from pathlib import Path
from typing import Any, Callable, Optional

from ..config import settings as app_settings
from ..schemas import GenSettings
from .base import CreatedTask, GenerationProvider, ImageInput, ProviderError, TaskState

log = logging.getLogger("studio.hf")

# Values copied from the Space's API example (/generation_all).
DEFAULTS = dict(steps=30, guidance_scale=5, seed=1234, octree_resolution=256,
                check_box_rembg=True, num_chunks=8000, randomize_seed=True)


def _default_client_factory(space: str, token: str):
    from gradio_client import Client
    try:
        return Client(space, token=token or None)
    except TypeError:                      # older gradio_client used hf_token
        return Client(space, hf_token=token or None)


def _as_path(v: Any) -> Optional[str]:
    if isinstance(v, str):
        return v
    if isinstance(v, dict):
        return v.get("path") or v.get("value") or v.get("name")
    return None


def pick_glb(result: Any) -> str:
    """The Space returns (white mesh, textured GLB, html, stats, seed). Choose the textured GLB."""
    items = result if isinstance(result, (list, tuple)) else [result]
    glbs = [p for p in (_as_path(i) for i in items) if p and p.lower().endswith(".glb")]
    if not glbs:
        raise ProviderError("The Space finished but returned no GLB file. Its output format may have changed.")
    # generation_all puts the untextured mesh first (OBJ) and the textured GLB second.
    return glbs[-1]


def friendly_error(e: Exception) -> str:
    m = str(e)
    low = m.lower()
    if "quota" in low or "zerogpu" in low or "gpu" in low and "limit" in low:
        return f"Hugging Face GPU quota is used up for today (it resets about 24h after first use). Details: {m[:200]}"
    if "queue" in low and "full" in low:
        return "The Hugging Face Space queue is full. Try again later."
    return f"The Hugging Face Space failed: {m[:300]}"


class HfSpaceProvider(GenerationProvider):
    name = "hf_space"

    def __init__(self, client_factory: Callable = _default_client_factory) -> None:
        self._factory = client_factory
        self._client = None
        self._jobs: dict[str, Any] = {}

    def _get_client(self):
        if self._client is None:
            self._client = self._factory(app_settings.hf_space, app_settings.hf_token)
        return self._client

    def build_kwargs(self, images: list[ImageInput], s: GenSettings) -> dict:
        from gradio_client import handle_file
        front = next((i for i in images if i.view == "front"), images[0])
        return {"image": handle_file(str(front.path)), **DEFAULTS}

    async def create_task(self, images: list[ImageInput], settings: GenSettings) -> CreatedTask:
        def start():
            client = self._get_client()
            return client.submit(**self.build_kwargs(images, settings), api_name=app_settings.hf_api_name)
        try:
            job = await asyncio.to_thread(start)
        except Exception as e:
            raise ProviderError(f"Could not reach the Hugging Face Space: {str(e)[:200]}", retryable=True)
        tid = "hf-" + uuid.uuid4().hex[:12]
        self._jobs[tid] = job
        return CreatedTask(id=tid)

    async def get_task(self, task_id: str) -> TaskState:
        job = self._jobs.get(task_id)
        if job is None:
            return TaskState(status="failed", error="The backend restarted while this job was running, so the Hugging Face job was lost. Generate again (it may have used GPU quota).")
        if not job.done():
            code = ""
            try:
                code = str(getattr(job.status(), "code", "")).upper()
            except Exception:
                pass
            return TaskState(status="pending" if ("PENDING" in code or "STARTING" in code) else "running", progress=0)
        try:
            result = await asyncio.to_thread(job.result, 0)
            src = pick_glb(result)
        except ProviderError as e:
            self._jobs.pop(task_id, None)
            return TaskState(status="failed", error=e.message)
        except Exception as e:
            self._jobs.pop(task_id, None)
            return TaskState(status="failed", error=friendly_error(e))
        self._jobs.pop(task_id, None)
        if not Path(src).is_file():
            return TaskState(status="failed", error="The Space returned a file path that does not exist on the backend.")
        return TaskState(status="succeeded", progress=100, model_urls={"glb": "file://" + src})
