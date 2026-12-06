from __future__ import annotations
from typing import Literal, Optional
from pydantic import BaseModel, Field

View = Literal["front", "back", "left", "right", "three_quarter", "top", "other"]
TaskStatus = Literal["pending", "running", "succeeded", "failed", "canceled", "simulated"]


class ImageInfo(BaseModel):
    id: str
    filename: str            # original name, display only
    stored: str              # file name on disk
    view: View = "front"
    width: int
    height: int
    size_bytes: int
    sha256: str
    analysis: dict = Field(default_factory=dict)


class GenSettings(BaseModel):
    provider: Literal["meshy", "hf_space"] = "meshy"   # informational; the server decides
    quality_profile: Literal["high", "balanced", "realtime"] = "balanced"
    enable_pbr: bool = True
    texture_resolution: Literal["2k", "4k", "8k"] = "2k"
    geometry_resolution: Literal["standard", "2k"] = "standard"
    target_formats: list[Literal["glb", "obj", "fbx", "usdz"]] = ["glb"]


class Task(BaseModel):
    id: str                       # provider task id
    provider: str
    status: TaskStatus = "pending"
    progress: int = 0
    error: Optional[str] = None
    consumed_credits: Optional[int] = None   # as reported by the provider, never estimated
    simulated: bool = False
    created_at: float
    finished_at: Optional[float] = None
    settings: GenSettings
    request_hash: str
    # relative file paths inside the project's files/ directory
    models: dict[str, str] = Field(default_factory=dict)
    textures: list[dict[str, str]] = Field(default_factory=list)
    thumbnail: Optional[str] = None


class Project(BaseModel):
    id: str
    name: str
    created_at: float
    images: list[ImageInfo] = Field(default_factory=list)
    settings: GenSettings = Field(default_factory=GenSettings)
    tasks: list[Task] = Field(default_factory=list)


class ProjectCreate(BaseModel):
    name: str = Field(default="Untitled project", min_length=1, max_length=80)


class ProjectPatch(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=80)
    settings: Optional[GenSettings] = None


class ImagePatch(BaseModel):
    view: View
