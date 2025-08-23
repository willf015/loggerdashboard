from fastapi import APIRouter
from tide.config_models import Configuration, DeviceRole


router = APIRouter(prefix="/tide", tags=["tide"])


@router.get("/settings", response_model=Configuration)
async def get_settings() -> Configuration:
    """
    Retrieve the current configuration settings.
    """

    # Load the configuration from file

    config = Configuration.load_configuration("/config/tide.json")
    return config


@router.post("/settings", response_model=Configuration)
async def update_settings(settings: Configuration) -> Configuration:
    """
    Update the configuration settings.
    """

    # Save the configuration to file

    with open("/config/tide.json", "w") as config_file:
        config_file.write(settings.model_dump_json(indent=4))

    # Optionally, you can also reload the application or notify other components
    # about the configuration change here.

    return Configuration.load_configuration("/config/tide.json")
