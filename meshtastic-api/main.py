from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import meshtastic
import meshtastic.serial_interface
from pubsub import pub
import os
import time
from typing import Dict, List, Optional
import threading
import requests
import asyncio

app = FastAPI(title="Meshtastic Network API")

# CORS middleware for web app access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Global variables
interface = None
nodes_data = {}
connection_status = "disconnected"
last_error = None
nodes_last_heard = {}  # Track lastHeard timestamps locally
device_name = None  # Will be populated with the device's longName

def get_device_name():
    """Get the device's longName from the meshtastic interface"""
    global interface, device_name

    if not interface:
        return None

    try:
        # Try multiple approaches to get device name

        # Approach 1: Check myInfo
        if hasattr(interface, 'myInfo') and interface.myInfo:
            my_info = interface.myInfo
            if isinstance(my_info, dict):
                user_info = my_info.get('user', {})
                if isinstance(user_info, dict):
                    long_name = user_info.get('longName')
                    if long_name:
                        return long_name

        # Approach 2: Check nodes - the local device should be node 0 or in nodes
        if hasattr(interface, 'nodes') and interface.nodes:
            for node_id, node_data in interface.nodes.items():
                if isinstance(node_data, dict):
                    # Local node might have num=0 or be marked differently
                    user_info = node_data.get('user', {})
                    if isinstance(user_info, dict):
                        long_name = user_info.get('longName')
                        # Skip if it's empty or generic
                        if long_name and long_name.strip() and long_name != 'Unknown':
                            return long_name

        # Approach 3: Try getMyNodeInfo() if available
        if hasattr(interface, 'getMyNodeInfo'):
            try:
                my_node_info = interface.getMyNodeInfo()
                if my_node_info and isinstance(my_node_info, dict):
                    user_info = my_node_info.get('user', {})
                    if isinstance(user_info, dict):
                        long_name = user_info.get('longName')
                        if long_name:
                            return long_name
            except:
                pass

    except Exception as e:
        print(f"Error getting device name: {e}")

    return None

def find_meshtastic_device():
    """Auto-detect available Meshtastic device"""
    import glob

    # Check common USB serial device paths
    possible_paths = [
        '/dev/ttyACM0',
        '/dev/ttyACM1',
        '/dev/ttyACM2',
        '/dev/ttyUSB0',
        '/dev/ttyUSB1',
        '/dev/ttyUSB2',
    ]

    # Also check for any ACM or USB devices
    possible_paths.extend(glob.glob('/dev/ttyACM*'))
    possible_paths.extend(glob.glob('/dev/ttyUSB*'))

    # Remove duplicates and filter to existing devices
    possible_paths = list(set(possible_paths))
    available_paths = [p for p in possible_paths if os.path.exists(p)]

    if available_paths:
        print(f"Found available serial devices: {available_paths}")
        # Return the first available device (or first in preference order)
        for preferred in ['/dev/ttyACM0', '/dev/ttyACM1', '/dev/ttyUSB0', '/dev/ttyUSB1']:
            if preferred in available_paths:
                print(f"Using preferred device: {preferred}")
                return preferred
        # If no preferred device, use the first available
        print(f"Using first available device: {available_paths[0]}")
        return available_paths[0]

    print("No serial devices found")
    return None

def init_meshtastic():
    """Initialize Meshtastic connection"""
    global interface, connection_status, device_name, last_error

    # Try to connect to device - auto-detect if needed
    device_port = os.getenv('MESHTASTIC_DEVICE')

    # If no device specified, try auto-detection
    if not device_port:
        print("No MESHTASTIC_DEVICE specified, attempting auto-detection...")
        device_port = find_meshtastic_device()

        if not device_port:
            connection_status = "error"
            last_error = "No Meshtastic device found"
            print(f"Error: {last_error}")
            return

    # If device specified but doesn't exist, try alternatives
    if not os.path.exists(device_port):
        print(f"Device {device_port} not found, attempting to find alternatives...")
        alternative_port = find_meshtastic_device()
        if alternative_port and alternative_port != device_port:
            print(f"Using alternative device: {alternative_port}")
            device_port = alternative_port
        else:
            connection_status = "error"
            last_error = f"Device {device_port} not found and no alternatives available"
            print(f"Error: {last_error}")
            return

    try:
        print(f"Connecting to Meshtastic device at {device_port}...")
        interface = meshtastic.serial_interface.SerialInterface(device_port)
        connection_status = "connected"
        print("Successfully connected to Meshtastic device!")

        # Try to get the device name
        device_name = get_device_name()
        if device_name:
            print(f"Device name detected: {device_name}")
        else:
            print("⚠️ Could not detect device name")

        # Subscribe to events
        pub.subscribe(on_connection, "meshtastic.connection.established")
        pub.subscribe(on_connection_lost, "meshtastic.connection.lost")
        pub.subscribe(on_node_updated, "meshtastic.node.updated")
        pub.subscribe(on_receive, "meshtastic.receive")

    except Exception as e:
        connection_status = "error"
        last_error = str(e)
        print(f"Error connecting to Meshtastic: {e}")

