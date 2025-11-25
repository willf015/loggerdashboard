# Tide Vibe FastAPI Guide

**Complete REST API Documentation for Frontend Development**

**Base URL**: `http://192.168.153.105:8000`  
**API Version**: 2.1.1  
**Protocol**: HTTP/JSON  
**Authentication**: None (internal network only)

---

## Table of Contents

1. [Quick Start](#quick-start)
2. [API Overview](#api-overview)
3. [Complete Endpoint Reference](#complete-endpoint-reference)
4. [Data Models](#data-models)
5. [Common Use Cases](#common-use-cases)
6. [Frontend Integration Guide](#frontend-integration-guide)
7. [Error Handling](#error-handling)
8. [Testing Examples](#testing-examples)
9. [OpenAPI Specification](#openapi-specification)

---

## Quick Start

### Test the API
```bash
# Check if API is running
curl http://192.168.153.105:8000/

# Get system status
curl http://192.168.153.105:8000/status

# Get all service versions
curl http://192.168.153.105:8000/versions
```

### Interactive Documentation
FastAPI provides automatic interactive documentation:
- **Swagger UI**: `http://192.168.153.105:8000/docs`
- **ReDoc**: `http://192.168.153.105:8000/redoc`
- **OpenAPI JSON**: `http://192.168.153.105:8000/openapi.json`

---

## API Overview

### Response Format
All responses are JSON. Successful responses return `200 OK` with data. Errors return appropriate HTTP status codes with error details.

### Content Type
All POST/PUT requests require:
```
Content-Type: application/json
```

### No Authentication
Currently, the API has no authentication. It's designed for internal network use only.

### Configuration Persistence
- Configuration changes are written to `config/tideconfiguration.json`
- Changes are published to Valkey for real-time updates
- Services reload configuration automatically

---

## Complete Endpoint Reference

### 🏠 System Endpoints

#### `GET /`
**Description**: Health check endpoint  
**Response**:
```json
{
  "message": "Tide Vibe system is running"
}
```

#### `GET /status`
**Description**: Get system status  
**Response**:
```json
{
  "valkey_connected": true
}
```

#### `GET /versions`
**Description**: Get version information for all services  
**Response**:
```json
{
  "system": {
    "version": "2.1.2",
    "name": "Tide Vibe",
    "last_updated": "2025-11-25T19:00:00Z"
  },
  "services": {
    "pico_firmware": "2.0.0",
    "aggregator": "2.0.0",
    "gateway": "2.1.2",
    "meshtastic": "2.0.0",
    "lte": "2.0.0",
    "restapi": "2.1.1",
    "buffer": "2.0.1"
  },
  "runtime_versions": {
    "pico_firmware": "2.0.0",
    "aggregator": "2.0.0",
    "gateway": "2.1.2",
    "meshtastic": "2.0.0",
    "lte": "2.0.0",
    "restapi": "2.1.1",
    "buffer": "2.0.1"
  }
}
```

---

### 📡 Sensor Configuration

#### `GET /pico/config`
**Description**: Get Pico sensor polling configuration  
**Response**:
```json
{
  "polling_interval": 2.0
}
```

#### `POST /pico/config`
**Description**: Update Pico sensor polling interval  
**Request Body**:
```json
{
  "polling_interval": 5.0
}
```
**Response**:
```json
{
  "status": "success",
  "config_set": {
    "polling_interval": 5.0
  }
}
```

**Use Case**: Control how frequently the Pico reads sensors (GPS, temperature, pressure)

---

#### `GET /aggregator/config`
**Description**: Get aggregator configuration  
**Response**:
```json
{
  "include_temp": true,
  "include_hum": true,
  "extra_notes": null
}
```

#### `POST /aggregator/config`
**Description**: Update aggregator configuration  
**Request Body**:
```json
{
  "include_temp": true,
  "include_hum": false,
  "extra_notes": "Testing configuration"
}
```

---

### 📻 Communication Devices

#### `GET /comms`
**Description**: Get configuration for all communication devices  
**Response**:
```json
{
  "meshtastic": {
    "enabled": true,
    "transmission_interval_seconds": 900,
    "aggregation_mode": "min_max_avg",
    "max_payload_bytes": 200,
    "retry_attempts": 3,
    "retry_delay_seconds": 5,
    "backfill_rate_limit": {
      "messages_per_second": 5,
      "batch_size": 20
    }
  },
  "lte": {
    "enabled": true,
    "transmission_interval_seconds": 15,
    "aggregation_mode": "batch",
    "max_payload_bytes": 10485760,
    "retry_attempts": 5,
    "retry_delay_seconds": 2,
    "backfill_rate_limit": {
      "messages_per_second": 50,
      "batch_size": 100
    }
  }
}
```

#### `GET /comms/{device_name}`
**Description**: Get configuration for a specific communication device  
**Parameters**:
- `device_name` (path): Device name (`meshtastic`, `lte`, `ipradio`)

**Example**:
```bash
curl http://192.168.153.105:8000/comms/lte
```

#### `PUT /comms/{device_name}`
**Description**: Update configuration for a specific communication device  
**Parameters**:
- `device_name` (path): Device name

**Request Body**:
```json
{
  "enabled": true,
  "transmission_interval_seconds": 30,
  "aggregation_mode": "batch",
  "max_payload_bytes": 10485760,
  "retry_attempts": 5,
  "retry_delay_seconds": 2,
  "backfill_rate_limit": {
    "messages_per_second": 100,
    "batch_size": 200
  }
}
```

**Use Case**: Change how often a comm device transmits, adjust backfill speeds

---

#### `GET /comms/{device_name}/status`
**Description**: Get status for a specific communication device  
**Response**:
```json
{
  "device_name": "lte",
  "status": "connected",
  "last_transmission": "2025-11-25T19:30:00Z",
  "last_error": null,
  "messages_sent": 1523,
  "messages_failed": 3
}
```

**Status Values**:
- `connected` - Device is operational
- `disconnected` - Device is offline
- `error` - Device encountered an error
- `initializing` - Device is starting up

---

#### `GET /comms/lte/config`
**Description**: Get LTE-specific MQTT configuration  
**Response**:
```json
{
  "enabled": true,
  "transmission_interval_seconds": 15.0,
  "aggregation_mode": "batch",
  "max_payload_bytes": 10485760,
  "mqtt": {
    "host": "10.10.0.10",
    "port": 1883,
    "topic": "will_test",
    "qos": 1,
    "username": "meshtastic",
    "password": "meshtastic",
    "client_id": "tide3-05-lte",
    "keepalive": 60
  },
  "retry_attempts": 5,
  "retry_delay_seconds": 2.0
}
```

#### `PUT /comms/lte/config`
**Description**: Update LTE MQTT configuration  
**Request Body**: Same as GET response

**Use Case**: Change MQTT broker, topic, credentials

---

#### `GET /comms/lte/status`
**Description**: Get LTE device status  
**Response**:
```json
{
  "status": "connected",
  "last_transmission": "2025-11-25T19:30:00Z",
  "messages_sent": 1523,
  "messages_failed": 3
}
```

#### `POST /comms/lte/test_connection`
**Description**: Test MQTT connection to broker  
**Response**:
```json
{
  "success": true,
  "message": "Connected successfully"
}
```

---

### 🔀 Gateway Routing

#### `GET /gateway/channels`
**Description**: Get all gateway channel routing mappings  
**Response**:
```json
{
  "channel_routing": {
    "aggregated_pico_sensor_data": {
      "target_comm": "lte",
      "fallback_comm": "meshtastic",
      "enabled": true
    },
    "aggregated_sensor_data": {
      "target_comm": "meshtastic",
      "fallback_comm": null,
      "enabled": true
    },
    "aggregated_logs": {
      "target_comm": "meshtastic",
      "fallback_comm": null,
      "enabled": true
    }
  }
}
```

#### `POST /gateway/channels?channel_name={name}`
**Description**: Add a new gateway channel routing  
**Parameters**:
- `channel_name` (query): Channel name to route

**Request Body**:
```json
{
  "target_comm": "lte",
  "fallback_comm": "meshtastic",
  "enabled": true
}
```

**Example**:
```bash
curl -X POST "http://192.168.153.105:8000/gateway/channels?channel_name=my_custom_channel" \
  -H "Content-Type: application/json" \
  -d '{"target_comm": "lte", "fallback_comm": "meshtastic", "enabled": true}'
```

#### `PUT /gateway/channels/{channel_name}`
**Description**: Update an existing gateway channel routing  
**Parameters**:
- `channel_name` (path): Channel name

**Request Body**:
```json
{
  "target_comm": "meshtastic",
  "fallback_comm": null,
  "enabled": true
}
```

**Use Case**: Change which comm device handles a specific data channel

#### `DELETE /gateway/channels/{channel_name}`
**Description**: Delete a gateway channel routing  
**Parameters**:
- `channel_name` (path): Channel name

**Response**:
```json
{
  "message": "Channel routing deleted successfully"
}
```

---

### 💾 Buffer Service

#### `GET /buffer/config`
**Description**: Get buffer service configuration  
**Response**:
```json
{
  "enabled": false,
  "max_age_hours": 48,
  "max_size_mb": 100,
  "cleanup_interval_seconds": 3600,
  "backfill_rate_limit": {
    "enabled": true,
    "messages_per_second": 10,
    "batch_size": 50
  }
}
```

#### `PUT /buffer/config`
**Description**: Update buffer service configuration  
**Request Body**:
```json
{
  "enabled": true,
  "max_age_hours": 96,
  "max_size_mb": 200,
  "cleanup_interval_seconds": 1800,
  "backfill_rate_limit": {
    "enabled": true,
    "messages_per_second": 20,
    "batch_size": 100
  }
}
```

**Use Case**: Enable/disable buffering, adjust retention policies

---

#### `GET /buffer/status`
**Description**: Get buffer service status and statistics  
**Response**:
```json
{
  "total_messages": 1523,
  "untransmitted_messages": 342,
  "transmitted_messages": 1181,
  "db_size_bytes": 2458624,
  "db_size_mb": 2.34,
  "oldest_message_age_hours": 36.5,
  "newest_message_age_seconds": 2.1,
  "last_cleanup_at": "2025-11-25T12:00:00Z",
  "last_backfill_at": "2025-11-25T11:30:00Z"
}
```

**Use Case**: Monitor buffer health, see how much data is stored

#### `POST /buffer/clear`
**Description**: Manually clear all buffered data  
**Response**:
```json
{
  "message": "Buffer clear command sent"
}
```

**⚠️ Warning**: This action is irreversible!

#### `POST /buffer/backfill/{comm_device}?channel={optional}`
**Description**: Manually trigger backfill for a communication device  
**Parameters**:
- `comm_device` (path): Device name (`meshtastic`, `lte`)
- `channel` (query, optional): Specific channel to backfill

**Example**:
```bash
# Backfill all channels for LTE
curl -X POST http://192.168.153.105:8000/buffer/backfill/lte

# Backfill specific channel for Meshtastic
curl -X POST "http://192.168.153.105:8000/buffer/backfill/meshtastic?channel=aggregated_pico_sensor_data"
```

**Response**:
```json
{
  "message": "Backfill triggered for lte",
  "comm_device": "lte",
  "channel": null
}
```

---

## Data Models

### PicoConfig
Controls sensor polling frequency on the Pico.

```typescript
interface PicoConfig {
  polling_interval: number;  // Seconds between sensor reads (default: 2.0)
}
```

**Example Values**:
- `2.0` - Read sensors every 2 seconds (default)
- `5.0` - Read sensors every 5 seconds (battery saving)
- `0.5` - Read sensors every 0.5 seconds (high frequency)

---

### AggregatorConfig
Controls what data the aggregator includes.

```typescript
interface AggregatorConfig {
  include_temp: boolean;      // Include temperature data (default: true)
  include_hum: boolean;       // Include humidity data (default: true)
  extra_notes?: string;       // Optional notes
}
```

---

### ChannelRouting
Defines how a data channel routes to comm devices.

```typescript
interface ChannelRouting {
  target_comm: string;        // Primary comm device (required)
  fallback_comm?: string;     // Backup comm device (optional)
  enabled: boolean;           // Enable/disable routing (default: true)
}
```

**Available Comm Devices**:
- `meshtastic` - Mesh radio (low bandwidth)
- `lte` - LTE modem (high bandwidth)
- `ipradio` - IP radio (disabled by default)

**Available Channels**:
- `aggregated_pico_sensor_data` - Sensor data from Pico
- `aggregated_sensor_data` - General sensor data
- `aggregated_logs` - System logs

---

### BackfillRateLimitConfig
Controls backfill speed for a comm device.

```typescript
interface BackfillRateLimitConfig {
  messages_per_second: number;  // Max messages per second (default: 10)
  batch_size: number;           // Messages per batch (default: 50)
}
```

**Recommended Values**:

| Comm Device | messages_per_second | batch_size | Rationale |
|-------------|---------------------|------------|-----------|
| Meshtastic | 5 | 20 | Low bandwidth, prevent congestion |
| LTE | 50 | 100 | High bandwidth, maximize throughput |
| Satellite | 2 | 10 | Very limited bandwidth |

---

### CommDeviceConfig
Complete configuration for a communication device.

```typescript
interface CommDeviceConfig {
  enabled: boolean;                              // Enable/disable device
  transmission_interval_seconds: number;         // How often to transmit
  aggregation_mode: "min_max_avg" | "batch" | "none";  // Aggregation type
  max_payload_bytes: number;                     // Max message size
  retry_attempts: number;                        // Retry count (default: 3)
  retry_delay_seconds: number;                   // Retry delay (default: 5.0)
  backfill_rate_limit?: BackfillRateLimitConfig; // Optional: per-device backfill
}
```

**Aggregation Modes**:
- `min_max_avg` - Calculate min/max/avg for numeric fields (best for low bandwidth)
- `batch` - Send array of recent messages (best for high bandwidth)
- `none` - Send most recent message only

---

### LTEConfig
LTE-specific configuration with MQTT settings.

```typescript
interface MQTTConfig {
  host: string;           // MQTT broker host
  port: number;           // MQTT broker port (default: 1883)
  topic: string;          // MQTT topic to publish to
  qos: number;            // QoS level (0, 1, or 2)
  username?: string;      // MQTT username
  password?: string;      // MQTT password
  client_id: string;      // MQTT client ID
  keepalive: number;      // Keepalive interval (default: 60)
}

interface LTEConfig {
  enabled: boolean;
  transmission_interval_seconds: number;
  aggregation_mode: string;
  max_payload_bytes: number;
  mqtt: MQTTConfig;
  retry_attempts: number;
  retry_delay_seconds: number;
}
```

---

### BufferConfig
Buffer service configuration.

```typescript
interface BackfillRateLimit {
  enabled: boolean;           // Enable rate limiting (default: true)
  messages_per_second: number;  // Max messages per second (default: 10)
  batch_size: number;         // Messages per batch (default: 50)
}

interface BufferConfig {
  enabled: boolean;                    // Enable/disable buffer (default: false)
  max_age_hours: number;               // Max message age (default: 48)
  max_size_mb: number;                 // Max database size (default: 100)
  cleanup_interval_seconds: number;    // Cleanup frequency (default: 3600)
  backfill_rate_limit: BackfillRateLimit;  // Global backfill rate
}
```

---

### CommDeviceStatus
Status information for a comm device.

```typescript
interface CommDeviceStatus {
  device_name: string;
  status: "connected" | "disconnected" | "error" | "initializing";
  last_transmission?: string;  // ISO 8601 timestamp
  last_error?: string;
  messages_sent: number;
  messages_failed: number;
}
```

---

## Common Use Cases

### 1. Build a Sensor Control Dashboard

**Goal**: Create a UI to control sensor polling frequency

```javascript
// Get current polling interval
const response = await fetch('http://192.168.153.105:8000/pico/config');
const config = await response.json();
console.log(`Current interval: ${config.polling_interval}s`);

// Update polling interval
await fetch('http://192.168.153.105:8000/pico/config', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ polling_interval: 5.0 })
});
```

**UI Components**:
- Slider for polling interval (0.5s - 60s)
- Current value display
- Apply button
- Status indicator

---

### 2. Build a Comm Device Manager

**Goal**: Create a UI to manage all communication devices

```javascript
// Get all comm devices
const response = await fetch('http://192.168.153.105:8000/comms');
const devices = await response.json();

// Display each device with status
for (const [name, config] of Object.entries(devices)) {
  const statusResponse = await fetch(`http://192.168.153.105:8000/comms/${name}/status`);
  const status = await statusResponse.json();
  
  console.log(`${name}: ${status.status} (${status.messages_sent} sent, ${status.messages_failed} failed)`);
}

// Update a device
await fetch('http://192.168.153.105:8000/comms/lte', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    enabled: true,
    transmission_interval_seconds: 30,
    aggregation_mode: 'batch',
    max_payload_bytes: 10485760,
    retry_attempts: 5,
    retry_delay_seconds: 2
  })
});
```

**UI Components**:
- List of devices with status indicators
- Enable/disable toggles
- Transmission interval sliders
- Aggregation mode dropdowns
- Backfill rate controls
- Status cards (messages sent/failed, last transmission)

---

### 3. Build a Routing Configuration UI

**Goal**: Create a UI to manage channel-to-comm routing

```javascript
// Get all routing rules
const response = await fetch('http://192.168.153.105:8000/gateway/channels');
const { channel_routing } = await response.json();

// Display routing table
for (const [channel, routing] of Object.entries(channel_routing)) {
  console.log(`${channel} → ${routing.target_comm} (fallback: ${routing.fallback_comm || 'none'})`);
}

// Update a routing rule
await fetch('http://192.168.153.105:8000/gateway/channels/aggregated_pico_sensor_data', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    target_comm: 'lte',
    fallback_comm: 'meshtastic',
    enabled: true
  })
});

// Add a new routing rule
await fetch('http://192.168.153.105:8000/gateway/channels?channel_name=my_custom_channel', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    target_comm: 'meshtastic',
    fallback_comm: null,
    enabled: true
  })
});
```

**UI Components**:
- Routing table showing channel → comm mappings
- Dropdowns for target/fallback comm devices
- Add/edit/delete buttons
- Enable/disable toggles
- Visual flow diagram

---

### 4. Build a Buffer Management UI

**Goal**: Create a UI to monitor and control the buffer

```javascript
// Get buffer configuration
const configResponse = await fetch('http://192.168.153.105:8000/buffer/config');
const config = await configResponse.json();

