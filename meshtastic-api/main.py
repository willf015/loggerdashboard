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

def init_meshtastic():
    """Initialize Meshtastic connection"""
    global interface, connection_status
    
    device_port = os.getenv('MESHTASTIC_DEVICE', '/dev/ttyACM0')
    
    try:
        print(f"Connecting to Meshtastic device at {device_port}...")
        interface = meshtastic.serial_interface.SerialInterface(device_port)
        connection_status = "connected"
        print("Successfully connected to Meshtastic device!")
        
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
    global connection_status
    connection_status = "connected"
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

def push_message_to_aggregator(packet):
    """Push received message to aggregator service"""
    aggregator_url = os.getenv('MESHTASTIC_AGGREGATOR_URL', 'http://10.10.0.31:8002')
    try:
        response = requests.post(
            f"{aggregator_url}/api/push/messages",
            json={
                'sourceId': os.getenv('MESHTASTIC_SOURCE_ID', 'local-api'),
                'sourceUrl': os.getenv('MESHTASTIC_API_URL', 'http://localhost:8000'),
                'messages': [packet]
            },
            timeout=2
        )
        if response.status_code == 200:
            print(f"✅ Pushed message to aggregator")
        else:
            print(f"⚠️ Aggregator returned {response.status_code}")
    except Exception as e:
        print(f"⚠️ Could not push message to aggregator: {e}")

def push_nodes_to_aggregator():
    """Push all nodes to aggregator service"""
    global interface, nodes_last_heard
    aggregator_url = os.getenv('MESHTASTIC_AGGREGATOR_URL', 'http://10.10.0.31:8002')
    source_id = os.getenv('MESHTASTIC_SOURCE_ID', 'local-api')
    api_url = os.getenv('MESHTASTIC_API_URL', 'http://localhost:8000')

    try:
        if not interface or not interface.nodes:
            return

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
                print(f"⚠️ Error processing node {node_id} for push: {e}")
                continue

        if nodes_list:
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
                print(f"📤 Pushed {len(nodes_list)} nodes to aggregator ({source_id})")
            else:
                print(f"⚠️ Aggregator returned {response.status_code} when pushing nodes")
    except Exception as e:
        print(f"⚠️ Could not push nodes to aggregator: {e}")

def push_stats_to_aggregator():
    """Push network stats to aggregator service"""
    global interface
    aggregator_url = os.getenv('MESHTASTIC_AGGREGATOR_URL', 'http://10.10.0.31:8002')
    source_id = os.getenv('MESHTASTIC_SOURCE_ID', 'local-api')
    api_url = os.getenv('MESHTASTIC_API_URL', 'http://localhost:8000')

    try:
        if not interface or not interface.nodes:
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
            print(f"📊 Pushed network stats to aggregator")
        else:
            print(f"⚠️ Aggregator returned {response.status_code} when pushing stats")
    except Exception as e:
        print(f"⚠️ Could not push stats to aggregator: {e}")

def periodic_push_service():
    """Periodically push data to aggregator"""
    push_interval = int(os.getenv('MESHTASTIC_PUSH_INTERVAL', '30'))
    print(f"🔄 Periodic push service started (interval: {push_interval}s)")

    while True:
        try:
            time.sleep(push_interval)
            if connection_status == "connected":
                push_nodes_to_aggregator()
                push_stats_to_aggregator()
        except Exception as e:
            print(f"⚠️ Error in periodic push service: {e}")

@app.on_event("startup")
async def startup_event():
    """Initialize on startup"""
    threading.Thread(target=init_meshtastic, daemon=True).start()
    threading.Thread(target=periodic_push_service, daemon=True).start()

@app.get("/")
async def root():
    """Root endpoint"""
    return {
        "service": "Meshtastic Network API",
        "status": connection_status,
        "version": "1.0.0"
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
                "nodes_count": 0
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
            "error": None if connection_status == "connected" else (last_error or "Disconnected")
        }
    except Exception as e:
        print(f"Error in get_status: {e}")
        return {
            "status": "error",
            "connected": False,
            "nodes_count": 0,
            "error": str(e)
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
