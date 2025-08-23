from fastapi import APIRouter
from tide.config_models.logging import LoggingConfig


router = APIRouter(prefix="/logging", tags=["logging"])


@router.get("/settings", response_model=LoggingConfig)
async def get_settings() -> LoggingConfig:
    """
    Retrieve the current logging configuration settings.
    """

    # Load the configuration from file
    with open("/config/logging.json", "r") as config_file:
        config_data = config_file.read()
    config = LoggingConfig.model_validate_json(config_data)
    return config


@router.post("/settings", response_model=LoggingConfig)
async def update_settings(settings: LoggingConfig) -> LoggingConfig:
    """
    Update the logging configuration settings.
    """

    # Save the configuration to file
    with open("/config/logging.json", "w") as config_file:
        config_file.write(settings.model_dump_json(indent=4))

    # Optionally, you can also reload the application or notify other components
    # about the configuration change here.

    return LoggingConfig.model_validate_json(settings.model_dump_json())
