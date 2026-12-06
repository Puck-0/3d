from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    meshy_api_key: str = ""
    meshy_base_url: str = "https://api.meshy.ai"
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
