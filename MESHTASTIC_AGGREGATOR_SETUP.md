# Meshtastic Aggregator Setup Guide

## Overview

The meshtastic-aggregator is a central service that collects mesh network data from multiple distributed Meshtastic API sources. This allows you to manage many remote meshtastic-api containers from a single web interface.

## Architecture

```
Multiple Meshtastic API Sources
    ↓ (HTTP POST)
    ↓ (Push nodes, messages, stats)
    ↓
[Meshtastic Aggregator Service]
    ↑ (HTTP GET)
    ↑ (Pull aggregated data)
    ↑
[Web App]
    ↓
[User Interface]
```

## Components

### 1. Meshtastic Aggregator Service (`meshtastic-aggregator/`)

- **Port**: 8002 (inside container), 8002 (exposed)
- **Purpose**: Central hub for collecting and serving mesh data
- **Storage**: In-memory (no database required yet)
- **Data Retention**: Most recent data per node/source

### 2. Server Proxy Routes (`server/routes/aggregator.ts`)

- Provides `/api/aggregator/*` endpoints
- Proxies requests from web app to aggregator service
- Handles connection errors gracefully

### 3. Web Interface Page (`client/pages/MeshtasticAggregator.tsx`)

- Displays all nodes from all sources
- Shows source metadata (which meshtastic-api container data came from)
- Allows filtering by source and searching
- Real-time updates (refreshes every 10 seconds)
- Displays:
  - SNR, RSSI, Battery levels
  - GPS positions
  - Source tracking (which container the data came from)
  - Last received timestamp

## API Endpoints

### Push Endpoints (Meshtastic API sources push to here)

```
POST /api/push/nodes
POST /api/push/messages
POST /api/push/stats
```

### Pull Endpoints (Web app pulls from here)

```
GET /api/sources                          # List all sources
GET /api/aggregated/nodes                 # All nodes from all sources
GET /api/aggregated/nodes/:nodeId         # Specific node (multi-variant)
GET /api/aggregated/messages              # All messages
GET /api/aggregated/stats                 # All network stats
GET /api/source/:sourceId/nodes           # Nodes from one source
GET /api/source/:sourceId/messages        # Messages from one source
GET /api/aggregated/stats/:sourceId       # Stats from one source
```

## Running the System

### Option 1: Docker Compose (Recommended)

```bash
# Navigate to project root
cd /path/to/project

# Start all services (including aggregator)
docker-compose up

# The aggregator will be available at:
# - Inside Docker: http://meshtastic-aggregator:8002
# - From host: http://localhost:8002
```

### Option 2: Local Development

```bash
# Terminal 1: Start aggregator
cd meshtastic-aggregator
npm install
npm run dev

# Terminal 2: Start main app
npm run dev
```

## Configuration

### Environment Variables

Set in `.env.local` or docker-compose environment:

```bash
# Main app should know where aggregator is
MESHTASTIC_AGGREGATOR_URL=http://meshtastic-aggregator:8002

# For local testing without Docker
MESHTASTIC_AGGREGATOR_URL=http://localhost:8002
```

## How Meshtastic API Sources Push Data

### Example: Pushing nodes from a source

```bash
curl -X POST http://localhost:8002/api/push/nodes \
  -H "Content-Type: application/json" \
  -d '{
    "sourceId": "office-site",
    "sourceUrl": "http://192.168.1.100:8000",
    "nodes": [
      {
        "id": "^f1d3c0a4",
        "user": {
          "longName": "Office Repeater",
          "shortName": "OFF"
        },
        "position": {
          "latitude": 40.7128,
          "longitude": -74.0060,
          "altitude": 100
        },
        "snr": 9.5,
        "rssi": -92,
        "battery": 87
      }
    ]
  }'
```

### Example: Pushing messages

```bash
curl -X POST http://localhost:8002/api/push/messages \
  -H "Content-Type: application/json" \
  -d '{
    "sourceId": "office-site",
    "sourceUrl": "http://192.168.1.100:8000",
    "messages": [
      {
        "id": "msg-001",
        "from": "^f1d3c0a4",
        "to": "^ffffffff",
        "hopLimit": 3,
        "time": "2024-10-26T13:39:40Z"
      }
    ]
  }'
```

## Web Interface Navigation

1. Click "Mesh Aggregator" in the left sidebar
2. View all nodes from all sources
3. Click on a source card to filter by that source
4. Search for nodes by name or ID
5. View detailed metrics (SNR, RSSI, battery, position) for each node

## Source Metadata

Each piece of data includes:
- `sourceId`: Unique identifier for the meshtastic-api source
- `sourceUrl`: URL of the meshtastic-api container
- `receivedAt`: Timestamp when data was received by aggregator

This allows you to:
- See which nodes are reachable from which sources
- Compare signal strength between different receivers
- Track network coverage across multiple sites

## Multi-Source Scenario Example

```
Site A (Houston office)
├─ meshtastic-api at 192.168.1.100:8000
└─ Can see nodes: A1, A2, A3 (with specific SNR/RSSI)

Site B (Remote warehouse)
├─ meshtastic-api at 192.168.2.100:8000
└─ Can see nodes: A1, B1, B2 (with different SNR/RSSI)

Web App pulls from Aggregator:
┌─ Node A1 (from Site A): SNR=8.5dB, RSSI=-95dBm
└─ Node A1 (from Site B): SNR=6.2dB, RSSI=-105dBm
  → Shows coverage from multiple angles
```

## Database Integration (Future)

Currently using in-memory storage. To add persistence:

1. Add database client (MongoDB, PostgreSQL, etc.)
2. Modify `meshtastic-aggregator/src/index.js` to use database
3. Add cleanup jobs for old data
4. Configure connection string

## Troubleshooting

### "Aggregator unreachable" error

1. Check if aggregator container is running: `docker ps | grep aggregator`
2. Verify port 8002 is accessible: `curl http://localhost:8002/api/health`
3. Check firewall rules between containers

### No nodes appearing

1. Ensure meshtastic-api sources are pushing data
2. Check aggregator logs: `docker logs meshtastic-aggregator`
3. Verify POST requests are hitting the correct endpoints

### Wrong source showing

1. Confirm `sourceId` in push requests is unique per source
2. Check `sourceUrl` is accessible by the source containers
3. Review aggregator logs for push errors

## Next Steps

1. Set up multiple meshtastic-api containers at different sites
2. Configure each to push to the aggregator
3. Use the web interface to monitor network health
4. Add database persistence when needed
5. Implement WebSocket support for real-time updates
