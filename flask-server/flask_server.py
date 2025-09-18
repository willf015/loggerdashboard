#!/usr/bin/env python3
"""
Clean Flask server for receiving and serving log data.
Optimized for automatic log pushing from Node.js server.
Now with JSONL persistence to survive restarts without mutating original times.
"""

from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from datetime import datetime, timezone
from collections import deque
import json
import os
import threading
from typing import Deque, Dict, Any

app = Flask(__name__)
CORS(app)  # Enable CORS for frontend connection

# Configuration
MAX_MESSAGES = int(os.getenv('MAX_MESSAGES', '50000'))
FLASK_HOST = os.getenv('FLASK_HOST', '0.0.0.0')
FLASK_PORT = int(os.getenv('FLASK_PORT', '3000'))
LOGS_DIR = os.getenv('LOGS_DIR', 'flask-server/data')
LOG_FILE = os.getenv('LOG_FILE', 'logs.jsonl')
LOG_PATH = os.path.join(LOGS_DIR, LOG_FILE)
SETTINGS_FILE = os.getenv('SETTINGS_FILE', 'settings.json')
SETTINGS_PATH = os.path.join(LOGS_DIR, SETTINGS_FILE)

# Ensure storage directory exists
os.makedirs(LOGS_DIR, exist_ok=True)

# In-memory storage for recent logs (newest appended at the right)
recent_logs: Deque[Dict[str, Any]] = deque(maxlen=MAX_MESSAGES)

# In-memory settings store keyed by unit id
settings_store: Dict[str, Any] = {}

# Thread safety for file I/O
iolock = threading.RLock()

# Server statistics
server_stats = {
    "started_at": datetime.now(timezone.utc).isoformat(),
    "total_messages_received": 0,
    "last_message_time": None
}

def append_log_to_disk(entry: Dict[str, Any]) -> None:
    """Append a single JSON object to the JSONL file in a threadsafe way."""
    line = json.dumps(entry, ensure_ascii=False)
    with iolock:
        with open(LOG_PATH, 'a', encoding='utf-8') as f:
            f.write(line + "\n")
            f.flush()
            os.fsync(f.fileno())

def write_settings_to_disk_atomic(data: Dict[str, Any]) -> None:
    """Persist the settings_store atomically to SETTINGS_PATH."""
    tmp_path = SETTINGS_PATH + '.tmp'
    payload = json.dumps(data, ensure_ascii=False)
    with iolock:
        with open(tmp_path, 'w', encoding='utf-8') as f:
            f.write(payload)
            f.flush()
            os.fsync(f.fileno())
        os.replace(tmp_path, SETTINGS_PATH)

def load_settings_from_disk() -> None:
    """Load settings from disk into memory without altering values."""
    global settings_store
    if not os.path.exists(SETTINGS_PATH):
        settings_store = {}
        return
    try:
        with iolock:
            with open(SETTINGS_PATH, 'r', encoding='utf-8') as f:
                content = f.read().strip()
                if not content:
                    settings_store = {}
                else:
                    obj = json.loads(content)
                    settings_store = obj if isinstance(obj, dict) else {}
    except Exception:
        settings_store = {}

def load_logs_from_disk(limit: int) -> None:
    """Load up to the most recent 'limit' logs from disk into memory without altering their timestamps."""
    if not os.path.exists(LOG_PATH):
        return
    loaded: Deque[Dict[str, Any]] = deque(maxlen=limit)
    try:
        with iolock:
            with open(LOG_PATH, 'r', encoding='utf-8') as f:
                for line in f:
                    line = line.strip()
                    if not line:
                        continue
                    try:
                        obj = json.loads(line)
                        loaded.append(obj)
                    except json.JSONDecodeError:
                        continue
    finally:
        # Keep only the last N entries as per deque's maxlen behavior
        recent_logs.clear()
        for item in loaded:
            recent_logs.append(item)
        # Recompute stats from loaded logs
        server_stats["total_messages_received"] = len(recent_logs)
        if recent_logs:
            try:
                server_stats["last_message_time"] = recent_logs[-1].get('server_received_at')
            except Exception:
                server_stats["last_message_time"] = None

