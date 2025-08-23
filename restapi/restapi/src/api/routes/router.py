from fastapi import APIRouter
from tide.config_models import CommsConfiguration, Meshrider, Meshtastic


router = APIRouter(prefix="/router", tags=["router"])


@router.get("/settings", response_model=CommsConfiguration)
async def get_settings() -> CommsConfiguration:
    """
    Retrieve the current communication configuration settings.
    """

    # Load the configuration from file
    config = CommsConfiguration.load_configuration("/config/comms.json")
    return config


@router.post("/settings", response_model=CommsConfiguration)
async def update_settings(settings: CommsConfiguration) -> CommsConfiguration:
    """
    Update the communication configuration settings.
    """

    # Save the configuration to file
    with open("/config/comms.json", "w") as config_file:
        config_file.write(settings.model_dump_json(indent=4))

    # Optionally, you can also reload the application or notify other components
    # about the configuration change here.

    return CommsConfiguration.load_configuration("/config/comms.json")