def on_connection(interface, topic=pub.AUTO_TOPIC):
    """Called when connected to radio"""
    global connection_status, device_name
    connection_status = "connected"

    # Try to get device name when connection is established
    device_name = get_device_name()
    if device_name:
        print(f"Meshtastic connection established! Device: {device_name}")
    else:
        print("Meshtastic connection established!")

def on_connection_lost(interface, topic=pub.AUTO_TOPIC):
    """Called when connection is lost"""
    global connection_status
    connection_status = "disconnected"
    print("Meshtastic connection lost!")

def on_node_updated(node):
    """Called when a node is updated"""
    global nodes_data, interface
    node_id = node.get('user', {}).get('id', 'unknown')
    nodes_data[node_id] = node
    print(f"Node updated: {node_id}")

def on_receive(packet):
    """Called when a message is received from any node"""
    global interface, nodes_last_heard
    try:
        # Extract the sender ID and update lastHeard
        from_id = packet.get('from')
        current_time = int(time.time())

        if from_id:
            # Store the timestamp locally (more reliable than trying to update meshtastic's state)
            nodes_last_heard[from_id] = current_time

            # Also try to update in the interface if it exists
            if interface and interface.nodes:
                for node_id, node_data in interface.nodes.items():
                    try:
                        node_num = node_data.get('num')
                        if node_num == from_id:
                            node_data['lastHeard'] = current_time
                            long_name = node_data.get('user', {}).get('longName', 'Unknown')
                            print(f"📨 Message from {long_name} ({node_id}) - Updated lastHeard to {current_time}")
                            break
                    except Exception as e:
                        continue

        # Push message to aggregator if available
        try:
            push_message_to_aggregator(packet)
        except Exception as e:
            print(f"⚠️ Warning: Could not push message to aggregator: {e}")
    except Exception as e:
        print(f"Error in on_receive: {e}")

def get_source_id():
    """Get the source ID - use device name if available, otherwise env var"""
    global device_name
    if device_name:
        return device_name
    return os.getenv('MESHTASTIC_SOURCE_ID', 'local-api')

def push_message_to_aggregator(packet):
    """Push received message to aggregator service"""
    aggregator_url = os.getenv('MESHTASTIC_AGGREGATOR_URL', 'http://10.10.0.31:8002')
    source_id = get_source_id()
    try:
        response = requests.post(
            f"{aggregator_url}/api/push/messages",
            json={
                'sourceId': source_id,
                'sourceUrl': os.getenv('MESHTASTIC_API_URL', 'http://localhost:8000'),
                'messages': [packet]
            },
            timeout=2
        )
        if response.status_code == 200:
            print(f"✅ Pushed message to aggregator (source: {source_id})")
        else:
            print(f"⚠️ Aggregator returned {response.status_code}")
    except Exception as e:
        print(f"⚠️ Could not push message to aggregator: {e}")