// Get buffer status
const statusResponse = await fetch('http://192.168.153.105:8000/buffer/status');
const status = await statusResponse.json();

console.log(`Buffer: ${config.enabled ? 'Enabled' : 'Disabled'}`);
console.log(`Messages: ${status.untransmitted_messages} untransmitted, ${status.transmitted_messages} transmitted`);
console.log(`Database: ${status.db_size_mb} MB / ${config.max_size_mb} MB`);

// Enable buffer and update settings
await fetch('http://192.168.153.105:8000/buffer/config', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    enabled: true,
    max_age_hours: 96,
    max_size_mb: 200,
    cleanup_interval_seconds: 1800,
    backfill_rate_limit: {
      enabled: true,
      messages_per_second: 20,
      batch_size: 100
    }
  })
});

// Manually trigger backfill
await fetch('http://192.168.153.105:8000/buffer/backfill/lte', {
  method: 'POST'
});

// Clear buffer (with confirmation!)
if (confirm('Are you sure you want to clear all buffered data?')) {
  await fetch('http://192.168.153.105:8000/buffer/clear', {
    method: 'POST'
  });
}
```

**UI Components**:
- Enable/disable toggle
- Retention policy controls (age, size)
- Status cards (messages, database size)
- Progress bars (database usage)
- Backfill buttons per comm device
- Clear buffer button (with confirmation)

---

### 5. Build a Real-Time Monitoring Dashboard

**Goal**: Create a dashboard showing system health

```javascript
// Poll for updates every 5 seconds
setInterval(async () => {
  // Get system status
  const statusResponse = await fetch('http://192.168.153.105:8000/status');
  const status = await statusResponse.json();
  
  // Get all comm device statuses
  const devices = ['meshtastic', 'lte'];
  const deviceStatuses = await Promise.all(
    devices.map(async (device) => {
      const response = await fetch(`http://192.168.153.105:8000/comms/${device}/status`);
      return { device, ...(await response.json()) };
    })
  );
  
  // Get buffer status
  const bufferResponse = await fetch('http://192.168.153.105:8000/buffer/status');
  const bufferStatus = await bufferResponse.json();
  
  // Update UI
  updateDashboard({
    valkey: status.valkey_connected,
    devices: deviceStatuses,
    buffer: bufferStatus
  });
}, 5000);
```

**UI Components**:
- System status indicator (Valkey connection)
- Comm device status cards (connected/disconnected, messages sent/failed)
- Buffer status card (messages, database size)
- Version information
- Last update timestamp

---

### 6. Build an LTE Configuration UI

**Goal**: Create a UI specifically for LTE MQTT settings

```javascript
// Get LTE configuration
const response = await fetch('http://192.168.153.105:8000/comms/lte/config');
const config = await response.json();

