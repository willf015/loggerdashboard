#!/usr/bin/env python3
"""
Clean Flask server for receiving and serving log data.
Optimized for automatic log pushing from Node.js server.
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
from datetime import datetime, timezone
from collections import deque
import json
import os

app = Flask(__name__)
CORS(app)  # Enable CORS for frontend connection

# Configuration
MAX_MESSAGES = int(os.getenv('MAX_MESSAGES', '30000'))  # Default increased to 30000
FLASK_HOST = os.getenv('FLASK_HOST', '0.0.0.0')
FLASK_PORT = int(os.getenv('FLASK_PORT', '3000'))

# In-memory storage for recent logs
recent_logs = deque(maxlen=MAX_MESSAGES)

# Server statistics
server_stats = {
    "started_at": datetime.now(timezone.utc).isoformat(),
    "total_messages_received": 0,
    "last_message_time": None
}

@app.route('/logs', methods=['POST'])
def receive_logs():
    """
    Receive log data via POST from Node.js server
    Store both the parsed JSON and the raw request body so the frontend can show the original, unmodified payload for debugging.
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

        # Add server receipt timestamp
        data['server_received_at'] = datetime.now(timezone.utc).isoformat()

        # Store in memory buffer
        recent_logs.append(data)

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
    """
    try:
        # Convert deque to list, newest first
        logs_list = list(reversed(recent_logs))
        
        print(f"📤 Serving {len(logs_list)} log entries to frontend")
        
        return jsonify(logs_list), 200
        
    except Exception as e:
        print(f"❌ Error serving logs: {e}")
        return jsonify({"error": "Failed to retrieve logs"}), 500

@app.route('/logs/clear', methods=['POST'])
def clear_logs():
    """
    Clear all stored logs
    """
    try:
        old_count = len(recent_logs)
        recent_logs.clear()
        
        # Reset statistics
        server_stats["total_messages_received"] = 0
        server_stats["last_message_time"] = None
        
        print(f"🧹 Cleared {old_count} log entries")
        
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
        "version": "3.0-simplified"
    }), 200

if __name__ == '__main__':
    print("🚀 Starting Clean Flask Log Server...")
    print(f"📊 Configuration:")
    print(f"   Host: {FLASK_HOST}:{FLASK_PORT}")
    print(f"   Max messages: {MAX_MESSAGES}")
    print(f"   Memory buffer capacity: {MAX_MESSAGES} messages")
    print()
    print("🌐 API Endpoints:")
    print("   POST /logs        - Receive log messages from Node.js server")
    print("   GET  /logs        - Get recent messages for frontend")
    print("   POST /logs/clear  - Clear all stored messages")
    print("   GET  /stats       - Server statistics")
    print("   GET  /health      - Health check")
    print()
    
    # Add startup message
    startup_message = {
        "origin": {"id": "FLASK-SERVER", "role": "system"},
        "dest": None,
        "time": datetime.now(timezone.utc).isoformat(),
        "msg": {
            "type_": "SystemMessage",
            "message": "Flask server started successfully",
            "version": "3.0-simplified"
        },
        "server_received_at": datetime.now(timezone.utc).isoformat()
    }
    recent_logs.append(startup_message)
    server_stats["total_messages_received"] = 1
    server_stats["last_message_time"] = startup_message['server_received_at']
    
    print("✅ Server ready to receive logs from Node.js backend")
    
    app.run(
        host=FLASK_HOST, 
        port=FLASK_PORT, 
        debug=os.getenv('FLASK_DEBUG', 'False').lower() == 'true'
    )
