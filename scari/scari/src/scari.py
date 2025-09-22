import base64
import threading
from queue import Queue

import serial

from tide.utils.serialconfiguration import SerialConfiguration
from tide.models.scari import SCARIPgramMessage, SCARIPsplMessage
from tide.setup import getLogger

logger = getLogger(__name__)


class SCARI:
    def __init__(self, config: SerialConfiguration) -> None:
        self.serialConfigurtion = config
        self.read_thread = threading.Thread(target=self.read_loop, daemon=True)
        self.q: Queue | None = None

    def unpack_nibble(self, b: bytes, inibble_abs):
        ibyte = inibble_abs // 2
        inibble = inibble_abs % 2
        return (int)(b[ibyte] >> (4 * inibble)) & 0xF

    def unpack_three_nibbles(self, b: bytes, inibble_abs):
        return (
            self.unpack_nibble(b, inibble_abs + 0) << 0
            | self.unpack_nibble(b, inibble_abs + 1) << 4
            | self.unpack_nibble(b, inibble_abs + 2) << 8
        )

    def validate_nmea(self, payload, suffix) -> bool:
        checksum = 0
        for byte in payload:
            checksum ^= ord(byte)

        if int(suffix, 16) != checksum:
            logger.debug("Unable to parse NMEA")
            return False
        return True

    # PEAK SOUND PRESSURE LEVEL
    def parse_scari_pspl_data_segment(self, base64_string: str):
        try:
            raw_bytes = base64.b64decode(base64_string)
        except:
            return None

        chigh = 0
        cstep = 0.046875  # dB
        clow = chigh - 4096.0 * cstep  # dB

        # number of decidecade bands
        num_decidecade_bands = (len(raw_bytes) * 2) // 3

        # extract number between 0 and 4095 inclusive from packed bytes, scale and shift
        spls_dB = [
            self.unpack_three_nibbles(raw_bytes, 3 * id) * cstep + clow
            for id in range(num_decidecade_bands)
        ]
        return spls_dB

    def parse_pspl_data(self, line: str) -> SCARIPsplMessage | None:
        if not line.startswith("$PSPL,"):
            return None

        try:
            payload, suffix = line[1:].split("*")

            if not self.validate_nmea(payload, suffix):
                return None
            _, dt_text, iband_start_text, base64_string = payload.split(",")
        except:
            return None

        spls_dB = self.parse_scari_pspl_data_segment(base64_string)

        if spls_dB is None:
            return None

        return SCARIPsplMessage(
            spl_dB=spls_dB, iband_start=int(iband_start_text), dt=float(dt_text)
        )

    def parse_pgram_data(self, line: str) -> SCARIPgramMessage | None:
        if not "$PGRAM," in line:
            return None

        try:
            payload, suffix = line[1:].split("*")

            if not self.validate_nmea(payload, suffix):
                return None

            _, dt_text, df_text, bins_per_octave_text, encoded_pixels = payload.split(
                ","
            )
            pixels = base64.b64decode(encoded_pixels)
        except:
            return None

        chigh = 0
        cstep = 0.75
        clow = chigh - 256.0 * cstep

        return SCARIPgramMessage(
            spl_dB=[q * cstep + clow for q in pixels],
            df=float(df_text),
            dt=float(dt_text),
            bins_per_octave=float(bins_per_octave_text),
        )

    def parse_input(self, b: bytes) -> SCARIPgramMessage | SCARIPsplMessage | None:
        line = b.decode("ascii").rstrip()
        if "$PGRAM" in line:
            return self.parse_pgram_data(line)
        if "$PSPL" in line:
            return self.parse_pspl_data(line)

    def detection_algorithm(self, port: str) -> bool:
        ser = serial.Serial(port, 115200, timeout=1)
        b = ser.readline()
        if b:
            if self.parse_input(b):
                ser.close()
                logger.debug(f"Found SCARI on {port}")
                return True
        return False

    def read_loop(self):
        if port := self.serialConfigurtion.find_serial_device(
            "scari", self.detection_algorithm
        ):
            ser = serial.Serial(port, 115200)
            while True:
                if b := ser.readline():
                    if msg := self.parse_input(b):
                        if self.q is not None:
                            self.q.put(msg)
                        else:
                            logger.debug(msg.model_dump_json())
                    else:
                        logger.debug("Not correct line format. Ignoring")
        else:
            logger.error("Did not find SCARI")
            return

    def start(self, q: Queue):
        self.read_thread.start()
        self.q = q
