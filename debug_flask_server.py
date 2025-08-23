#!/usr/bin/env python3
"""
Diagnostic script to test Flask server connectivity and simulate data pushing.
This helps identify if the Flask server is working and what might be missing.
"""

import requests
import json
import time
from datetime import datetime, timezone

# Configuration
FLASK_SERVER_URL = "http://10.10.0.10:3000"  # From .env file
HEALTH_URL = f"{FLASK_SERVER_URL}/health"
LOGS_URL = f"{FLASK_SERVER_URL}/logs"
STATS_URL = f"{FLASK_SERVER_URL}/stats"

def test_flask_server():
    """Test if Flask server is responding"""
    print("🔍 Testing Flask Server Connectivity...")
    print(f"   Target: {FLASK_SERVER_URL}")
    print()
    
    # Test health endpoint
    try:
        response = requests.get(HEALTH_URL, timeout=5)
        if response.status_code == 200:
            health_data = response.json()
            print("✅ Flask server is healthy!")
            print(f"   Uptime: {health_data.get('uptime_seconds', 0):.0f} seconds")
            print(f"   Message count: {health_data.get('message_count', 0)}")
            print(f"   Version: {health_data.get('version', 'unknown')}")
        else:
            print(f"❌ Health check failed: {response.status_code}")
            return False
    except requests.exceptions.RequestException as e:
        print(f"❌ Cannot reach Flask server: {e}")
        print("   Possible issues:")
        print("   • Flask server is not running")
        print("   • Network connectivity issues")
        print("   • Firewall blocking port 3000")
        return False
    
    # Test stats endpoint
    try:
        response = requests.get(STATS_URL, timeout=5)
        if response.status_code == 200:
            stats = response.json()
            print(f"\n📊 Server Statistics:")
            print(f"   Total messages received: {stats.get('total_messages_received', 0)}")
            print(f"   Current message count: {stats.get('current_message_count', 0)}")
            print(f"   Buffer usage: {stats.get('buffer_usage_percent', 0)}%")
            print(f"   Last message time: {stats.get('last_message_time', 'Never')}")
            
            if stats.get('total_messages_received', 0) == 0:
                print("\n⚠️  ISSUE FOUND: Flask server has never received any messages!")
                print("   This confirms the problem: NO external system is posting data to Flask server.")
        else:
            print(f"❌ Stats check failed: {response.status_code}")
    except requests.exceptions.RequestException as e:
        print(f"❌ Cannot get stats: {e}")
    
    return True

def simulate_data_push():
    """Simulate pushing data to Flask server to test if it works"""
    print("\n🧪 Testing Data Push Simulation...")
    
    # Sample log entry
    test_log = {
        "origin": {"id": "DEBUG-TEST-01", "role": "debug"},
        "dest": None,
        "time": datetime.now(timezone.utc).isoformat(),
        "msg": {
            "type_": "SystemMessage",
            "message": "Test message from diagnostic script",
            "test": True
        }
    }
    
    try:
        response = requests.post(
            LOGS_URL, 
            json=test_log, 
            headers={'Content-Type': 'application/json'},
            timeout=5
        )
        
        if response.status_code == 200:
            result = response.json()
            print("��� Successfully pushed test message to Flask server!")
            print(f"   Response: {result}")
            
            # Verify it appears in logs
            time.sleep(1)
            get_response = requests.get(LOGS_URL, timeout=5)
            if get_response.status_code == 200:
                logs = get_response.json()
                if logs and logs[0].get('origin', {}).get('id') == 'DEBUG-TEST-01':
                    print("✅ Test message confirmed in Flask server logs!")
                    print("   This proves the Flask server can receive and serve data correctly.")
                else:
                    print("⚠️  Test message not found in logs (may be timing issue)")
        else:
            print(f"❌ Failed to push test message: {response.status_code}")
            print(f"   Response: {response.text}")
            
    except requests.exceptions.RequestException as e:
        print(f"❌ Cannot push test message: {e}")

def check_what_should_push_data():
    """Provide guidance on what should be pushing data"""
    print("\n📋 WHAT SHOULD BE PUSHING DATA TO FLASK SERVER:")
    print()
    print("Based on the project structure, these systems should POST to /logs:")
    print()
    print("1. 🚢 Unit Devices (Buoys, Drifters, Shore Stations)")
    print("   • Should POST GPS, sensor, status messages to Flask server")
    print("   • Units like '1-01', '2-01', '3-01' etc.")
    print()
    print("2. 📊 VictoriaLogs Service")
    print("   • Referenced in docker-compose.yml")
    print("   • May be a log aggregation service that forwards to Flask")
    print()
    print("3. 🔄 Node.js Log Forwarder")
    print("   • Flask server comments mention 'Node.js server'")
    print("   • There might be a separate service that collects and forwards logs")
    print()
    print("4. 🛰️ IoT Gateway or Message Broker")
    print("   • Could be MQTT, LoRa, or other IoT protocol gateway")
    print("   • Would collect unit data and forward to Flask server")
    print()
    print("TO DIAGNOSE:")
    print("• Check if your units are configured to POST to http://10.10.0.10:3000/logs")
    print("• Verify VictoriaLogs or other log services are running and configured")
    print("• Check network connectivity from units to Flask server")
    print("• Look for any log forwarder services that should be running")

def main():
    print("🔧 Flask Server Diagnostic Tool")
    print("=" * 50)
    
    # Test Flask server
    if test_flask_server():
        # If server is reachable, test data pushing
        simulate_data_push()
    
    # Provide guidance
    check_what_should_push_data()
    
    print("\n" + "=" * 50)
    print("🎯 SUMMARY:")
    print("• Flask server is designed to RECEIVE data via POST /logs")
    print("• Dashboard FETCHES data from Flask server via GET /logs")
    print("• The missing piece: WHAT POSTS DATA TO FLASK SERVER")
    print("• Run this script to test connectivity and identify the gap")

if __name__ == "__main__":
    main()