@app.route('/logs', methods=['POST'])
def receive_logs():
    """
    Receive log data via POST from Node.js server
    Store both the parsed JSON and the raw request body so the frontend can show the original, unmodified payload for debugging.
    Persist immediately to disk as JSONL while keeping original message time (if provided) and the first-seen time on the server.
    """
    try:
        # Capture raw body first so we can return the exact received text later
        raw_body = request.get_data(as_text=True)

        # Attempt to parse JSON but keep raw body for debugging
        try:
            data = request.get_json(force=True)
        except Exception:
            # If parsing fails, keep a minimal object with raw payload
            data = {"_parse_error": True}

        # Attach raw body for diagnostic purposes (but avoid duplicating if already present)
        if isinstance(data, dict):
            data['_raw'] = raw_body
        else:
            # Wrap non-dict payloads so we always store an object
            data = {
                "value": data,
                "_raw": raw_body
            }

        # If client provided an original message time, keep it unmodified under 'time'.
        # Always set 'server_received_at' only once (first seen at the server).
        now_iso = datetime.now(timezone.utc).isoformat()
        if 'server_received_at' not in data:
            data['server_received_at'] = now_iso

        # Store in memory buffer (acts as a rolling window of the last MAX_MESSAGES)
        recent_logs.append(data)

        # Persist append to disk reliably
        append_log_to_disk(data)

        # Update statistics
        server_stats["total_messages_received"] += 1
        server_stats["last_message_time"] = data['server_received_at']

        origin_id = (data.get('origin', {}) or {}).get('id', 'unknown')
        msg_type = (data.get('msg', {}) or {}).get('type_', 'unknown')

        print(f"✅ Received {msg_type} from {origin_id} (buffer: {len(recent_logs)}/{MAX_MESSAGES})")

        return jsonify({
            "status": "ok",
            "message_count": len(recent_logs),
            "buffer_capacity": MAX_MESSAGES
        }), 200

    except Exception as e:
        print(f"❌ Error processing message: {e}")
        return jsonify({"status": "error", "message": str(e)}), 400

@app.route('/logs', methods=['GET'])
def get_logs():
    """
    Return recent logs for frontend consumption (newest first)
    Optional query param: ?limit=N to cap the number of entries returned.
    """
    try:
        limit_param = request.args.get('limit')
        limit_val = None
        try:
            if limit_param is not None:
                limit_val = max(1, int(limit_param))
        except Exception:
            limit_val = None

        # Convert deque to list, newest first
        logs_list = list(reversed(recent_logs))
        if limit_val is not None:
            logs_list = logs_list[:limit_val]

        print(f"📤 Serving {len(logs_list)} log entries to frontend")

        return jsonify(logs_list), 200

    except Exception as e:
        print(f"❌ Error serving logs: {e}")
        return jsonify({"error": "Failed to retrieve logs"}), 500

@app.route('/logs/download', methods=['GET'])
def download_logs():
    """Download the raw JSONL log file or a JSON array via ?format=json (default: jsonl)."""
    fmt = (request.args.get('format') or 'jsonl').lower()
    if fmt == 'json':
        # Serve as a JSON array, newest first
        logs_list = list(reversed(recent_logs))
        payload = json.dumps(logs_list, ensure_ascii=False)
        return app.response_class(
            response=payload,
            mimetype='application/json',
            headers={'Content-Disposition': 'attachment; filename="logs.json"'}
        )
    # Default: return the file as JSONL
    if not os.path.exists(LOG_PATH):
        # Create an empty file so the download doesn't 404
        with iolock:
            open(LOG_PATH, 'a').close()
    return send_file(
        LOG_PATH,
        mimetype='application/x-ndjson',
        as_attachment=True,
        download_name='logs.jsonl'
    )

@app.route('/settings', methods=['GET'])
def get_all_settings():
    """Return all unit settings keyed by unit id."""
    return jsonify(settings_store), 200

@app.route('/settings/<unit_id>', methods=['GET'])
def get_unit_settings(unit_id: str):
    data = settings_store.get(unit_id)
    if data is None:
        return jsonify({"error": "Not found"}), 404
    return jsonify(data), 200

@app.route('/settings/<unit_id>', methods=['PUT', 'PATCH', 'POST'])
def upsert_unit_settings(unit_id: str):
    try:
        # Be tolerant to various payload shapes
        incoming = None
        try:
            incoming = request.get_json(force=True, silent=True)
        except Exception:
            incoming = None
        if incoming is None:
            # Try to parse raw data as JSON string
            try:
                raw = request.get_data(as_text=True)
                incoming = json.loads(raw) if raw else {}
            except Exception:
                incoming = {}
        if not isinstance(incoming, dict):
            # Wrap non-dict payloads
            incoming = {"value": incoming}

        # Normalize some known fields
        if 'nickname' in incoming and incoming['nickname'] is not None:
            # Ensure nickname is a trimmed string
            incoming['nickname'] = str(incoming['nickname']).strip()
            if incoming['nickname'] == '':
                incoming['nickname'] = None

        now_iso = datetime.now(timezone.utc).isoformat()
        with iolock:
            existing = settings_store.get(unit_id) if isinstance(settings_store.get(unit_id), dict) else {}
            if request.method == 'PUT':
                merged = dict(incoming)
            else:
                merged = {**existing, **incoming}

            created_at = existing.get('created_at') if isinstance(existing, dict) else None
            version_val = existing.get('version') if isinstance(existing, dict) else 0
            try:
                version_num = int(version_val) if version_val is not None else 0
            except Exception:
                version_num = 0

            merged['id'] = unit_id
            merged['created_at'] = created_at or now_iso
            merged['updated_at'] = now_iso
            merged['version'] = version_num + 1

            settings_store[unit_id] = merged
            write_settings_to_disk_atomic(settings_store)
        return jsonify(merged), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 400

