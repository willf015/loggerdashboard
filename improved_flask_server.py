#!/usr/bin/env python3
"""
Improved Flask server for real-time log monitoring dashboard.
Optimized for live monitoring with memory-based storage and proper timezone handling.
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
from datetime import datetime, timezone
from collections import deque
import json
import time

app = Flask(__name__)
CORS(app)  # Enable CORS for frontend connection

# In-memory storage for recent logs (last 100 messages)
recent_logs = deque(maxlen=100)  # Automatically removes old messages

# Statistics
server_stats = {
    "started_at": datetime.now(timezone.utc).isoformat(),
    "total_messages_received": 0,
    "last_message_time": None
}

@app.route('/logs', methods=['POST'])
def receive_logs():
    """
    Receive log data via POST and store in memory for real-time access
    """
    try:
        data = request.get_json(force=True)
        
        # Add server receipt timestamp in UTC
        data['server_received_at'] = datetime.now(timezone.utc).isoformat()
        
        # Store in memory (deque automatically handles size limit)
        recent_logs.append(data)
        
        # Update statistics
        server_stats["total_messages_received"] += 1
        server_stats["last_message_time"] = data['server_received_at']
        
        print(f"✅ Received message from {data.get('origin', {}).get('id', 'unknown')}: {data.get('msg', {}).get('type_', 'unknown')}")
        
        return jsonify({"status": "ok", "message_count": len(recent_logs)}), 200
        
    except Exception as e:
        print(f"❌ Error processing message: {e}")
        return jsonify({"status": "error", "message": str(e)}), 400

@app.route('/logs', methods=['GET'])
def get_logs():
    """
    Return recent logs as a list, newest first (for dashboard consumption)
    """
    try:
        # Convert deque to list and reverse for newest-first ordering
        logs_list = list(recent_logs)
        logs_list.reverse()  # Newest first
        
        print(f"📤 Serving {len(logs_list)} recent log entries")
        return jsonify(logs_list), 200
        
    except Exception as e:
        print(f"❌ Error serving logs: {e}")
        return jsonify({"error": "Failed to retrieve logs"}), 500

@app.route('/logs/clear', methods=['POST'])
def clear_logs():
    """
    Clear all stored logs (useful for dashboard "Clear Data" feature)
    """
    try:
        old_count = len(recent_logs)
        recent_logs.clear()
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
    Return server statistics and health info
    """
    current_stats = {
        **server_stats,
        "current_message_count": len(recent_logs),
        "server_time_utc": datetime.now(timezone.utc).isoformat(),
        "max_messages": recent_logs.maxlen
    }
    return jsonify(current_stats), 200

@app.route('/health', methods=['GET'])
def health_check():
    """
    Health check endpoint for monitoring
    """
    return jsonify({
        "status": "healthy",
        "server_time_utc": datetime.now(timezone.utc).isoformat(),
        "message_count": len(recent_logs),
        "uptime_seconds": (datetime.now(timezone.utc) - datetime.fromisoformat(server_stats["started_at"].replace('Z', '+00:00'))).total_seconds()
    }), 200

if __name__ == '__main__':
    print("🚀 Starting Improved Flask Log Server...")
    print("📊 Optimized for real-time dashboard monitoring")
    print("🌐 Endpoints:")
    print("   POST /logs        - Receive log messages")
    print("   GET  /logs        - Get recent messages (newest first)")
    print("   POST /logs/clear  - Clear all stored messages")
    print("   GET  /stats       - Server statistics")
    print("   GET  /health      - Health check")
    print(f"💾 Memory buffer: {recent_logs.maxlen} messages max")
    print("🕐 All timestamps handled in UTC")
    print()
    
    # Add some startup messages for testing
    print("🧪 Adding sample startup message...")
    sample_message = {
        "origin": {"id": "SERVER-START", "role": "system"},
        "dest": None,
        "time": datetime.now(timezone.utc).isoformat(),
        "msg": {
            "type_": "SystemMessage",
            "message": "Flask server started successfully",
            "version": "2.0"
        },
        "server_received_at": datetime.now(timezone.utc).isoformat()
    }
    recent_logs.append(sample_message)
    server_stats["total_messages_received"] = 1
    server_stats["last_message_time"] = sample_message['server_received_at']
    
    app.run(host='0.0.0.0', port=3000, debug=True)
