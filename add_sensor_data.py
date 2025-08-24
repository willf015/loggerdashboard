#!/usr/bin/env python3
"""
Script to add sample sensor data to the Flask log server
Run this to add RxLiveStatusMessage data for existing units
"""

import requests
import json
from datetime import datetime, timezone
import time
import random

# Flask server URL from your .env
FLASK_SERVER_URL = "http://10.10.0.10:3000"

def add_sensor_message(unit_id, detection_count, ping_count=None, line_voltage=None):
    """Add a sensor message for a specific unit"""
    
    now = datetime.now(timezone.utc)
    
    payload = {
        "origin": {"id": unit_id},
        "dest": None,
        "time": now.isoformat(),
        "msg": {
            "type_": "RxLiveStatusMessage",
            "detection_count": str(detection_count)
        }
    }
    
    # Add optional fields if provided
    if ping_count is not None:
        payload["msg"]["ping_count"] = str(ping_count)
    if line_voltage is not None:
        payload["msg"]["line_voltage"] = str(line_voltage)
    
    try:
        response = requests.post(f"{FLASK_SERVER_URL}/logs", json=payload)
        if response.status_code == 200:
            print(f"✅ Added sensor data for {unit_id}: {detection_count} detections")
            return True
        else:
            print(f"❌ Failed to add data for {unit_id}: {response.status_code}")
            return False
    except Exception as e:
        print(f"❌ Error adding data for {unit_id}: {e}")
        return False

def get_existing_units():
    """Get list of existing units from the Flask server"""
    try:
        response = requests.get(f"{FLASK_SERVER_URL}/logs")
        if response.status_code == 200:
            logs = response.json()
            units = set()
            for log in logs:
                if log.get("origin", {}).get("id"):
                    unit_id = log["origin"]["id"]
                    # Only include equipment units (not SYSTEM, etc.)
                    if unit_id.startswith(("1-", "2-", "3-")):
                        units.add(unit_id)
            return sorted(list(units))
        else:
            print(f"❌ Failed to get existing units: {response.status_code}")
            return []
    except Exception as e:
        print(f"❌ Error getting existing units: {e}")
        return []

def main():
    print("🔍 Getting existing units from Flask server...")
    existing_units = get_existing_units()
    
    if not existing_units:
        print("No existing equipment units found. Adding data for sample units...")
        # Add for common unit patterns if none exist
        existing_units = ["2-01", "3-06"]
    
    print(f"📡 Found units: {', '.join(existing_units)}")
    
    print("\n🚀 Adding sensor data...")
    
    # Add realistic sensor data for each unit
    for unit_id in existing_units:
        # Generate realistic detection counts based on unit type
        if unit_id.startswith("3-"):  # Shore stations typically have higher detection counts
            detection_count = random.randint(8, 25)
            ping_count = random.randint(2, 8)
            line_voltage = round(random.uniform(11.5, 13.2), 2)
        else:  # Buoys and drifters typically have lower counts
            detection_count = random.randint(0, 12)
            ping_count = random.randint(0, 4) if random.random() > 0.3 else None
            line_voltage = round(random.uniform(12.0, 12.8), 2) if random.random() > 0.4 else None
        
        add_sensor_message(unit_id, detection_count, ping_count, line_voltage)
        time.sleep(0.1)  # Small delay between requests
    
    print(f"\n✅ Added sensor data for {len(existing_units)} units")
    print("🌐 You should now see sensor data in your dashboard!")
    print("📊 Detection counts will appear in the unit cards with purple radar icons")

if __name__ == "__main__":
    main()
