import io, os, sys, tempfile
from pathlib import Path

# Settings are read at import time, so set the environment before importing the app.
os.environ.update(SIMULATION_MODE="true", MESHY_API_KEY="", DATA_DIR=tempfile.mkdtemp(prefix="studio-test-"), POLL_INTERVAL_S="0.2")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from PIL import Image


def png_bytes(color=(200, 60, 60), size=(640, 640)) -> bytes:
    b = io.BytesIO()
    Image.new("RGB", size, color).save(b, "PNG")
    return b.getvalue()
