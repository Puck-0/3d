import asyncio, logging, time
import httpx
from .config import settings
from .providers.base import GenerationProvider, ProviderError
from .store import store

log = logging.getLogger("studio.runner")
_running: set[asyncio.Task] = set()


def spawn(pid: str, tid: str, provider: GenerationProvider) -> None:
    t = asyncio.create_task(run_task(pid, tid, provider))
    _running.add(t)
    t.add_done_callback(_running.discard)


async def _set(pid, tid, **kw):
    def fn(p):
        for t in p.tasks:
            if t.id == tid:
                for k, v in kw.items():
                    setattr(t, k, v)
    await store.update(pid, fn)


async def _download(url: str, dest) -> None:
    if url.startswith("file://"):   # provider already produced a local file (Hugging Face Space)
        import shutil
        await asyncio.to_thread(shutil.copyfile, url[len("file://"):], dest)
        return
    async with httpx.AsyncClient(timeout=httpx.Timeout(120.0, connect=15.0), follow_redirects=True) as c:
        async with c.stream("GET", url) as r:
            r.raise_for_status()
            with open(dest, "wb") as f:
                async for chunk in r.aiter_bytes(1 << 16):
                    f.write(chunk)


async def run_task(pid: str, tid: str, provider: GenerationProvider) -> None:
    start, errors = time.time(), 0
    while True:
        if time.time() - start > settings.generation_timeout_s:
            await _set(pid, tid, status="failed", finished_at=time.time(),
                       error="Timed out waiting for the provider. The task may still finish on the provider side; check its dashboard before retrying, since a retry spends credits again.")
            return
        try:
            st = await provider.get_task(tid)
            errors = 0
        except ProviderError as e:
            errors += 1
            if not e.retryable or errors >= 5:
                await _set(pid, tid, status="failed", finished_at=time.time(), error=e.message)
                return
            await asyncio.sleep(min(30, settings.poll_interval_s * 2 ** errors))
            continue
        except KeyError:
            return  # project deleted mid-run

        if st.status in ("pending", "running"):
            await _set(pid, tid, status=st.status, progress=st.progress)
        elif st.status in ("failed", "canceled"):
            await _set(pid, tid, status=st.status, progress=st.progress, finished_at=time.time(),
                       error=st.error or "The provider reported the task did not complete.")
            return
        elif st.status == "succeeded":
            if st.simulated:
                await _set(pid, tid, status="simulated", progress=100, finished_at=time.time(), simulated=True)
                return
            await _fetch_assets(pid, tid, st)
            return
        await asyncio.sleep(settings.poll_interval_s)


async def _fetch_assets(pid, tid, st) -> None:
    """Provider URLs expire, so copy everything into project storage right away."""
    out = store.files_dir(pid) / "assets" / tid
    out.mkdir(parents=True, exist_ok=True)
    rel = lambda name: f"assets/{tid}/{name}"
    models, textures, thumb = {}, [], None
    try:
        for fmt, url in st.model_urls.items():
            ext = "mtl" if fmt == "mtl" else fmt
            name = f"model.{ext}" if fmt != "pre_remeshed_glb" else "model_pre_remesh.glb"
            await _download(url, out / name)
            models[fmt] = rel(name)
        for i, tex in enumerate(st.texture_urls):
            entry = {}
            for kind, url in tex.items():
                if url:
                    name = f"texture_{i}_{kind}.png"
                    await _download(url, out / name)
                    entry[kind] = rel(name)
            textures.append(entry)
        if st.thumbnail_url:
            await _download(st.thumbnail_url, out / "thumbnail.png")
            thumb = rel("thumbnail.png")
    except Exception as e:
        log.exception("asset download failed")
        await _set(pid, tid, status="failed", finished_at=time.time(),
                   error=f"The model was generated, but downloading the files failed: {e}. Provider task id: {tid}.")
        return
    await _set(pid, tid, status="succeeded", progress=100, finished_at=time.time(),
               models=models, textures=textures, thumbnail=thumb, consumed_credits=st.consumed_credits)
