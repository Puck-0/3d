import hashlib, io, logging, time, uuid
from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI, File, Form, HTTPException, Query, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from PIL import Image

from . import runner
from .analysis import analyze
from .config import settings
from .providers import get_provider
from .providers.base import ImageInput, ProviderError
from .ratelimit import RateLimiter
from .schemas import (GenSettings, ImageInfo, ImagePatch, Project, ProjectCreate,
                      ProjectPatch, Task)
from .store import store

logging.basicConfig(level=settings.log_level, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("studio")
MIME = {"JPEG": ("image/jpeg", ".jpg"), "PNG": ("image/png", ".png"), "WEBP": ("image/webp", ".webp")}
EXTS = {".jpg", ".jpeg", ".png", ".webp"}
ACTIVE = ("pending", "running")
upload_limit = RateLimiter(60, 60)
generate_limit = RateLimiter(6, 600)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Resume tracking for tasks that were running when the server stopped (no new API call).
    provider = get_provider()
    if provider:
        for p in await store.list():
            for t in p.tasks:
                if t.status in ACTIVE and t.provider == provider.name:
                    runner.spawn(p.id, t.id, provider)
    yield


app = FastAPI(title="3D Studio API", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=[o.strip() for o in settings.allowed_origins.split(",")],
                   allow_methods=["*"], allow_headers=["*"])


async def _project(pid: str) -> Project:
    try:
        return await store.get(pid)
    except KeyError:
        raise HTTPException(404, "Project not found.")


def _ip(req: Request) -> str:
    return req.client.host if req.client else "unknown"


@app.get("/api/health")
async def health():
    p = get_provider()
    return {
        "provider": p.name if p else None,
        "simulation": bool(p and p.simulated),
        "ready": p is not None,
        "message": None if p else "No generation provider configured. Set HF_TOKEN (free Hugging Face provider) or MESHY_API_KEY in the backend environment.",
        "limits": {"max_images": settings.max_images, "max_upload_mb": settings.max_upload_mb},
    }


@app.post("/api/projects")
async def create_project(body: ProjectCreate):
    return await store.create(body.name)


@app.get("/api/projects")
async def list_projects():
    return await store.list()


@app.get("/api/projects/{pid}")
async def get_project(pid: str):
    return await _project(pid)


@app.patch("/api/projects/{pid}")
async def patch_project(pid: str, body: ProjectPatch):
    await _project(pid)
    def fn(p: Project):
        if body.name: p.name = body.name
        if body.settings: p.settings = body.settings
    return await store.update(pid, fn)


@app.delete("/api/projects/{pid}")
async def delete_project(pid: str):
    await _project(pid)
    await store.delete(pid)
    return {"ok": True}


@app.post("/api/projects/{pid}/images")
async def upload_image(pid: str, request: Request, file: UploadFile = File(...), view: str = Form("front")):
    upload_limit.check(_ip(request))
    proj = await _project(pid)
    if len(proj.images) >= settings.max_images:
        raise HTTPException(400, f"A project holds at most {settings.max_images} images (the Meshy multi-image limit).")
    name = file.filename or "image"
    if Path(name).suffix.lower() not in EXTS:
        raise HTTPException(400, "Unsupported file type. Use JPG, PNG, or WEBP.")
    limit = settings.max_upload_mb * 1024 * 1024
    data = await file.read(limit + 1)
    if len(data) > limit:
        raise HTTPException(413, f"File is larger than {settings.max_upload_mb} MB.")
    try:
        img = Image.open(io.BytesIO(data)); fmt = img.format; img.verify()
    except Exception:
        raise HTTPException(400, "This file is not a valid image.")
    if fmt not in MIME:
        raise HTTPException(400, "Unsupported image format. Use JPG, PNG, or WEBP.")
    w, h = Image.open(io.BytesIO(data)).size
    if min(w, h) < 32:
        raise HTTPException(400, "Image is too small. Each side must be at least 32 px.")
    if view not in ImagePatch.model_fields["view"].annotation.__args__:
        view = "other"
    iid = uuid.uuid4().hex
    stored = f"{iid}{MIME[fmt][1]}"
    (store.files_dir(pid) / "images").mkdir(exist_ok=True)
    (store.files_dir(pid) / "images" / stored).write_bytes(data)
    info = ImageInfo(id=iid, filename=Path(name).name[:120], stored=stored, view=view, width=w, height=h,
                     size_bytes=len(data), sha256=hashlib.sha256(data).hexdigest(), analysis=analyze(data))
    await store.update(pid, lambda p: p.images.append(info))
    return info


@app.patch("/api/projects/{pid}/images/{iid}")
async def patch_image(pid: str, iid: str, body: ImagePatch):
    await _project(pid)
    def fn(p: Project):
        for i in p.images:
            if i.id == iid: i.view = body.view
    return await store.update(pid, fn)


@app.delete("/api/projects/{pid}/images/{iid}")
async def delete_image(pid: str, iid: str):
    proj = await _project(pid)
    img = next((i for i in proj.images if i.id == iid), None)
    if not img:
        raise HTTPException(404, "Image not found.")
    (store.files_dir(pid) / "images" / img.stored).unlink(missing_ok=True)
    return await store.update(pid, lambda p: setattr(p, "images", [i for i in p.images if i.id != iid]))


def _request_hash(proj: Project, s: GenSettings) -> str:
    parts = sorted(f"{i.sha256}:{i.view}" for i in proj.images)
    return hashlib.sha256((",".join(parts) + s.model_dump_json()).encode()).hexdigest()


@app.post("/api/projects/{pid}/generate")
async def generate(pid: str, body: GenSettings, request: Request, force: bool = Query(False)):
    generate_limit.check(_ip(request))
    provider = get_provider()
    if not provider:
        raise HTTPException(503, "No generation provider configured. Set HF_TOKEN or MESHY_API_KEY on the backend.")
    proj = await _project(pid)
    if not proj.images:
        raise HTTPException(400, "Add at least one image first.")
    if any(t.status in ACTIVE for t in proj.tasks):
        raise HTTPException(409, "A generation is already running for this project.")
    h = _request_hash(proj, body)
    prior = next((t for t in proj.tasks if t.request_hash == h and t.status == "succeeded"), None)
    if prior and not force:
        raise HTTPException(409, "These images and settings were already generated. Open the existing result, or confirm to generate again and spend credits.")
    inputs = []
    for i in proj.images:
        mime = "image/png" if i.stored.endswith(".png") else "image/webp" if i.stored.endswith(".webp") else "image/jpeg"
        inputs.append(ImageInput(store.files_dir(pid) / "images" / i.stored, i.view, mime))
    try:
        created = await provider.create_task(inputs, body)
    except ProviderError as e:
        raise HTTPException(e.status if e.status in (401, 402, 403, 429) else 502, e.message)
    task = Task(id=created.id, provider=provider.name, created_at=time.time(), settings=body,
                request_hash=h, consumed_credits=created.consumed_credits, simulated=provider.simulated)
    body.provider = provider.name if provider.name in ("meshy", "hf_space") else body.provider
    def fn(p: Project):
        p.settings = body
        p.tasks.append(task)
    proj = await store.update(pid, fn)
    runner.spawn(pid, task.id, provider)
    return proj


@app.get("/api/files/{pid}/{path:path}")
async def get_file(pid: str, path: str):
    try:
        base = store.files_dir(pid).resolve()
    except KeyError:
        raise HTTPException(404)
    target = (base / path).resolve()
    if base not in target.parents or not target.is_file():
        raise HTTPException(404)
    return FileResponse(target)
