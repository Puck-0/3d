from typing import Optional
from ..config import settings
from .base import GenerationProvider

_cache: dict[str, GenerationProvider] = {}


def get_provider() -> Optional[GenerationProvider]:
    """Meshy when a key is set; the labeled simulation only if SIMULATION_MODE=true."""
    if settings.meshy_api_key and not settings.simulation_mode:
        if "meshy" not in _cache:
            from .meshy import MeshyProvider
            _cache["meshy"] = MeshyProvider()
        return _cache["meshy"]
    if settings.simulation_mode:
        if "sim" not in _cache:
            from .simulation import SimulationProvider
            _cache["sim"] = SimulationProvider()
        return _cache["sim"]
    return None
