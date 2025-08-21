#!/usr/bin/env python3
"""
Simple Python Flask server for providing log data to the dashboard.
This replaces the need for an external log server.
"""

from flask import Flask, jsonify
from flask_cors import CORS
from datetime import datetime
import random
import time

app = Flask(__name__)
CORS(app)  # Enable CORS for frontend connection

# Sample log data generator
def generate_log_entry():
    """Generate a realistic log entry with random data"""

    log_types = [
        {
            "type_": "GpsMessage",
            # 100 yards ≈ 91 meters ≈ 0.0008 degrees at Charleston latitude
            "latitude": 32.7767 + random.uniform(-0.0008, 0.0008),  # Charleston, SC area
            "longitude": -79.9311 + random.uniform(-0.0008, 0.0008),
            "altitude": 10 + random.uniform(-1, 1),  # ±1 meter altitude variation
            "satellites": random.randint(6, 12),
            "accuracy": round(random.uniform(1.0, 5.0), 1)
        },
        {
            "type_": "VoltageMessage",
            "battery": round(11.5 + random.uniform(0, 2.0), 6),
            "solar": round(random.uniform(0, 3.0), 6),
            "system": round(11.0 + random.uniform(0, 2.5), 6)
        },
        {
            "type_": "rx-live",
            "signal_strength": random.randint(-85, -60),
            "frequency": round(random.choice([868.1, 915.0, 433.0]), 1),
            "data_rate": random.choice(["SF7BW125", "SF8BW125", "SF9BW125", "SF10BW125"]),
            "payload": ''.join([format(random.randint(0, 255), '02x') for _ in range(random.randint(8, 16))])
        }
    ]

    # Generate device IDs: 3-01 to 3-012 and 2-01 to 2-08
    device_ids = []
    # Add 3-01 to 3-012
    for i in range(1, 13):
        device_ids.append(f"3-{i:03d}" if i >= 10 else f"3-{i:02d}")
    # Add 2-01 to 2-08
    for i in range(1, 9):
        device_ids.append(f"2-{i:02d}")
    
    log_type = random.choice(log_types)
    
    return {
        "time": datetime.now().isoformat(),
        "origin": {
            "id": random.choice(device_ids)
        },
        "msg": log_type
    }

# Store recent logs in memory
recent_logs = []

@app.route('/logs', methods=['GET'])
def get_logs():
    """Return recent log entries (what the frontend expects)"""
    global recent_logs

    # Generate a few new log entries with focus on buoy voltage messages
    buoy_ids = [f"2-{i:02d}" for i in range(1, 9)]  # 2-01 to 2-08
    shore_ids = [f"3-{i:03d}" if i >= 10 else f"3-{i:02d}" for i in range(1, 13)]  # 3-01 to 3-012

    # Generate 1-4 messages per request
    num_messages = random.randint(1, 4)

    for _ in range(num_messages):
        # 40% chance for buoy messages, 60% for shore station messages
        if random.random() < 0.4:
            # Generate buoy message (GPS or Voltage more likely)
            device_id = random.choice(buoy_ids)
            if random.random() < 0.6:
                # 60% chance for voltage message for buoys
                msg = {
                    "type_": "VoltageMessage",
                    "battery": round(11.5 + random.uniform(0, 2.0), 6),
                    "solar": round(random.uniform(0, 3.0), 6),
                    "system": round(11.0 + random.uniform(0, 2.5), 6)
                }
            else:
                # 40% chance for GPS message for buoys
                msg = {
                    "type_": "GpsMessage",
                    "latitude": 32.7767 + random.uniform(-0.0008, 0.0008),
                    "longitude": -79.9311 + random.uniform(-0.0008, 0.0008),
                    "altitude": 10 + random.uniform(-1, 1),
                    "satellites": random.randint(6, 12),
                    "accuracy": round(random.uniform(1.0, 5.0), 1)
                }
        else:
            # Generate shore station message (more variety)
            device_id = random.choice(shore_ids)
            msg_choice = random.random()
            if msg_choice < 0.4:
                # GPS message
                msg = {
                    "type_": "GpsMessage",
                    "latitude": 32.7767 + random.uniform(-0.0008, 0.0008),
                    "longitude": -79.9311 + random.uniform(-0.0008, 0.0008),
                    "altitude": 10 + random.uniform(-1, 1),
                    "satellites": random.randint(6, 12),
                    "accuracy": round(random.uniform(1.0, 5.0), 1)
                }
            elif msg_choice < 0.7:
                # rx-live message
                msg = {
                    "type_": "rx-live",
                    "signal_strength": random.randint(-85, -60),
                    "frequency": round(random.choice([868.1, 915.0, 433.0]), 1),
                    "data_rate": random.choice(["SF7BW125", "SF8BW125", "SF9BW125", "SF10BW125"]),
                    "payload": ''.join([format(random.randint(0, 255), '02x') for _ in range(random.randint(8, 16))])
                }
            else:
                # Voltage message
                msg = {
                    "type_": "VoltageMessage",
                    "battery": round(11.5 + random.uniform(0, 2.0), 6),
                    "solar": round(random.uniform(0, 3.0), 6),
                    "system": round(11.0 + random.uniform(0, 2.5), 6)
                }

        recent_logs.append({
            "time": datetime.now().isoformat(),
            "origin": {"id": device_id},
            "msg": msg
        })

    # Keep only the last 50 entries
    recent_logs = recent_logs[-50:]

    # Sort by time (newest first)
    sorted_logs = sorted(recent_logs, key=lambda x: x['time'], reverse=True)

    return jsonify(sorted_logs)

@app.route('/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        "status": "healthy",
        "timestamp": datetime.now().isoformat(),
        "message": "Python log server is running"
    })

@app.route('/logs/clear', methods=['POST'])
def clear_logs():
    """Clear all stored logs"""
    global recent_logs
    recent_logs = []
    return jsonify({"message": "Logs cleared successfully"})

if __name__ == '__main__':
    print("🐍 Starting Python Log Server...")
    print("📊 Server will provide realistic log data")
    print("🌐 Access health check at: http://localhost:3000/health")
    print("📋 Logs endpoint: http://localhost:3000/logs")
    print("🧹 Clear logs: POST to http://localhost:3000/logs/clear")
    print()
    
    # Generate some initial log entries
    for _ in range(5):
        recent_logs.append(generate_log_entry())
        time.sleep(0.1)  # Small delay for different timestamps
    
    app.run(host='0.0.0.0', port=3000, debug=True)
