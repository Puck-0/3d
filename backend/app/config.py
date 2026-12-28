from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    # auto = Meshy if a key is set, else the free Hugging Face Space. Or force: meshy | hf_space
    provider: str = "auto"
    meshy_api_key: str = ""
    meshy_base_url: str = "https://api.meshy.ai"
    # Free provider: a public Hugging Face Space called through gradio_client.
    hf_space: str = "tencent/Hunyuan3D-2.1"
    hf_token: str = ""           # your own HF token: ZeroGPU quota is charged to it. Backend only.
    hf_api_name: str = "/generation_all"   # textured GLB endpoint (from the Space's "Use via API" page)
    # Labeled development mode. Never produces a model; see providers/simulation.py
    simulation_mode: bool = False

    data_dir: str = "./data"
    allowed_origins: str = "http://localhost:5173,http://localhost,https://localhost,capacitor://localhost"
    max_upload_mb: int = 20          # Meshy accepts up to 20 MB per image
    max_images: int = 4              # Meshy multi-image accepts 1-4 images
    poll_interval_s: float = 5.0
    generation_timeout_s: int = 1800
    log_level: str = "INFO"


settings = Settings()
