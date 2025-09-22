import io
import time
import math

import numpy as np
import matplotlib
import matplotlib.pyplot as plt

# Custom python scripts that are accessible to every module
from tide.messagebus import Valkey  # Communication with Valkey Pub/Sub Module

# Models are all pydantic models
from tide.models.core import BaseMessage
from tide.models.scari import SCARIPsplMessage
from tide.setup import getLogger

logger = getLogger(__name__)  # Get the logger for this module

matplotlib.rcParams["toolbar"] = "None"
to_rgba_func = matplotlib.cm.ScalarMappable(cmap=matplotlib.colormaps["turbo"]).to_rgba # type: ignore


# Main class for running the code
class SCARIApp:
    def __init__(self, valkey: Valkey) -> None:
        self.valkey = valkey
        self.im = None
        self.data = []
        self.fig, self.ax = plt.subplots()
        self.num_elements = 20

    def frequency_given_bin_index(self, index, iband_start):
        return math.pow(10.0, (index + iband_start) / 10.0)

    def bin_index_given_frequency(self, frequency, iband_start):
        return 10.0 * math.log10(frequency) - iband_start

    def receive_valkey_data(self, topic: bytes, data: BaseMessage):
        if isinstance(data, SCARIPsplMessage):  # Check if the data is the correct type

            logger.debug("Received Data. Updating Spectrogram.")
            intensity = np.power(10.0, np.array(data.spl_dB) * 0.1)

            if not self.im:  # Run first time only
                logger.debug("First data received")

                for _ in range(0, self.num_elements):
                    self.data.append([0.0 for _ in range(intensity.shape[0])])

                bin_centres = [
                    self.frequency_given_bin_index(x, data.iband_start)
                    for x in range(intensity.shape[0])
                ]

                self.im = self.ax.imshow(
                    self.data,
                    interpolation="nearest",
                    origin="upper",
                    animated=True,
                    cmap="viridis",
                    extent=[
                        -0.5,
                        intensity.shape[0] - 0.5,
                        0,
                        data.dt * (3 * intensity.shape[0]) // 4,
                    ],  # pyright: ignore[reportArgumentType]
                )
                self.fig.colorbar(self.im)

                self.ax.set(title="scari live exfiltrated gram")
                self.ax.set(ylabel="Time (s) in past")
                self.ax.set(xlabel="Frequency (Hz)")

                tick_positions_hz = [
                    30,
                    40,
                    50,
                    60,
                    80,
                    100,
                    200,
                    300,
                    400,
                    500,
                    600,
                    800,
                    1000,
                    1500,
                    2000,
                    3000,
                    4000,
                    5000,
                    6000,
                    8000,
                    10000,
                    15000,
                    20000,
                    30000,
                ]
                while tick_positions_hz[0] < bin_centres[0]:
                    tick_positions_hz = tick_positions_hz[1:]
                while tick_positions_hz[-1] > bin_centres[-1]:
                    tick_positions_hz = tick_positions_hz[0:-1]

                tick_positions_bins = [
                    self.bin_index_given_frequency(x, data.iband_start)
                    for x in tick_positions_hz
                ]
                self.ax.set_xticks(tick_positions_bins)
                self.ax.set_xticklabels(tick_positions_hz, rotation=45)

                self.ax.set_yticks(list(range(0, self.num_elements, 2)))
                self.ax.set_yticklabels(
                    [str(i) for i in range(0, -1 * self.num_elements, -2)]
                )
                self.fig.tight_layout()

            self.data.append(intensity)
            self.data = self.data[-1 * self.num_elements :]

            self.im.set_data(self.data)
            self.im.set_clim(np.min(self.data), np.max(self.data))
            self.fig.savefig("/config/scari_spec.png")

            ## Use the below to convert to bytes to send as a stream
            # buffer = io.BytesIO()
            # fig.savefig(buffer, format='png')
            # print(buffer.getvalue())

    def run(self):
        logger.debug("Starting SCARI Application...")

        self.valkey.subscribe("data", self.receive_valkey_data)

        while True:
            self.valkey.execute()

            time.sleep(0.01)


if __name__ == "__main__":
    vk = Valkey("valkey")
    app = SCARIApp(vk)

    app.run()