def push_nodes_to_aggregator():
    """Push all nodes to aggregator service"""
    global interface, nodes_last_heard, device_name
    aggregator_url = os.getenv('MESHTASTIC_AGGREGATOR_URL', 'http://10.10.0.31:8002')
    source_id = get_source_id()
    api_url = os.getenv('MESHTASTIC_API_URL', 'http://localhost:8000')

    try:
        if not interface or not interface.nodes:
            print(f"  ⚠️ No interface or nodes available to push")
            return

        # Debug: Show source ID assignment
        if not device_name:
            print(f"  ℹ️ Using fallback sourceId: {source_id}")

        nodes_list = []

        for node_id, node_data in interface.nodes.items():
            try:
                user = node_data.get('user', {}) if isinstance(node_data.get('user'), dict) else {}
                position = node_data.get('position', {}) if isinstance(node_data.get('position'), dict) else {}
                device_metrics = node_data.get('deviceMetrics', {}) if isinstance(node_data.get('deviceMetrics'), dict) else {}

                node_num = node_data.get('num')
                last_heard = nodes_last_heard.get(node_num) or node_data.get('lastHeard')

                node_obj = {
                    'id': user.get('id'),
                    'num': node_data.get('num'),
                    'longName': user.get('longName'),
                    'shortName': user.get('shortName'),
                    'hwModel': user.get('hwModel'),
                    'lastHeard': last_heard,
                    'snr': node_data.get('snr'),
                    'rssi': node_data.get('rssi'),
                    'channel': node_data.get('channel', 0),
                    'position': None,
                    'deviceMetrics': None
                }

                if position and isinstance(position, dict):
                    lat = position.get('latitude')
                    lng = position.get('longitude')
                    if lat is not None and lng is not None:
                        node_obj['position'] = {
                            'latitude': lat,
                            'longitude': lng,
                            'altitude': position.get('altitude')
                        }

                if device_metrics and isinstance(device_metrics, dict):
                    node_obj['deviceMetrics'] = {
                        'batteryLevel': device_metrics.get('batteryLevel'),
                        'voltage': device_metrics.get('voltage'),
                        'channelUtilization': device_metrics.get('channelUtilization'),
                        'airUtilTx': device_metrics.get('airUtilTx')
                    }

                nodes_list.append(node_obj)
            except Exception as e:
                print(f"  ⚠️ Error processing node {node_id} for push: {e}")
                continue

        if nodes_list:
            try:
                response = requests.post(
                    f"{aggregator_url}/api/push/nodes",
                    json={
                        'sourceId': source_id,
                        'sourceUrl': api_url,
                        'nodes': nodes_list
                    },
                    timeout=3
                )
                if response.status_code == 200:
                    result = response.json()
                    print(f"  ✅ Pushed {len(nodes_list)} nodes to {aggregator_url}/api/push/nodes")
                    print(f"     Source: {source_id}")
                else:
                    print(f"  ❌ Failed to push nodes: HTTP {response.status_code}")
                    print(f"     Response: {response.text[:200]}")
            except requests.exceptions.Timeout:
                print(f"  ❌ Push timeout: aggregator at {aggregator_url} not responding")
            except requests.exceptions.ConnectionError:
                print(f"  ❌ Connection error: cannot reach aggregator at {aggregator_url}")
            except Exception as e:
                print(f"  ❌ Error during push: {e}")
        else:
            print(f"  ℹ️ No nodes to push")
    except Exception as e:
        print(f"⚠️ Critical error in push_nodes_to_aggregator: {e}")

