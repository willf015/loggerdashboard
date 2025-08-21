#!/usr/bin/env python3
"""
Improved log forwarding script for real-time MQTT log streaming to Flask server.
Enhanced with retry logic, health checking, and better error handling.
"""

import json
import re
import requests
import sys
import time
from pathlib import Path
import glob
from datetime import datetime, timezone
import argparse
from typing import Optional, Dict, Any

# Configuration
LOCAL_SERVER_URL = "http://127.0.0.1:3000/logs"
HEALTH_CHECK_URL = "http://127.0.0.1:3000/health"
LOG_FOLDER = Path("~/tide/logs").expanduser()
PATTERN = re.compile(r'Decompressed: (.*)')
IGNORE_PATTERN = re.compile(r'DeprecationWarning')

# Retry and timing configuration
MAX_RETRIES = 3
RETRY_DELAY = 1.0  # seconds
HEALTH_CHECK_INTERVAL = 30.0  # seconds
CONNECTION_TIMEOUT = 5.0  # seconds
READ_TIMEOUT = 10.0  # seconds

# Statistics
stats = {
    "started_at": datetime.now(timezone.utc),
    "messages_sent": 0,
    "messages_failed": 0,
    "last_message_time": None,
    "server_health_checks": 0,
    "last_health_check": None
}

def print_stats():
    """Print current statistics"""
    uptime = datetime.now(timezone.utc) - stats["started_at"]
    print(f"\n📊 STATISTICS:")
    print(f"   Uptime: {uptime}")
    print(f"   Messages sent: {stats['messages_sent']}")
    print(f"   Messages failed: {stats['messages_failed']}")
    print(f"   Success rate: {stats['messages_sent']/(stats['messages_sent']+stats['messages_failed'])*100:.1f}%" if (stats['messages_sent']+stats['messages_failed']) > 0 else "   Success rate: N/A")
    print(f"   Last message: {stats['last_message_time']}")
    print(f"   Health checks: {stats['server_health_checks']}")
    print(f"   Last health check: {stats['last_health_check']}")

def check_server_health() -> bool:
    """Check if the Flask server is healthy"""
    try:
        response = requests.get(
            HEALTH_CHECK_URL, 
            timeout=(CONNECTION_TIMEOUT, READ_TIMEOUT)
        )
        if response.status_code == 200:
            stats["server_health_checks"] += 1
            stats["last_health_check"] = datetime.now(timezone.utc).isoformat()
            health_data = response.json()
            print(f"✅ Server healthy - {health_data.get('message_count', 0)} messages in buffer")
            return True
        else:
            print(f"⚠️ Server health check failed: HTTP {response.status_code}")
            return False
    except requests.exceptions.RequestException as e:
        print(f"❌ Server health check failed: {e}")
        return False

def validate_json_payload(data: str) -> Optional[Dict[Any, Any]]:
    """Validate and parse JSON payload"""
    try:
        payload = json.loads(data)
        
        # Basic validation
        if not isinstance(payload, dict):
            print(f"⚠️ Invalid payload format: not a dictionary")
            return None
            
        if "origin" not in payload or "id" not in payload.get("origin", {}):
            print(f"⚠️ Invalid payload: missing origin.id")
            return None
            
        if "time" not in payload:
            print(f"⚠️ Invalid payload: missing time field")
            return None
            
        if "msg" not in payload or "type_" not in payload.get("msg", {}):
            print(f"⚠️ Invalid payload: missing msg.type_")
            return None
        
        # Validate timestamp format
        try:
            datetime.fromisoformat(payload["time"].replace("Z", "+00:00"))
        except (ValueError, AttributeError):
            print(f"⚠️ Invalid timestamp format: {payload.get('time')}")
            return None
            
        return payload
        
    except json.JSONDecodeError as e:
        print(f"❌ JSON decode error: {e}")
        return None

def send_payload_with_retry(data: str) -> bool:
    """Send payload with retry logic"""
    payload = validate_json_payload(data)
    if not payload:
        stats["messages_failed"] += 1
        return False
    
    unit_id = payload.get("origin", {}).get("id", "unknown")
    msg_type = payload.get("msg", {}).get("type_", "unknown")
    
    for attempt in range(MAX_RETRIES):
        try:
            response = requests.post(
                LOCAL_SERVER_URL,
                json=payload,
                timeout=(CONNECTION_TIMEOUT, READ_TIMEOUT),
                headers={"Content-Type": "application/json"}
            )
            
            if response.status_code == 200:
                result = response.json()
                stats["messages_sent"] += 1
                stats["last_message_time"] = datetime.now(timezone.utc).isoformat()
                
                print(f"✅ Sent {msg_type} from {unit_id} (buffer: {result.get('message_count', '?')} msgs)")
                return True
            else:
                print(f"⚠️ Server error: HTTP {response.status_code} - {response.text}")
                
        except requests.exceptions.Timeout:
            print(f"⏱️ Timeout on attempt {attempt + 1}/{MAX_RETRIES} for {unit_id}")
        except requests.exceptions.ConnectionError:
            print(f"🔌 Connection failed on attempt {attempt + 1}/{MAX_RETRIES} for {unit_id}")
        except requests.exceptions.RequestException as e:
            print(f"❌ Request failed on attempt {attempt + 1}/{MAX_RETRIES} for {unit_id}: {e}")
        
        if attempt < MAX_RETRIES - 1:
            print(f"   ⏳ Retrying in {RETRY_DELAY}s...")
            time.sleep(RETRY_DELAY)
    
    print(f"❌ Failed to send {msg_type} from {unit_id} after {MAX_RETRIES} attempts")
    stats["messages_failed"] += 1
    return False

