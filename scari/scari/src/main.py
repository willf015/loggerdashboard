from queue import Queue
import time

# Custom python scripts that are accessible to every module
from tide.messagebus import Valkey  # Communication with Valkey Pub/Sub Module

# Models are all pydantic models
from tide.utils.serialconfiguration import (
    SerialConfiguration,
    SERIAL_CONFIGURATION_FILE,
)

from scari import SCARI

# Sets up the logger correctly. Do NOT modify.
# Use logger in line below this point over print
from tide.setup import getLogger

logger = getLogger(__name__)  # Get the logger for this module


# Main class for running the code
class SCARIApp:
    def __init__(self, valkey: Valkey, scari: SCARI) -> None:
        self.valkey = valkey
        self.scari = scari
        self.q = Queue()

    def run(self):
        print("Starting SCARI Application...")
        self.scari.start(self.q)

        while True:
            self.valkey.execute()

            while self.q.qsize() >= 0:
                self.valkey.publish("data", self.q.get())

            time.sleep(0.01)


if __name__ == "__main__":
    vk = Valkey("valkey")
    scari_sensor = SCARI(
        SerialConfiguration(
            SERIAL_CONFIGURATION_FILE("config/router_serial_history.ini")
        )
    )
    app = SCARIApp(vk, scari_sensor)

    app.run()