def push_stats_to_aggregator():
    """Push network stats to aggregator service"""
    global interface
    aggregator_url = os.getenv('MESHTASTIC_AGGREGATOR_URL', 'http://10.10.0.31:8002')
    source_id = get_source_id()
    api_url = os.getenv('MESHTASTIC_API_URL', 'http://localhost:8000')

    try:
        if not interface or not interface.nodes:
            print(f"  ⚠️ No interface or nodes available to push stats")
            return

        # Collect stats
        total_nodes = len(interface.nodes)
        nodes_with_position = 0
        nodes_with_metrics = 0
        snr_values = []
        rssi_values = []

        for node in interface.nodes.values():
            try:
                if node.get('position'):
                    nodes_with_position += 1
                if node.get('deviceMetrics'):
                    nodes_with_metrics += 1
                snr = node.get('snr')
                rssi = node.get('rssi')
                if snr is not None:
                    try:
                        snr_values.append(float(snr))
                    except:
                        pass
                if rssi is not None:
                    try:
                        rssi_values.append(float(rssi))
                    except:
                        pass
            except:
                pass

        stats = {
            'totalNodes': total_nodes,
            'nodesWithPosition': nodes_with_position,
            'nodesWithMetrics': nodes_with_metrics,
            'averageSnr': round(sum(snr_values) / len(snr_values), 2) if snr_values else 0,
            'averageRssi': round(sum(rssi_values) / len(rssi_values), 2) if rssi_values else 0,
            'timestamp': int(time.time())
        }

        try:
            response = requests.post(
                f"{aggregator_url}/api/push/stats",
                json={
                    'sourceId': source_id,
                    'sourceUrl': api_url,
                    'stats': stats
                },
                timeout=3
            )
            if response.status_code == 200:
                print(f"  ✅ Pushed network stats to {aggregator_url}/api/push/stats")
                print(f"     Nodes: {total_nodes}, with position: {nodes_with_position}, avg SNR: {stats['averageSnr']}")
            else:
                print(f"  ❌ Failed to push stats: HTTP {response.status_code}")
        except requests.exceptions.Timeout:
            print(f"  ❌ Push timeout: aggregator at {aggregator_url} not responding")
        except requests.exceptions.ConnectionError:
            print(f"  ❌ Connection error: cannot reach aggregator at {aggregator_url}")
        except Exception as e:
            print(f"  ❌ Error during stats push: {e}")
    except Exception as e:
        print(f"⚠️ Critical error in push_stats_to_aggregator: {e}")

def periodic_push_service():
    """Periodically push data to aggregator"""
    global device_name

    push_interval = int(os.getenv('MESHTASTIC_PUSH_INTERVAL', '30'))
    aggregator_url = os.getenv('MESHTASTIC_AGGREGATOR_URL', 'http://10.10.0.31:8002')

    # Wait a bit for device to connect and get its name
    time.sleep(2)
    source_id = get_source_id()

    print(f"\n{'=' * 60}")
    print(f"🔄 Periodic push service started")
    print(f"   Interval: {push_interval}s")
    print(f"   Aggregator: {aggregator_url}")
    print(f"   Source ID: {source_id}")
    if device_name:
        print(f"   Device: {device_name}")
    print(f"{'=' * 60}\n")

    while True:
        try:
            time.sleep(push_interval)
            if connection_status == "connected":
                print(f"\n⏱️ Push cycle triggered at {time.strftime('%Y-%m-%d %H:%M:%S')}")
                push_nodes_to_aggregator()
                push_stats_to_aggregator()
            else:
                print(f"⚠️ Skipping push - device not connected ({connection_status})")
        except Exception as e:
            print(f"⚠️ Error in periodic push service: {e}")

@app.on_event("startup")
async def startup_event():
    """Initialize on startup"""
    print(f"\n{'=' * 60}")
    print(f"🚀 Meshtastic API Service Starting")
    print(f"   Push Configuration:")
    print(f"   - Aggregator URL: {os.getenv('MESHTASTIC_AGGREGATOR_URL', 'http://10.10.0.31:8002')}")
    print(f"   - Source ID: {os.getenv('MESHTASTIC_SOURCE_ID', 'local-api')} (or device longName)")
    print(f"   - API URL: {os.getenv('MESHTASTIC_API_URL', 'http://localhost:8000')}")
    print(f"   - Push Interval: {os.getenv('MESHTASTIC_PUSH_INTERVAL', '30')}s")
    print(f"   Note: Device longName will be auto-detected and used as source ID")
    print(f"{'=' * 60}\n")

    threading.Thread(target=init_meshtastic, daemon=True).start()
    threading.Thread(target=periodic_push_service, daemon=True).start()

@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "service": "Meshtastic Network API",
        "status": connection_status,
        "version": "1.0.0",
        "device_name": device_name,
        "source_id": get_source_id(),
        "fallback_source_id": os.getenv('MESHTASTIC_SOURCE_ID', 'local-api'),
        "aggregator_url": os.getenv('MESHTASTIC_AGGREGATOR_URL', 'http://10.10.0.31:8002')
    }

