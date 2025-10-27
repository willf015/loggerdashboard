# Meshtastic Push Configuration Guide

## Overview

The meshtastic aggregator can operate in two modes:

1. **Pull Mode** (Legacy): The aggregator pulls data from meshtastic-api instances
2. **Push Mode**: meshtastic-api instances push data to the aggregator

This guide covers the **Push Mode** configuration, which prevents data conflicts and is the recommended approach for multi-source aggregation.

## Current Configuration

### Local Setup (Docker)

**Local meshtastic-api** (`meshtastic-api/`):
- Pushes to remote aggregator at `http://10.10.0.31:8002`
- Source ID: **Auto-detected from device longName** (e.g., "TIDE HH2")
- Falls back to `MESHTASTIC_SOURCE_ID` if device name cannot be detected
- Push Interval: 30 seconds
- Configuration in `meshtastic-api/.env`:
  ```
  MESHTASTIC_AGGREGATOR_URL=http://10.10.0.31:8002
  # Source ID can be explicitly set, but device longName takes priority if available
  MESHTASTIC_SOURCE_ID=local-api
  MESHTASTIC_API_URL=http://meshtastic-api:8000
  MESHTASTIC_PUSH_INTERVAL=30
  ```
- Example: If the connected device has longName "TIDE HH2", data will be pushed with sourceId="TIDE HH2"

**Local meshtastic-aggregator** (Docker):
- Operating in **Push-Only Mode** (ENABLE_PULL=false)
- Does NOT pull from any sources
- Only receives data via POST endpoints: `/api/push/nodes`, `/api/push/messages`, `/api/push/stats`
- Configuration in `docker-compose.yml`:
  ```yaml
  environment:
    - PORT=8002
    - LOCAL_MESHTASTIC_URL=http://meshtastic-api:8000
    - SYNC_INTERVAL_MS=30000
    - ENABLE_PULL=false
  ```

### Remote Setup (VPN)

The remote meshtastic-api instance running on the VPN (connected to "TIDE HH4") should be configured:

**Configuration for Remote meshtastic-api (TIDE HH4)**:
```env
# Push to the remote aggregator on the same VPN
MESHTASTIC_AGGREGATOR_URL=http://10.10.0.31:8002

# The device's longName will be auto-detected and used as sourceId
# So "TIDE HH4" will appear in the aggregator
# (MESHTASTIC_SOURCE_ID is a fallback only if device name cannot be detected)
MESHTASTIC_SOURCE_ID=TIDE HH4

# The URL where this meshtastic-api is accessible
MESHTASTIC_API_URL=http://10.10.0.31:8000

# Push interval in seconds
MESHTASTIC_PUSH_INTERVAL=30
```

**Result**: When this instance connects to the "TIDE HH4" device, the aggregator will display data from the "TIDE HH4" source.

## Data Flow

### Push Mechanism
```
Local meshtastic-api (connected to TIDE HH2)
    ↓ Auto-detected sourceId: "TIDE HH2"
    ↓ (POST /api/push/nodes)
    ↓ (POST /api/push/messages)
    ↓ (POST /api/push/stats)
    ↓
Remote meshtastic-aggregator (10.10.0.31:8002)
    ↓
Stores data with sourceId='TIDE HH2'

Remote meshtastic-api (connected to TIDE HH4)
    ↓ Auto-detected sourceId: "TIDE HH4"
    ↓ (POST /api/push/nodes)
    ↓ (POST /api/push/messages)
    ↓ (POST /api/push/stats)
    ↓
Remote meshtastic-aggregator (10.10.0.31:8002)
    ↓
Stores data with sourceId='TIDE HH4'
```

The aggregator maintains separate data stores for each device, so data from different units won't conflict. In the UI, you'll see cards for "TIDE HH2" and "TIDE HH4" instead of generic IDs.

## API Endpoints

### Push Endpoints (POST)
- `POST /api/push/nodes` - Push node data
- `POST /api/push/messages` - Push message data
- `POST /api/push/stats` - Push network statistics

### Aggregation Endpoints (GET)
- `GET /api/sources` - List all active sources
- `GET /api/aggregated/nodes` - Get nodes from all sources
- `GET /api/aggregated/messages` - Get messages from all sources
- `GET /api/aggregated/stats` - Get stats from all sources
- `GET /api/source/:sourceId/nodes` - Get nodes from specific source
- `GET /api/source/:sourceId/messages` - Get messages from specific source

## Debugging