@app.route('/settings/download', methods=['GET'])
def download_settings():
    if not os.path.exists(SETTINGS_PATH):
        with iolock:
            open(SETTINGS_PATH, 'a').close()
    return send_file(
        SETTINGS_PATH,
        mimetype='application/json',
        as_attachment=True,
        download_name='settings.json'
    )

@app.route('/logs/clear', methods=['POST'])
def clear_logs():
    """
    Clear all stored logs (memory and disk)
    """
    try:
        old_count = len(recent_logs)
        recent_logs.clear()

        # Truncate on-disk file
        with iolock:
            with open(LOG_PATH, 'w', encoding='utf-8') as f:
                f.write('')
                f.flush()
                os.fsync(f.fileno())

        # Reset statistics
        server_stats["total_messages_received"] = 0
        server_stats["last_message_time"] = None

        print(f"🧹 Cleared {old_count} log entries (memory+disk)")

        return jsonify({
            "status": "ok",
            "message": f"Cleared {old_count} log entries",
            "remaining_count": 0
        }), 200

    except Exception as e:
        print(f"❌ Error clearing logs: {e}")
        return jsonify({"status": "error", "message": str(e)}), 500

@app.route('/stats', methods=['GET'])
def get_stats():
    """
    Return server statistics
    """
    current_stats = {
        **server_stats,
        "current_message_count": len(recent_logs),
        "max_message_capacity": MAX_MESSAGES,
        "server_time_utc": datetime.now(timezone.utc).isoformat(),
        "buffer_usage_percent": round((len(recent_logs) / MAX_MESSAGES) * 100, 1)
    }
    return jsonify(current_stats), 200

@app.route('/health', methods=['GET'])
def health_check():
    """
    Health check endpoint
    """
    uptime_seconds = (
        datetime.now(timezone.utc) -
        datetime.fromisoformat(server_stats["started_at"].replace('Z', '+00:00'))
    ).total_seconds()

    return jsonify({
        "status": "healthy",
        "server_time_utc": datetime.now(timezone.utc).isoformat(),
        "message_count": len(recent_logs),
        "uptime_seconds": uptime_seconds,
        "version": "3.1-persistent-jsonl"
    }), 200

if __name__ == '__main__':
    print("🚀 Starting Clean Flask Log Server...")
    print(f"📊 Configuration:")
    print(f"   Host: {FLASK_HOST}:{FLASK_PORT}")
    print(f"   Max messages: {MAX_MESSAGES}")
    print(f"   Memory buffer capacity: {MAX_MESSAGES} messages")
    print(f"   Logs dir: {LOGS_DIR}")
    print(f"   Logs file: {LOG_PATH}")
    print()
    print("🌐 API Endpoints:")
    print("   POST /logs            - Receive log messages from Node.js server")
    print("   GET  /logs            - Get recent messages for frontend")
    print("   GET  /logs/download   - Download logs (jsonl or ?format=json)")
    print("   POST /logs/clear      - Clear all stored messages (memory+disk)")
    print("   GET  /settings        - Read all unit settings")
    print("   GET  /settings/<id>   - Read settings for a unit")
    print("   PUT|PATCH /settings/<id> - Upsert/patch settings for a unit")
    print("   GET  /settings/download - Download settings.json")
    print("   GET  /stats           - Server statistics")
    print("   GET  /health          - Health check")
    print()

    # Load settings and any existing logs from disk
    load_settings_from_disk()
    load_logs_from_disk(MAX_MESSAGES)

    # Add startup message and persist it
    startup_message = {
        "origin": {"id": "FLASK-SERVER", "role": "system"},
        "dest": None,
        "time": datetime.now(timezone.utc).isoformat(),
        "msg": {
            "type_": "SystemMessage",
            "message": "Flask server started successfully",
            "version": "3.1-persistent-jsonl"
        },
        "server_received_at": datetime.now(timezone.utc).isoformat()
    }
    recent_logs.append(startup_message)
    append_log_to_disk(startup_message)
    server_stats["total_messages_received"] += 1
    server_stats["last_message_time"] = startup_message['server_received_at']

    print("✅ Server ready to receive logs from Node.js backend")

    app.run(
        host=FLASK_HOST,
        port=FLASK_PORT,
        debug=os.getenv('FLASK_DEBUG', 'False').lower() == 'true'
    )