@app.get("/api/status")
async def get_status():
    """Get connection status and basic info"""
    try:
        if not interface:
            return {
                "status": connection_status,
                "error": last_error,
                "connected": False,
                "nodes_count": 0,
                "device_name": device_name,
                "source_id_used": get_source_id(),
                "fallback_source_id": os.getenv('MESHTASTIC_SOURCE_ID', 'local-api')
            }

        is_connected = False
        nodes_count = 0

        try:
            is_connected = interface.isConnected if hasattr(interface, 'isConnected') else True
        except:
            is_connected = False

        try:
            if interface.nodes:
                nodes_count = len(interface.nodes)
        except:
            nodes_count = 0

        return {
            "status": connection_status,
            "connected": is_connected,
            "nodes_count": nodes_count,
            "device_name": device_name,
            "source_id_used": get_source_id(),
            "fallback_source_id": os.getenv('MESHTASTIC_SOURCE_ID', 'local-api'),
            "error": None if connection_status == "connected" else (last_error or "Disconnected")
        }
    except Exception as e:
        print(f"Error in get_status: {e}")
        return {
            "status": "error",
            "connected": False,
            "nodes_count": 0,
            "error": str(e),
            "device_name": device_name,
            "source_id_used": get_source_id()
        }

@app.get("/api/nodes")
async def get_nodes(channel: int = None):
    """Get all nodes in the mesh, optionally filtered by channel"""
    global nodes_last_heard
    nodes_list = []

    if not interface:
        return {
            "nodes": nodes_list,
            "count": 0,
            "status": "disconnected"
        }

    try:
        if not interface.nodes:
            return {
                "nodes": nodes_list,
                "count": 0,
                "status": "no_nodes"
            }

        for node_id, node_data in interface.nodes.items():
            try:
                # Safely extract user data
                user = node_data.get('user', {}) if isinstance(node_data.get('user'), dict) else {}
                position = node_data.get('position', {}) if isinstance(node_data.get('position'), dict) else {}
                device_metrics = node_data.get('deviceMetrics', {}) if isinstance(node_data.get('deviceMetrics'), dict) else {}

                # Extract channel info - safely
                node_channel = 0
                try:
                    channel_val = node_data.get('channel', 0)
                    if isinstance(channel_val, int):
                        node_channel = channel_val
                except:
                    node_channel = 0

                # Filter by channel if specified
                if channel is not None and node_channel != channel:
                    continue

                # Get lastHeard - prefer locally tracked value if available
                node_num = node_data.get('num')
                last_heard = nodes_last_heard.get(node_num) or node_data.get('lastHeard')

                # Build node object with only serializable data
                node_obj = {
                    'id': user.get('id'),
                    'num': node_data.get('num'),
                    'longName': user.get('longName'),
                    'shortName': user.get('shortName'),
                    'hwModel': user.get('hwModel'),
                    'lastHeard': last_heard,
                    'snr': node_data.get('snr'),
                    'rssi': node_data.get('rssi'),
                    'channel': node_channel,
                    'position': None,
                    'deviceMetrics': None
                }

                # Extract position data - safely
                if position and isinstance(position, dict):
                    lat = position.get('latitude')
                    lng = position.get('longitude')
                    alt = position.get('altitude')
                    if lat is not None and lng is not None:
                        node_obj['position'] = {
                            'latitude': lat,
                            'longitude': lng,
                            'altitude': alt
                        }

                # Extract device metrics data - safely
                if device_metrics and isinstance(device_metrics, dict):
                    node_obj['deviceMetrics'] = {
                        'batteryLevel': device_metrics.get('batteryLevel'),
                        'voltage': device_metrics.get('voltage'),
                        'channelUtilization': device_metrics.get('channelUtilization'),
                        'airUtilTx': device_metrics.get('airUtilTx')
                    }

                nodes_list.append(node_obj)
            except Exception as e:
                print(f"Error processing node {node_id}: {e}")
                continue
    except Exception as e:
        print(f"Error iterating nodes: {e}")

    return {
        "nodes": nodes_list,
        "count": len(nodes_list),
        "status": "connected" if connection_status == "connected" else connection_status
    }