### Check if data is being pushed
Monitor the logs of the meshtastic-api instance:
```
🚀 Meshtastic API Service Starting
   Push Configuration:
   - Aggregator URL: http://10.10.0.31:8002
   - Source ID: local-api (or device longName)
   - API URL: http://meshtastic-api:8000
   - Push Interval: 30s
   Note: Device longName will be auto-detected and used as source ID

Device name detected: TIDE HH2

⏱️ Push cycle triggered at YYYY-MM-DD HH:MM:SS
  ✅ Pushed X nodes to http://10.10.0.31:8002/api/push/nodes
     Source: TIDE HH2
  ✅ Pushed network stats to http://10.10.0.31:8002/api/push/stats
     Nodes: X, with position: Y, avg SNR: Z
```

### Check if aggregator is receiving data
Query the aggregator's sources endpoint:
```bash
curl http://10.10.0.31:8002/api/sources
```

Expected response (showing device names as sources):
```json
{
  "sources": [
    {
      "sourceId": "TIDE HH2",
      "sourceUrl": "http://meshtastic-api:8000",
      "lastUpdate": 1234567890,
      "nodeCount": 7,
      "messageCount": 42,
      "hasNetworkStats": true
    },
    {
      "sourceId": "TIDE HH4",
      "sourceUrl": "http://10.10.0.31:8000",
      "lastUpdate": 1234567890,
      "nodeCount": 5,
      "messageCount": 18,
      "hasNetworkStats": true
    }
  ],
  "count": 2
}
```

Note: The `sourceId` values are now the device longNames ("TIDE HH2", "TIDE HH4") instead of generic names.

### Common Issues

**Issue**: Data appears under "local-api" instead of device name (e.g., "TIDE HH2")
- **Cause**: Device name couldn't be auto-detected from meshtastic interface
- **Fix**: Check meshtastic logs, ensure device is properly connected and has a longName set
- **Fallback**: If device name can't be detected, explicitly set `MESHTASTIC_SOURCE_ID` to the device name

**Issue**: Only data from one source appears
- **Cause**: Remote meshtastic-api not pushing, or using same sourceId as local instance
- **Fix**: Ensure remote instance is running and connected to a different device (different longName)

**Issue**: Data appearing but not updating
- **Cause**: Push failing due to network connectivity
- **Fix**: Check logs for connection errors, verify `MESHTASTIC_AGGREGATOR_URL` is correct and reachable

**Issue**: Data disappearing after a few seconds
- **Cause**: Pull mechanism is overwriting push data
- **Fix**: Ensure `ENABLE_PULL=false` in aggregator environment

## Configuration Steps

### For Remote meshtastic-api on VPN (TIDE HH4)

1. Locate the meshtastic-api configuration file (`.env` or equivalent)
2. Update these environment variables:
   ```env
   MESHTASTIC_AGGREGATOR_URL=http://10.10.0.31:8002
   # Device longName will be auto-detected, so MESHTASTIC_SOURCE_ID is a fallback
   MESHTASTIC_SOURCE_ID=TIDE HH4
   MESHTASTIC_API_URL=http://10.10.0.31:8000
   MESHTASTIC_PUSH_INTERVAL=30
   ```
3. Restart the meshtastic-api service
4. Check logs for the line: `Device name detected: TIDE HH4`
5. Verify data appears in aggregator under "TIDE HH4" source

### For Remote meshtastic-aggregator on VPN

1. Ensure environment variable `ENABLE_PULL=false` is set
2. The aggregator will operate in push-only mode
3. Monitor incoming push requests via logs

## Environment Variables Reference

### meshtastic-api

| Variable | Default | Description |
|----------|---------|-------------|
| `MESHTASTIC_AGGREGATOR_URL` | `http://10.10.0.31:8002` | Where to push data |
| `MESHTASTIC_SOURCE_ID` | `local-api` | Fallback source ID (device longName takes priority) |
| `MESHTASTIC_API_URL` | `http://meshtastic-api:8000` | This instance's URL |
| `MESHTASTIC_PUSH_INTERVAL` | `30` | Push frequency in seconds |

**Note**: The actual `sourceId` used for pushing is the device's `longName` (e.g., "TIDE HH2", "TIDE HH4"). If the device name cannot be detected, `MESHTASTIC_SOURCE_ID` is used as a fallback.

### meshtastic-aggregator

| Variable | Default | Description |
|----------|---------|-------------|
| `ENABLE_PULL` | `true` | Enable pulling (set to `false` for push-only) |
| `LOCAL_MESHTASTIC_URL` | `http://localhost:8001` | URL to pull from (if ENABLE_PULL=true) |
| `SYNC_INTERVAL_MS` | `30000` | Pull frequency in ms (if ENABLE_PULL=true) |
| `PORT` | `8002` | Port to listen on |
