"""Meshy API v2 (https://docs.meshy.ai/api/v2/). Fields below follow the docs
for POST /openapi/v2/image-to-3d and /openapi/v2/multi-image-to-3d and
GET /openapi/v2/tasks/{id}. Re-check the docs when upgrading: models and
limits change (e.g. meshy-7 retires Dec 31, 2026 as a mesh model)."""
import base64
import httpx
from ..config import settings as app_settings
from ..schemas import GenSettings
from .base import CreatedTask, GenerationProvider, ImageInput, ProviderError, TaskState

STATUS = {"PENDING": "pending", "IN_PROGRESS": "running", "SUCCEEDED": "succeeded",
          "FAILED": "failed", "CANCELED": "canceled"}
ERRORS = {
    400: "Meshy rejected the request: {detail}",
    401: "The Meshy API key is missing or invalid.",
    402: "Meshy reports not enough credits, a credit limit, or a free plan. API generation needs a paid plan with credits.",
    403: "Meshy content moderation blocked an input image.",
    404: "Meshy could not find that task.",
    429: "Meshy rate limit or too many queued tasks. Try again shortly.",
}
# Quality profile -> documented remesh parameters. The "high" profile keeps the raw mesh.
PROFILE = {
    "high": {"should_remesh": False},
    "balanced": {"should_remesh": True, "target_polycount": 30000},
    "realtime": {"should_remesh": True, "target_polycount": 10000},
}


def _data_uri(img: ImageInput) -> str:
    return f"data:{img.mime};base64," + base64.b64encode(img.path.read_bytes()).decode()


class MeshyProvider(GenerationProvider):
    name = "meshy"

    def __init__(self) -> None:
        self.http = httpx.AsyncClient(
            base_url=app_settings.meshy_base_url,
            headers={"Authorization": f"Bearer {app_settings.meshy_api_key}"},
            timeout=httpx.Timeout(60.0, connect=15.0),
        )

    def build_payload(self, images: list[ImageInput], s: GenSettings) -> tuple[str, dict]:
        ordered = sorted(images, key=lambda i: i.view != "front")  # front view first
        payload: dict = {
            "ai_model": "latest",
            "texture_model": "meshy-7",
            "enable_pbr": s.enable_pbr,
            "texture_resolution": s.texture_resolution,
            "geometry_resolution": s.geometry_resolution,
            "target_formats": s.target_formats,
            **PROFILE[s.quality_profile],
        }
        if len(ordered) == 1:
            payload["image_url"] = _data_uri(ordered[0])
            return "/openapi/v2/image-to-3d", payload
        payload["image_urls"] = [_data_uri(i) for i in ordered]
        return "/openapi/v2/multi-image-to-3d", payload

    def _raise(self, r: httpx.Response) -> None:
        detail = ""
        try:
            j = r.json()
            detail = j.get("message") or j.get("error") or str(j)
        except Exception:
            detail = r.text[:200]
        msg = ERRORS.get(r.status_code, f"Meshy error {r.status_code}: {{detail}}").format(detail=detail)
        raise ProviderError(msg, r.status_code, retryable=r.status_code in (429, 500, 502, 503, 504))

    async def create_task(self, images, settings):
        path, payload = self.build_payload(images, settings)
        try:
            r = await self.http.post(path, json=payload)
        except httpx.HTTPError as e:
            raise ProviderError(f"Could not reach Meshy: {e}", retryable=True)
        if r.status_code not in (200, 201, 202):
            self._raise(r)
        j = r.json()
        # The docs' task object has "id"; some v1-style responses wrap it in "result".
        tid = j.get("id") or j.get("result")
        if not tid:
            raise ProviderError("Meshy response did not contain a task id.")
        return CreatedTask(id=tid, consumed_credits=j.get("consumed_credits"))

    async def get_task(self, task_id):
        try:
            r = await self.http.get(f"/openapi/v2/tasks/{task_id}")
        except httpx.HTTPError as e:
            raise ProviderError(f"Could not reach Meshy: {e}", retryable=True)
        if r.status_code != 200:
            self._raise(r)
        j = r.json()
        out = j.get("output") or {}
        err = (j.get("task_error") or {})
        return TaskState(
            status=STATUS.get(j.get("status", ""), "running"),
            progress=int(j.get("progress") or 0),
            error=(err.get("message") if isinstance(err, dict) else str(err)) or None,
            consumed_credits=j.get("consumed_credits"),
            model_urls=out.get("model_urls") or {},
            texture_urls=out.get("texture_urls") or [],
            thumbnail_url=out.get("thumbnail_url"),
        )
