# Dashboard Socket Service

Real-time message counter for TIDE Dashboard. Listens to RabbitMQ message stream and maintains live unit message counts.

## Overview

This service:
- **Subscribes to RabbitMQ** message queues (AMQP protocol)
- **Increments counters** for each unit as messages arrive
- **Broadcasts updates** to the TIDE Dashboard via HTTP API
- **Provides health checks** via `/health` and `/stats` endpoints

## Architecture

```
Units → RabbitMQ Broker (10.10.0.10:1883 AMQP)
           ↓
    Dashboard Socket (consumes)
           ↓
    Increments counters in memory
           ↓
    POST /api/message-counter/update to Dashboard
           ↓
    Dashboard polls and updates UI
```

## Configuration

Set environment variables in `.env.local` or pass them to Docker:

```env
# RabbitMQ Configuration (AMQP)
RABBITMQ_URL=amqp://meshtastic:meshtastic@10.10.0.10:1883
RABBITMQ_QUEUE=messages

# Dashboard Server
DASHBOARD_URL=http://tide-dashboard:8080

# Service Port
PORT=3002
```

### Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `RABBITMQ_URL` | `amqp://meshtastic:meshtastic@10.10.0.10:1883` | RabbitMQ AMQP connection URL |
| `RABBITMQ_QUEUE` | `messages` | Queue name to consume from |
| `DASHBOARD_URL` | `http://localhost:8080` | Dashboard server URL |
| `PORT` | `3002` | Health check server port |

## Message Format

Messages from MQTT should be JSON-formatted:

```json
{
  "time": "2025-11-03T02:53:40.066422016Z",
  "server_received_at": "2025-11-03T02:53:40.066422016Z",
  "origin": {
    "id": "v2 Testbench",
    "role": "1"
  },
  "msg": {
    "type_": "HeartbeatMessage"
  }
}
```

The service extracts:
- **Unit ID**: `origin.id` (or `buoy_id`, `unit_id`)
- **Message Type**: `msg.type_`
- **Timestamp**: `time` or `server_received_at`

## Running Locally

### With Docker Compose

The service is already configured in `docker-compose.yml`:

```bash
docker-compose up dashboard-socket
```

### Standalone

```bash
# Install dependencies
npm install

# Run with default settings (connects to RabbitMQ at 10.10.0.10:1883)
npm start

# Run with custom RabbitMQ broker
RABBITMQ_URL=amqp://user:pass@broker-host:5672 npm start
```

## API Endpoints

### Health Check
```bash
GET /health
```

Response:
```json
{
  "status": "ok",
  "stats": {
    "timestamp": 1698970420000,
    "totalUnits": 3,
    "units": {
      "tide3-01": { "count": 247, "lastMessageTime": 1698970400000 },
      "v2-testbench": { "count": 189, "lastMessageTime": 1698970410000 }
    },
    "uptime": 3600.5
  }
}
```

### Get Stats
```bash
GET /stats
```

Same response as health check.

### Dashboard Server Endpoints

These are called by the dashboard-socket service (internal only):

#### Receive Update
```bash
POST /api/message-counter/update
Content-Type: application/json

{
  "unitId": "tide3-01",
  "count": 248,
  "timestamp": 1698970420000,
  "messageTime": "2025-11-03T02:53:40.066Z"
}
```

#### Get All Counters
```bash
GET /api/message-counter/counts
```

Response:
```json
{
  "timestamp": 1698970420000,
  "counters": {
    "tide3-01": { "count": 248, "lastUpdate": 1698970420000 },
    "v2-testbench": { "count": 189, "lastUpdate": 1698970410000 }
  },
  "totalUnits": 2
}
```

#### Reset Unit Counter
```bash
POST /api/message-counter/reset/:unitId
Authorization: Bearer {token}
```

#### Reset All Counters
```bash
POST /api/message-counter/reset-all
Authorization: Bearer {token}
```

## Logging

The service logs important events:

```
📍 New unit discovered: tide3-01
📬 tide3-01: 10 messages (last: StatusMessage)
⚠️ Message missing origin.id: {...}
❌ RabbitMQ connection error: Connection refused
```

## Troubleshooting

### Service won't connect to RabbitMQ

1. **Check connection string**:
   ```bash
   docker exec dashboard-socket env | grep RABBITMQ_URL
   ```

2. **Verify RabbitMQ is running and accessible**:
   ```bash
   nc -zv 10.10.0.10 1883
   ```

3. **Check service logs for connection errors**:
   ```bash
   docker logs dashboard-socket
   ```

### No messages arriving

1. **Verify messages are in the RabbitMQ queue**:
   ```bash
   # Check queue status
   docker logs dashboard-socket | grep "Queue"
   ```

2. **Check RabbitMQ credentials are correct**:
   ```bash
   docker exec dashboard-socket env | grep RABBITMQ_URL
   ```

3. **Verify queue subscription**:
   ```bash
   docker logs dashboard-socket | grep "prefetch\|consume"
   ```

4. **Restart the service**:
   ```bash
   docker-compose restart dashboard-socket
   ```

### Dashboard not receiving updates

1. **Check dashboard server is running**:
   ```bash
   curl http://localhost:8080/api/ping
   ```

2. **Check health status**:
   ```bash
   curl http://localhost:3002/health
   ```

3. **Verify dashboard-socket can reach dashboard**:
   ```bash
   docker exec dashboard-socket curl http://tide-dashboard:8080/api/message-counter/counts
   ```

4. **Check dashboard-socket logs**:
   ```bash
   docker logs -f dashboard-socket
   ```

## Performance

- **Memory**: ~10-50MB depending on number of units
- **CPU**: <1% idle, increases with message throughput
- **Latency**: <100ms from message arrival to dashboard update
- **Throughput**: Tested with 1000+ messages/second

## Future Enhancements

- [ ] Persist counts to database for recovery on restart
- [ ] WebSocket direct connection (instead of polling via HTTP)
- [ ] Per-unit rate limiting
- [ ] Grafana metrics export
- [ ] Counter reset after inactivity

## License

MIT