// Update MQTT settings
await fetch('http://192.168.153.105:8000/comms/lte/config', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    ...config,
    mqtt: {
      host: '10.10.0.10',
      port: 1883,
      topic: 'buoy/sensor_data',
      qos: 1,
      username: 'buoy_user',
      password: 'secure_password',
      client_id: 'tide3-05-lte',
      keepalive: 60
    }
  })
});

// Test connection
const testResponse = await fetch('http://192.168.153.105:8000/comms/lte/test_connection', {
  method: 'POST'
});
const testResult = await testResponse.json();

if (testResult.success) {
  alert('LTE connection successful!');
} else {
  alert(`Connection failed: ${testResult.message}`);
}
```

**UI Components**:
- MQTT broker settings (host, port, topic)
- Authentication fields (username, password)
- QoS selector
- Test connection button
- Connection status indicator

---

## Frontend Integration Guide

### React Example

```jsx
import React, { useState, useEffect } from 'react';

const API_BASE = 'http://192.168.153.105:8000';

function SensorControl() {
  const [pollingInterval, setPollingInterval] = useState(2.0);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    // Load current config
    fetch(`${API_BASE}/pico/config`)
      .then(res => res.json())
      .then(data => setPollingInterval(data.polling_interval));
  }, []);

  const handleUpdate = async () => {
    setLoading(true);
    try {
      await fetch(`${API_BASE}/pico/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ polling_interval: pollingInterval })
      });
      alert('Configuration updated!');
    } catch (error) {
      alert(`Error: ${error.message}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <h2>Sensor Polling Control</h2>
      <label>
        Polling Interval (seconds):
        <input
          type="number"
          value={pollingInterval}
          onChange={(e) => setPollingInterval(parseFloat(e.target.value))}
          min="0.5"
          max="60"
          step="0.5"
        />
      </label>
      <button onClick={handleUpdate} disabled={loading}>
        {loading ? 'Updating...' : 'Update'}
      </button>
    </div>
  );
}

export default SensorControl;
```

### Vue.js Example

```vue
<template>
  <div>
    <h2>Communication Devices</h2>
    <div v-for="(device, name) in devices" :key="name">
      <h3>{{ name }}</h3>
      <p>Status: {{ deviceStatuses[name]?.status || 'Unknown' }}</p>
      <p>Messages Sent: {{ deviceStatuses[name]?.messages_sent || 0 }}</p>
      <label>
        Transmission Interval (seconds):
        <input
          type="number"
          v-model.number="device.transmission_interval_seconds"
          @change="updateDevice(name)"
        />
      </label>
    </div>
  </div>
</template>

<script>
export default {
  data() {
    return {
      devices: {},
      deviceStatuses: {}
    };
  },
  mounted() {
    this.loadDevices();
    this.loadStatuses();
    // Poll for status updates every 5 seconds
    setInterval(this.loadStatuses, 5000);
  },
  methods: {
    async loadDevices() {
      const response = await fetch('http://192.168.153.105:8000/comms');
      this.devices = await response.json();
    },
    async loadStatuses() {
      for (const name of Object.keys(this.devices)) {
        const response = await fetch(`http://192.168.153.105:8000/comms/${name}/status`);
        this.deviceStatuses[name] = await response.json();
      }
    },
    async updateDevice(name) {
      await fetch(`http://192.168.153.105:8000/comms/${name}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(this.devices[name])
      });
      alert(`${name} updated!`);
    }
  }
};
</script>
```

### Vanilla JavaScript Example

```html
<!DOCTYPE html>
<html>
<head>
  <title>Tide Vibe Control Panel</title>
</head>
<body>
  <h1>Tide Vibe Control Panel</h1>
  
  <div id="status"></div>
  <div id="devices"></div>
  
  <script>
    const API_BASE = 'http://192.168.153.105:8000';
    
    // Load system status
    async function loadStatus() {
      const response = await fetch(`${API_BASE}/status`);
      const status = await response.json();
      document.getElementById('status').innerHTML = `
        <h2>System Status</h2>
        <p>Valkey: ${status.valkey_connected ? '✅ Connected' : '❌ Disconnected'}</p>
      `;
    }
    
    // Load comm devices
    async function loadDevices() {
      const response = await fetch(`${API_BASE}/comms`);
      const devices = await response.json();
      
      let html = '<h2>Communication Devices</h2>';
      for (const [name, config] of Object.entries(devices)) {
        const statusResponse = await fetch(`${API_BASE}/comms/${name}/status`);
        const status = await statusResponse.json();
        
        html += `
          <div>
            <h3>${name}</h3>
            <p>Status: ${status.status}</p>
            <p>Enabled: ${config.enabled ? 'Yes' : 'No'}</p>
            <p>Transmission Interval: ${config.transmission_interval_seconds}s</p>
            <p>Messages Sent: ${status.messages_sent}</p>
            <p>Messages Failed: ${status.messages_failed}</p>
          </div>
        `;
      }
      
      document.getElementById('devices').innerHTML = html;
    }
    
    // Initialize
    loadStatus();
    loadDevices();
    
    // Poll for updates every 10 seconds
    setInterval(() => {
      loadStatus();
      loadDevices();
    }, 10000);
  </script>
</body>
</html>
```

---

## Error Handling

### HTTP Status Codes

| Code | Meaning | When It Happens |
|------|---------|-----------------|
| `200` | OK | Request successful |
| `404` | Not Found | Resource doesn't exist (e.g., invalid device name) |
| `422` | Validation Error | Invalid request body (e.g., wrong data type) |
| `500` | Internal Server Error | Server-side error (e.g., file I/O error) |
| `503` | Service Unavailable | Valkey connection lost |

### Error Response Format

```json
{
  "detail": "Error message here"
}
```

### Validation Error Format (422)

```json
{
  "detail": [
    {
      "loc": ["body", "polling_interval"],
      "msg": "value is not a valid float",
      "type": "type_error.float"
    }
  ]
}
```

### Example Error Handling

```javascript
async function updatePicoConfig(pollingInterval) {
  try {
    const response = await fetch('http://192.168.153.105:8000/pico/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ polling_interval: pollingInterval })
    });
    
    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.detail || 'Unknown error');
    }
    
    return await response.json();
  } catch (error) {
    console.error('Failed to update config:', error);
    alert(`Error: ${error.message}`);
  }
}
```

---

## Testing Examples

### Using curl

```bash
# GET request
curl http://192.168.153.105:8000/pico/config

# POST request
curl -X POST http://192.168.153.105:8000/pico/config \
  -H "Content-Type: application/json" \
  -d '{"polling_interval": 5.0}'

# PUT request
curl -X PUT http://192.168.153.105:8000/comms/lte \
  -H "Content-Type: application/json" \
  -d '{
    "enabled": true,
    "transmission_interval_seconds": 30,
    "aggregation_mode": "batch",
    "max_payload_bytes": 10485760
  }'

# DELETE request
curl -X DELETE http://192.168.153.105:8000/gateway/channels/my_custom_channel
```

### Using Python requests

```python
import requests

API_BASE = 'http://192.168.153.105:8000'

# GET request
response = requests.get(f'{API_BASE}/pico/config')
config = response.json()
print(f"Current polling interval: {config['polling_interval']}s")

# POST request
response = requests.post(
    f'{API_BASE}/pico/config',
    json={'polling_interval': 5.0}
)
print(response.json())

# PUT request
response = requests.put(
    f'{API_BASE}/comms/lte',
    json={
        'enabled': True,
        'transmission_interval_seconds': 30,
        'aggregation_mode': 'batch',
        'max_payload_bytes': 10485760,
        'retry_attempts': 5,
        'retry_delay_seconds': 2
    }
)
print(response.json())

# GET with error handling
try:
    response = requests.get(f'{API_BASE}/comms/invalid_device')
    response.raise_for_status()
except requests.exceptions.HTTPError as e:
    print(f"Error: {e}")
```

### Using JavaScript fetch

```javascript
// GET request
fetch('http://192.168.153.105:8000/pico/config')
  .then(response => response.json())
  .then(data => console.log(data));

// POST request
fetch('http://192.168.153.105:8000/pico/config', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ polling_interval: 5.0 })
})
  .then(response => response.json())
  .then(data => console.log(data));

// PUT request with error handling
fetch('http://192.168.153.105:8000/comms/lte', {
  method: 'PUT',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    enabled: true,
    transmission_interval_seconds: 30,
    aggregation_mode: 'batch',
    max_payload_bytes: 10485760
  })
})
  .then(response => {
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    return response.json();
  })
  .then(data => console.log(data))
  .catch(error => console.error('Error:', error));
```

---

## OpenAPI Specification

### Accessing the Spec

The complete OpenAPI 3.0 specification is available at:
```
http://192.168.153.105:8000/openapi.json
```

### Using with Code Generators

You can use the OpenAPI spec to automatically generate client libraries:

**TypeScript/JavaScript**:
```bash
npx @openapitools/openapi-generator-cli generate \
  -i http://192.168.153.105:8000/openapi.json \
  -g typescript-fetch \
  -o ./src/api
```

**Python**:
```bash
openapi-generator-cli generate \
  -i http://192.168.153.105:8000/openapi.json \
  -g python \
  -o ./tide_vibe_client
```

**Other Languages**: OpenAPI Generator supports 50+ languages including Java, C#, Go, Rust, etc.

### Interactive Documentation

FastAPI provides two built-in documentation interfaces:

**Swagger UI** (recommended for testing):
```
http://192.168.153.105:8000/docs
```
- Interactive API explorer
- Try out endpoints directly in browser
- See request/response examples

**ReDoc** (recommended for reading):
```
http://192.168.153.105:8000/redoc
```
- Clean, readable documentation
- Better for understanding API structure
- Printable format

---

## Best Practices

### 1. Polling Intervals

**For real-time monitoring**, poll status endpoints every 5-10 seconds:
```javascript
setInterval(async () => {
  const status = await fetch('http://192.168.153.105:8000/buffer/status')
    .then(r => r.json());
  updateUI(status);
}, 5000);
```

**Don't poll too frequently** - it wastes resources and doesn't provide value.

### 2. Configuration Updates

**Always validate** before sending:
```javascript
function validatePollingInterval(value) {
  if (value < 0.5 || value > 60) {
    throw new Error('Polling interval must be between 0.5 and 60 seconds');
  }
  return value;
}
```

**Provide feedback** to users:
```javascript
async function updateConfig(config) {
  showLoadingSpinner();
  try {
    await fetch(url, { method: 'POST', body: JSON.stringify(config) });
    showSuccessMessage('Configuration updated!');
  } catch (error) {
    showErrorMessage(`Failed: ${error.message}`);
  } finally {
    hideLoadingSpinner();
  }
}
```

### 3. Error Handling

**Always handle errors gracefully**:
```javascript
try {
  const response = await fetch(url);
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.detail || 'Unknown error');
  }
  return await response.json();
} catch (error) {
  console.error('API error:', error);
  // Show user-friendly message
  showError('Unable to connect to system. Please try again.');
}
```

### 4. CORS Considerations

If building a frontend on a different domain, you may need to handle CORS. The API currently doesn't have CORS enabled, so your frontend must be:
- Served from the same origin (`192.168.153.105`)
- Or use a proxy
- Or request CORS headers be added to the API

### 5. Security

**Never expose the API to the public internet** without authentication. It's designed for internal network use only.

**If you need remote access**:
- Use a VPN
- Add authentication middleware
- Use HTTPS with valid certificates

---

## Summary

This FastAPI provides complete control over:
- **Sensors**: Polling frequency
- **Communication**: Device configuration, transmission intervals, backfill rates
- **Routing**: Channel-to-comm mappings with failover
- **Buffer**: Data retention and backfill management
- **Monitoring**: Real-time status for all components

**Next Steps**:
1. Explore the interactive docs at `http://192.168.153.105:8000/docs`
2. Test endpoints with curl or Postman
3. Build your frontend using the examples above
4. Use the OpenAPI spec for code generation

**Need Help?**
- Check the interactive docs for live examples
- Review the data models section for field descriptions
- Look at the common use cases for implementation patterns

---

**Document Version**: 1.0  
**Last Updated**: 2025-11-25  
**API Version**: 2.1.1