@app.get("/api/nodes/channels")
async def get_available_channels():
    """Get list of available channels from all nodes"""
    if not interface:
        return {
            "channels": [0]
        }

    channels = set()
    try:
        if interface.nodes:
            for node_id, node_data in interface.nodes.items():
                try:
                    if isinstance(node_data, dict):
                        channel = node_data.get('channel', 0)
                        if isinstance(channel, int):
                            channels.add(channel)
                except:
                    continue
    except Exception as e:
        print(f"Error getting channels: {e}")

    # Always include channel 0
    if not channels:
        channels.add(0)

    return {
        "channels": sorted(list(channels))
    }

@app.get("/api/nodes/{node_id}")
async def get_node(node_id: str):
    """Get specific node details"""
    global nodes_last_heard
    if not interface:
        raise HTTPException(status_code=503, detail="Not connected to Meshtastic device")

    try:
        if not interface.nodes or node_id not in interface.nodes:
            raise HTTPException(status_code=404, detail="Node not found")

        node_data = interface.nodes[node_id]

        # Extract only serializable data
        user = node_data.get('user', {}) if isinstance(node_data.get('user'), dict) else {}
        position = node_data.get('position', {}) if isinstance(node_data.get('position'), dict) else {}
        device_metrics = node_data.get('deviceMetrics', {}) if isinstance(node_data.get('deviceMetrics'), dict) else {}

        # Get lastHeard - prefer locally tracked value if available
        node_num = node_data.get('num')
        last_heard = nodes_last_heard.get(node_num) or node_data.get('lastHeard')
    except HTTPException:
        raise
    except Exception as e:
        print(f"Error getting node {node_id}: {e}")
        raise HTTPException(status_code=500, detail=f"Error retrieving node: {str(e)}")

    return {
        'id': user.get('id'),
        'num': node_data.get('num'),
        'longName': user.get('longName'),
        'shortName': user.get('shortName'),
        'hwModel': user.get('hwModel'),
        'lastHeard': last_heard,
        'snr': node_data.get('snr'),
        'rssi': node_data.get('rssi'),
        'position': {
            'latitude': position.get('latitude'),
            'longitude': position.get('longitude'),
            'altitude': position.get('altitude')
        } if position else None,
        'deviceMetrics': {
            'batteryLevel': device_metrics.get('batteryLevel'),
            'voltage': device_metrics.get('voltage'),
            'channelUtilization': device_metrics.get('channelUtilization'),
            'airUtilTx': device_metrics.get('airUtilTx')
        } if device_metrics else None
    }

@app.get("/api/network/stats")
async def get_network_stats():
    """Get network statistics"""
    stats = {
        'total_nodes': 0,
        'nodes_with_position': 0,
        'nodes_with_metrics': 0,
        'average_snr': 0,
        'average_rssi': 0,
        'status': 'disconnected'
    }

    if not interface:
        return stats

    try:
        nodes = interface.nodes
        if not nodes:
            stats['status'] = 'connected'
            return stats

        stats['total_nodes'] = len(nodes)
        stats['status'] = 'connected'

        snr_values = []
        rssi_values = []

        for node in nodes.values():
            try:
                if node.get('position'):
                    stats['nodes_with_position'] += 1
                if node.get('deviceMetrics'):
                    stats['nodes_with_metrics'] += 1
                snr = node.get('snr')
                rssi = node.get('rssi')
                if snr is not None:
                    try:
                        snr_values.append(float(snr))
                    except:
                        continue
                if rssi is not None:
                    try:
                        rssi_values.append(float(rssi))
                    except:
                        continue
            except Exception as e:
                print(f"Error processing node in stats: {e}")
                continue
    except Exception as e:
        print(f"Error calculating stats: {e}")
        stats['status'] = 'error'

    if snr_values:
        stats['average_snr'] = round(sum(snr_values) / len(snr_values), 2)
    if rssi_values:
        stats['average_rssi'] = round(sum(rssi_values) / len(rssi_values), 2)

    return stats

@app.post("/api/message/send")
async def send_message(message: str, destination: str = "^all", channel: int = 0):
    """Send a text message to the mesh"""
    if not interface:
        raise HTTPException(status_code=503, detail="Not connected to Meshtastic device")
    
    try:
        interface.sendText(message, destinationId=destination, channelIndex=channel)
        return {"status": "sent", "message": message, "destination": destination}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
