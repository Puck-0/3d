import asyncio, json, re, shutil, time, uuid
from pathlib import Path
from typing import Callable
from .config import settings
from .schemas import Project

_ID = re.compile(r"^[a-f0-9\-]{36}$")


class Store:
    """JSON-file persistence. Swap for Supabase in Phase 5 behind the same methods."""

    def __init__(self) -> None:
        self.root = Path(settings.data_dir) / "projects"
        self.root.mkdir(parents=True, exist_ok=True)
        self.lock = asyncio.Lock()

    def dir(self, pid: str) -> Path:
        if not _ID.match(pid):
            raise KeyError(pid)
        return self.root / pid

    def files_dir(self, pid: str) -> Path:
        d = self.dir(pid) / "files"
        d.mkdir(parents=True, exist_ok=True)
        return d

    def _load(self, pid: str) -> Project:
        p = self.dir(pid) / "project.json"
        if not p.exists():
            raise KeyError(pid)
        return Project.model_validate_json(p.read_text("utf-8"))

    def _save(self, proj: Project) -> None:
        d = self.dir(proj.id)
        d.mkdir(parents=True, exist_ok=True)
        tmp = d / "project.json.tmp"
        tmp.write_text(proj.model_dump_json(indent=2), "utf-8")
        tmp.replace(d / "project.json")

    async def create(self, name: str) -> Project:
        proj = Project(id=str(uuid.uuid4()), name=name, created_at=time.time())
        async with self.lock:
            self._save(proj)
        return proj

    async def get(self, pid: str) -> Project:
        async with self.lock:
            return self._load(pid)

    async def list(self) -> list[Project]:
        out: list[Project] = []
        async with self.lock:
            for d in self.root.iterdir():
                try:
                    out.append(self._load(d.name))
                except Exception:
                    continue
        return sorted(out, key=lambda p: p.created_at, reverse=True)

    async def update(self, pid: str, fn: Callable[[Project], None]) -> Project:
        async with self.lock:
            proj = self._load(pid)
            fn(proj)
            self._save(proj)
            return proj

    async def delete(self, pid: str) -> None:
        async with self.lock:
            d = self.dir(pid)
            if not d.exists():
                raise KeyError(pid)
            shutil.rmtree(d)


store = Store()
