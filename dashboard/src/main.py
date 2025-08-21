import logging
from tide.setup import getLogger

import paho.mqtt.client as mqtt
import sys
import time
import base64
import binascii
import re
import gzip
import datetime

from meshtastic.protobuf import mqtt_pb2, mesh_pb2

logger = getLogger(__name__)

def file_log(message, filename="/home/raspberry/meshtastic_mqtt_lab_testing.txt"):
    timestamp = datetime.datetime.now().strftime("%Y-%m-%d %H-%M-%S")
    with open(filename, "a") as f:
        f.write(f"[{timestamp}] {message}\n")

def on_connect(client, userdata, flags, rc):
    print("Connected with result code " + str(rc))
    client.subscribe("tide/mesh/#") #Adjust to correct topic - recommend a specific meshtastic topic.
    print("Subscribed")

def on_message(client, userdata, msg):
    print(f"\nMessage received on topic: {msg.topic}")

    try:
        # Parse the MQTT payload into a ServiceEnvelope
        envelope = mqtt_pb2.ServiceEnvelope()
        envelope.ParseFromString(msg.payload)

        #SesrviceEnvelope parsing from mestastic python library.
        if envelope.HasField("packet"):
            packet = envelope.packet
            logger.debug(f"PACKET: {packet}")
#            print(" ")
            if packet.HasField("decoded"):
                payload_str = packet.decoded.payload
                try:
                    decompress(payload_str)
                except Exception as e:
 #                   print(f"{e}")
#                    if decoded.HasField("portnum") and packet.decoded.portnum == "TEXT_MESSAGE_APP":
                    decoded = f"'''{packet.decoded}'''"
                    match = re.search(r'payload:\s*"([^"]+)"', decoded)
                    if match:
                        payload_value = match.group(1)
                        if "ONLINE" in payload_value or "A69" in payload_value:
                            print(payload_value)
                             ##TODO Format for TAK
                             ##TODO Log A69 messages
                        else:
                            print("General Network Message")
                    #Send to LEADER from here.
      #              try:
      #                  decompress(msg=payload_value)
      #              except:
      #                  print("Not Possible")
            else:
                print("No Decoded Payload")
        else:
            print("No packet field in ServiceEnvelope.")
    except Exception as e:
        print(f"Exception during parse: {e}")

def decompress(msg):
    if isinstance(msg, str):
        print("Already a string")
        return
    else:
        payload_bytes = msg
    decompressed = gzip.decompress(payload_bytes).decode('utf-8')
#    if decompressed:
#        file_log(decompressed)
    logger.debug(f"Decompressed: {decompressed}")
    ##TODO Publish to TAK

def main():
    client = mqtt.Client()
    client.on_connect = on_connect
    client.on_message = on_message

    client.username_pw_set("admin", "admin")
    #4000 Server
    #client.connect("192.168.153.101", 1883, 60)
    
    #cloudmq
    client.connect("18.224.16.102", 1883, 60) 
    
    #1023 server
    #client.connect("192.168.144.100", 1883, 60) 

    try:
        client.loop_forever()
    except KeyboardInterrupt:
        print("Disconnecting...")
        client.disconnect()

if __name__ == "__main__":
    main()
