#!/usr/bin/env python3
"""
Improved Flask server for real-time log monitoring dashboard.
Optimized for Docker/container environments with MQTT integration.
"""

from flask import Flask, request, jsonify
from flask_cors import CORS
from datetime import datetime, timezone
from collections import deque
import json
import time
import os
import logging
from pathlib import Path

# Setup logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.StreamHandler(),
        logging.FileHandler('/app/logs/flask_server.log', mode='a') if os.path.exists('/app/logs') else logging.NullHandler()
    ]
)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)  # Enable CORS for dashboard connection

# Configuration for container environment
MAX_MESSAGES = int(os.getenv('MAX_MESSAGES', '200'))  # Increased for container use
FLASK_HOST = os.getenv('FLASK_HOST', '0.0.0.0')
FLASK_PORT = int(os.getenv('FLASK_PORT', '3000'))
LOG_FOLDER = Path(os.getenv('LOG_FOLDER', '/app/logs'))

# In-memory storage for recent logs
recent_logs = deque(maxlen=MAX_MESSAGES)

# Enhanced statistics for container monitoring
server_stats = {
    "started_at": datetime.now(timezone.utc).isoformat(),
    "total_messages_received": 0,
    "messages_by_type": {},
    "messages_by_unit": {},
    "last_message_time": None,
    "container_info": {
        "max_messages": MAX_MESSAGES,
        "log_folder": str(LOG_FOLDER),
        "host": FLASK_HOST,
        "port": FLASK_PORT
    }
}

def update_stats(message_data):
    """Update comprehensive statistics"""
    server_stats["total_messages_received"] += 1
    server_stats["last_message_time"] = datetime.now(timezone.utc).isoformat()
    
    # Track by message type
    msg_type = message_data.get('msg', {}).get('type_', 'unknown')
    server_stats["messages_by_type"][msg_type] = server_stats["messages_by_type"].get(msg_type, 0) + 1
    
    # Track by unit
    unit_id = message_data.get('origin', {}).get('id', 'unknown')
    server_stats["messages_by_unit"][unit_id] = server_stats["messages_by_unit"].get(unit_id, 0) + 1

@app.route('/logs', methods=['POST'])
def receive_logs():
    """
    Receive log data via POST from MQTT forwarder or WebSocket bridge
    """
    try:
        # Handle both JSON and form data
        if request.is_json:
            data = request.get_json(force=True)
        else:
            data = request.form.to_dict()
            if 'json_data' in data:
                data = json.loads(data['json_data'])
        
        # Validate required fields
        if not isinstance(data, dict):
            raise ValueError("Invalid data format: expected JSON object")
        
        if not data.get('origin', {}).get('id'):
            raise ValueError("Missing origin.id field")
        
        # Add server processing metadata
        data['server_received_at'] = datetime.now(timezone.utc).isoformat()
        data['server_version'] = "2.1-container"
        
        # Store in memory
        recent_logs.append(data)
        update_stats(data)
        
        unit_id = data.get('origin', {}).get('id', 'unknown')
        msg_type = data.get('msg', {}).get('type_', 'unknown')
        
        logger.info(f"✅ Received {msg_type} from {unit_id} (buffer: {len(recent_logs)}/{MAX_MESSAGES})")
        
        return jsonify({
            "status": "ok", 
            "message_count": len(recent_logs),
            "buffer_usage": f"{len(recent_logs)}/{MAX_MESSAGES}",
            "unit_id": unit_id,
            "message_type": msg_type
        }), 200
        
    except Exception as e:
        logger.error(f"❌ Error processing message: {e}")
        return jsonify({
            "status": "error", 
            "message": str(e),
            "timestamp": datetime.now(timezone.utc).isoformat()
        }), 400

@app.route('/logs', methods=['GET'])
def get_logs():
    """
    Return recent logs for dashboard consumption (newest first)
    """
    try:
        # Convert deque to list and reverse for newest-first
        logs_list = list(recent_logs)
        logs_list.reverse()
        
        logger.info(f"📤 Serving {len(logs_list)} log entries to dashboard")
        
        return jsonify(logs_list), 200
        
    except Exception as e:
        logger.error(f"❌ Error serving logs: {e}")
        return jsonify({
            "error": "Failed to retrieve logs",
            "timestamp": datetime.now(timezone.utc).isoformat()
        }), 500

@app.route('/logs/clear', methods=['POST'])
def clear_logs():
    """
    Clear all stored logs (for dashboard "Clear Data" functionality)
    """
    try:
        old_count = len(recent_logs)
        recent_logs.clear()
        
        # Reset relevant stats
        server_stats["messages_by_type"].clear()
        server_stats["messages_by_unit"].clear()
        server_stats["last_message_time"] = None
        
        logger.info(f"🧹 Cleared {old_count} log entries via dashboard request")
        
        return jsonify({
            "status": "ok", 
            "message": f"Cleared {old_count} log entries",
            "remaining_count": 0,
            "cleared_at": datetime.now(timezone.utc).isoformat()
        }), 200
        
    except Exception as e:
        logger.error(f"❌ Error clearing logs: {e}")
        return jsonify({
            "status": "error", 
            "message": str(e)
        }), 500

