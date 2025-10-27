# Meshtastic Aggregator

A central service that aggregates mesh data from multiple distributed Meshtastic API sources.

## Architecture

- **Multiple Sources**: Receives data pushes from multiple `meshtastic-api` containers across different systems
- **Central Hub**: Aggregates all mesh network data in one place
- **Source Tracking**: Keeps metadata about which source each piece of data came from
- **In-Memory Store**: Temporary storage (no database required for now)
- **Pull-Based API**: Web app pulls aggregated data from this service

## How It Works

### Data Flow (Pull-Based Architecture)

1. **Aggregator periodically pulls** data from configured meshtastic-api sources
2. **Aggregator stores data** in memory with source metadata
3. **Web app pulls aggregated data** via HTTP GET requests
4. **Source Selection**: Users can view data from all sources or filter by specific source

### Synchronization

The aggregator uses a **pull-based approach** for better scalability:

- Aggregator is configured with source URLs (environment or API)
- Every 30 seconds (configurable), the aggregator pulls from all sources
- Data is merged and enriched with source metadata
- No dependency on sources knowing about the aggregator
- Works with both local and remote meshtastic-api containers

### Multi-Source Setup Example

```
Multiple Meshtastic API Instances
    ↓ (Pull every 30s)
    ↓ (Sites: Houston, Denver, Seattle)
    ↓
[Aggregator] Merges all data
    ↑ (Pull when needed)
    ↑
[Web App] Displays unified view
```

### Example Data Push

```bash
# Push nodes from a source
curl -X POST http://localhost:8002/api/push/nodes \
  -H "Content-Type: application/json" \
  -d '{
    "sourceId": "site-1",
    "sourceUrl": "http://site-1:8000",
    "nodes": [
      {
        "id": "node-123",
        "user": { "longName": "Device A" },
        "position": { "latitude": 37.7749, "longitude": -122.4194 },
        "snr": 8.5,
        "rssi": -95,
        "battery": 85
      }
    ]
  }'
```

## API Endpoints

### Push Endpoints (Sources push data here)

- `POST /api/push/nodes` - Push node data
- `POST /api/push/messages` - Push message/hop data
- `POST /api/push/stats` - Push network statistics

### Pull Endpoints (Web app pulls data here)

- `GET /api/sources` - List all sources
- `GET /api/aggregated/nodes` - Get all nodes from all sources
- `GET /api/aggregated/nodes/:nodeId` - Get specific node (shows all variants from different sources)
- `GET /api/aggregated/messages` - Get all messages
- `GET /api/aggregated/stats` - Get network stats from all sources
- `GET /api/source/:sourceId/nodes` - Get nodes from specific source
- `GET /api/source/:sourceId/messages` - Get messages from specific source
- `GET /api/source/:sourceId/stats` - Get stats from specific source

## Running

### Local Development

```bash
npm install
npm run dev
```

### Docker

```bash
docker build -t meshtastic-aggregator .
docker run -p 8002:8002 meshtastic-aggregator
```

### Docker Compose

```bash
docker-compose up
```

## Configuration

Set environment variables:

- `PORT` - Server port (default: 8002)

## Integration with Web App

The web app connects to the aggregator through server proxy endpoints:

- `/api/aggregator/sources`
- `/api/aggregator/nodes`
- `/api/aggregator/messages`
- `/api/aggregator/stats`

Set `MESHTASTIC_AGGREGATOR_URL` environment variable in the main app to point to the aggregator:

```bash
MESHTASTIC_AGGREGATOR_URL=http://meshtastic-aggregator:8002
```

## Data Structure

### Node with Source Metadata

```json
{
  "id": "node-123",
  "user": { "longName": "Device A", "shortName": "DA" },
  "position": { "latitude": 37.7749, "longitude": -122.4194, "altitude": 100 },
  "snr": 8.5,
  "rssi": -95,
  "battery": 85,
  "sourceId": "site-1",
  "sourceUrl": "http://site-1:8000",
  "receivedAt": 1694564400000
}
```

### Message with Source Metadata

```json
{
  "id": "msg-456",
  "from": "node-123",
  "to": "server-1",
  "hopLimit": 3,
  "wantAck": true,
  "sourceId": "site-1",
  "sourceUrl": "http://site-1:8000",
  "receivedAt": 1694564400000
}
```

## Future Enhancements

- [ ] Persist data to database (MongoDB, PostgreSQL, etc.)
- [ ] Message queue support (Redis, RabbitMQ) for reliability
- [ ] WebSocket support for real-time updates
- [ ] Source authentication/authorization
- [ ] Rate limiting per source
- [ ] Data compression for bandwidth efficiency
