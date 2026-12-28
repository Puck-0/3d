from typing import Optional
from ..config import settings
from .base import GenerationProvider

_cache: dict[str, GenerationProvider] = {}


def _make(name: str) -> GenerationProvider:
    if name not in _cache:
        if name == "meshy":
            from .meshy import MeshyProvider
            _cache[name] = MeshyProvider()
        else:
            from .hf_space import HfSpaceProvider
            _cache[name] = HfSpaceProvider()
    return _cache[name]


def get_provider() -> Optional[GenerationProvider]:
    """PROVIDER=meshy|hf_space forces one. auto: Meshy when a key is set, else the free HF Space
    when HF_TOKEN is set. The labeled simulation runs only if SIMULATION_MODE=true."""
    if settings.simulation_mode:
        if "sim" not in _cache:
            from .simulation import SimulationProvider
            _cache["sim"] = SimulationProvider()
        return _cache["sim"]
    choice = settings.provider.lower()
    if choice == "meshy" and settings.meshy_api_key:
        return _make("meshy")
    if choice == "hf_space" and settings.hf_token:
        return _make("hf_space")
    if choice == "auto":
        if settings.meshy_api_key:
            return _make("meshy")
        if settings.hf_token:
            return _make("hf_space")
    return None
