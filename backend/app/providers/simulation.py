"""Development simulation. It exercises task tracking and the UI ONLY.
It never produces a 3D model, and tasks end with the distinct status
"simulated" so a simulated run can't be mistaken for an AI result."""
import time, uuid
from .base import CreatedTask, GenerationProvider, TaskState

DURATION = 8.0


class SimulationProvider(GenerationProvider):
    name = "simulation"
    simulated = True

    def __init__(self) -> None:
        self.started: dict[str, float] = {}

    async def create_task(self, images, settings):
        tid = f"sim-{uuid.uuid4()}"
        self.started[tid] = time.time()
        return CreatedTask(id=tid)

    async def get_task(self, task_id):
        t = time.time() - self.started.setdefault(task_id, time.time())
        if t < DURATION:
            return TaskState(status="running", progress=int(t / DURATION * 100), simulated=True)
        return TaskState(status="succeeded", progress=100, simulated=True)