def follow_file(file_path: Path):
    """Yield new lines as they are appended to a file."""
    try:
        with open(file_path, "r") as f:
            f.seek(0, 2)  # go to the end of the file
            while True:
                line = f.readline()
                if not line:
                    time.sleep(0.1)
                    continue
                yield line
    except FileNotFoundError:
        print(f"❌ Log file not found: {file_path}")
    except PermissionError:
        print(f"❌ Permission denied reading: {file_path}")
    except Exception as e:
        print(f"❌ Error reading {file_path}: {e}")

def process_line(line: str) -> bool:
    """Process a single log line"""
    # Skip deprecation warnings
    if IGNORE_PATTERN.search(line):
        return False
    
    # Look for decompressed JSON
    match = PATTERN.search(line)
    if match:
        return send_payload_with_retry(match.group(1))
    
    return False

def main():
    parser = argparse.ArgumentParser(description="Forward MQTT logs to Flask server")
    parser.add_argument("--server-url", default=LOCAL_SERVER_URL, 
                       help="Flask server URL (default: %(default)s)")
    parser.add_argument("--log-folder", default=LOG_FOLDER, type=Path,
                       help="Log folder to watch (default: %(default)s)")
    parser.add_argument("--health-check", action="store_true",
                       help="Perform initial health check")
    parser.add_argument("--stats-interval", type=float, default=60.0,
                       help="Statistics reporting interval in seconds (default: %(default)s)")
    
    args = parser.parse_args()
    
    global LOCAL_SERVER_URL, HEALTH_CHECK_URL, LOG_FOLDER
    LOCAL_SERVER_URL = args.server_url
    HEALTH_CHECK_URL = args.server_url.replace("/logs", "/health")
    LOG_FOLDER = args.log_folder
    
    print("🚀 Starting Improved Log Forwarder...")
    print(f"📡 Target server: {LOCAL_SERVER_URL}")
    print(f"📁 Log folder: {LOG_FOLDER}")
    print(f"⚙️ Max retries: {MAX_RETRIES}")
    print(f"⏱️ Timeouts: {CONNECTION_TIMEOUT}s connect, {READ_TIMEOUT}s read")
    print()
    
    # Initial health check
    if args.health_check:
        print("🔍 Performing initial server health check...")
        if not check_server_health():
            print("⚠️ Server health check failed - continuing anyway...")
        print()
    
    last_stats_time = time.time()
    last_health_check = time.time()
    
    try:
        if not sys.stdin.isatty():
            # Reading from piped input (docker logs -f)
            print("📥 Reading from stdin (piped input)...")
            
            for line in sys.stdin:
                process_line(line.strip())
                
                # Periodic statistics and health checks
                current_time = time.time()
                if current_time - last_stats_time >= args.stats_interval:
                    print_stats()
                    last_stats_time = current_time
                    
                if current_time - last_health_check >= HEALTH_CHECK_INTERVAL:
                    check_server_health()
                    last_health_check = current_time
                    
        else:
            # Reading from log files
            log_files = list(LOG_FOLDER.glob("*.log"))
            if not log_files:
                print(f"❌ No log files found in {LOG_FOLDER}")
                return 1
            
            print(f"👀 Watching {len(log_files)} log files:")
            for log_file in log_files:
                print(f"   📄 {log_file}")
            print()
            
            generators = [follow_file(f) for f in log_files]
            processed_lines = 0
            
            while True:
                for gen in generators:
                    try:
                        line = next(gen)
                        if process_line(line.strip()):
                            processed_lines += 1
                            
                    except StopIteration:
                        continue
                    except Exception as e:
                        print(f"❌ Error reading line: {e}")
                
                # Periodic statistics and health checks
                current_time = time.time()
                if current_time - last_stats_time >= args.stats_interval:
                    print_stats()
                    last_stats_time = current_time
                    
                if current_time - last_health_check >= HEALTH_CHECK_INTERVAL:
                    check_server_health()
                    last_health_check = current_time
                    
    except KeyboardInterrupt:
        print("\n🛑 Interrupted by user")
        print_stats()
        return 0
    except Exception as e:
        print(f"\n💥 Unexpected error: {e}")
        print_stats()
        return 1

if __name__ == "__main__":
    exit(main())
