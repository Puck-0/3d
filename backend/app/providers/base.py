from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional
from ..schemas import GenSettings


class ProviderError(Exception):
    def __init__(self, message: str, status: Optional[int] = None, retryable: bool = False):
        super().__init__(message)
        self.message, self.status, self.retryable = message, status, retryable


@dataclass
class ImageInput:
    path: Path
    view: str
    mime: str


@dataclass
class CreatedTask:
    id: str
    consumed_credits: Optional[int] = None


@dataclass
class TaskState:
    status: str                 # pending | running | succeeded | failed | canceled
    progress: int = 0
    error: Optional[str] = None
    consumed_credits: Optional[int] = None
    model_urls: dict = field(default_factory=dict)
    texture_urls: list = field(default_factory=list)
    thumbnail_url: Optional[str] = None
    simulated: bool = False


class GenerationProvider(ABC):
    name: str = "base"
    simulated: bool = False

    @abstractmethod
    async def create_task(self, images: list[ImageInput], settings: GenSettings) -> CreatedTask: ...

    @abstractmethod
    async def get_task(self, task_id: str) -> TaskState: ...