@app.route('/logs/bulk', methods=['POST'])
def receive_bulk_logs():
    """
    Receive multiple log entries in a single request (for batch processing)
    """
    try:
        data = request.get_json(force=True)
        
        if not isinstance(data, list):
            raise ValueError("Bulk endpoint expects array of log objects")
        
        processed = 0
        errors = []
        
        for i, log_entry in enumerate(data):
            try:
                # Add server metadata
                log_entry['server_received_at'] = datetime.now(timezone.utc).isoformat()
                log_entry['server_version'] = "2.1-container"
                log_entry['batch_index'] = i
                
                recent_logs.append(log_entry)
                update_stats(log_entry)
                processed += 1
                
            except Exception as e:
                errors.append(f"Entry {i}: {str(e)}")
        
        logger.info(f"📦 Bulk processed {processed}/{len(data)} log entries")
        
        return jsonify({
            "status": "ok",
            "processed": processed,
            "total": len(data),
            "errors": errors,
            "buffer_count": len(recent_logs)
        }), 200
        
    except Exception as e:
        logger.error(f"❌ Bulk processing error: {e}")
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 400

@app.route('/stats', methods=['GET'])
def get_stats():
    """
    Return comprehensive server statistics
    """
    current_stats = {
        **server_stats,
        "current_message_count": len(recent_logs),
        "server_time_utc": datetime.now(timezone.utc).isoformat(),
        "buffer_usage_percent": round((len(recent_logs) / MAX_MESSAGES) * 100, 1),
        "top_message_types": dict(sorted(server_stats["messages_by_type"].items(), key=lambda x: x[1], reverse=True)[:5]),
        "top_units": dict(sorted(server_stats["messages_by_unit"].items(), key=lambda x: x[1], reverse=True)[:10])
    }
    return jsonify(current_stats), 200

@app.route('/health', methods=['GET'])
def health_check():
    """
    Health check endpoint for container monitoring
    """
    uptime_seconds = (datetime.now(timezone.utc) - 
                     datetime.fromisoformat(server_stats["started_at"].replace('Z', '+00:00'))).total_seconds()
    
    return jsonify({
        "status": "healthy",
        "server_time_utc": datetime.now(timezone.utc).isoformat(),
        "message_count": len(recent_logs),
        "max_messages": MAX_MESSAGES,
        "uptime_seconds": uptime_seconds,
        "uptime_formatted": f"{int(uptime_seconds//3600)}h {int((uptime_seconds%3600)//60)}m {int(uptime_seconds%60)}s",
        "container_ready": True,
        "memory_usage_percent": round((len(recent_logs) / MAX_MESSAGES) * 100, 1)
    }), 200

@app.route('/websocket/bridge', methods=['POST'])
def websocket_bridge():
    """
    Bridge endpoint for WebSocket data forwarding
    """
    try:
        data = request.get_json(force=True)
        
        # Add WebSocket source metadata
        data['source'] = 'websocket'
        data['bridge_received_at'] = datetime.now(timezone.utc).isoformat()
        
        # Process same as regular logs
        recent_logs.append(data)
        update_stats(data)
        
        logger.info(f"🌐 WebSocket bridge: {data.get('msg', {}).get('type_', 'unknown')} from {data.get('origin', {}).get('id', 'unknown')}")
        
        return jsonify({
            "status": "ok",
            "source": "websocket_bridge",
            "message_count": len(recent_logs)
        }), 200
        
    except Exception as e:
        logger.error(f"❌ WebSocket bridge error: {e}")
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 400

if __name__ == '__main__':
    logger.info("🚀 Starting Enhanced Flask Log Server for Container Environment...")
    logger.info(f"📊 Configuration:")
    logger.info(f"   Max messages: {MAX_MESSAGES}")
    logger.info(f"   Host: {FLASK_HOST}:{FLASK_PORT}")
    logger.info(f"   Log folder: {LOG_FOLDER}")
    logger.info(f"🌐 Endpoints:")
    logger.info(f"   POST /logs        - Receive single log message")
    logger.info(f"   POST /logs/bulk   - Receive multiple log messages")
    logger.info(f"   GET  /logs        - Get recent messages (newest first)")
    logger.info(f"   POST /logs/clear  - Clear all stored messages")
    logger.info(f"   POST /websocket/bridge - WebSocket data bridge")
    logger.info(f"   GET  /stats       - Comprehensive statistics")
    logger.info(f"   GET  /health      - Health check & monitoring")
    logger.info(f"💾 Memory buffer: {MAX_MESSAGES} messages max")
    logger.info(f"🕐 All timestamps in UTC")
    
    # Create log folder if it doesn't exist
    LOG_FOLDER.mkdir(parents=True, exist_ok=True)
    
    # Add startup message
    startup_message = {
        "origin": {"id": "SERVER-START", "role": "system"},
        "dest": None,
        "time": datetime.now(timezone.utc).isoformat(),
        "msg": {
            "type_": "SystemMessage",
            "message": "Enhanced Flask server started successfully",
            "version": "2.1-container",
            "max_buffer": MAX_MESSAGES,
            "container_ready": True
        },
        "server_received_at": datetime.now(timezone.utc).isoformat(),
        "server_version": "2.1-container"
    }
    
    recent_logs.append(startup_message)
    update_stats(startup_message)
    
    logger.info("✅ Server ready for MQTT container integration")
    
    # Run server
    app.run(
        host=FLASK_HOST, 
        port=FLASK_PORT, 
        debug=os.getenv('FLASK_DEBUG', 'False').lower() == 'true',
        threaded=True
    )
