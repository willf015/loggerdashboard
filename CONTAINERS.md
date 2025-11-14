# TIDE Dashboard - Containers & Services

## Quick Start

```bash
docker-compose up -d
```

## Services Overview

| Service | Port | Purpose | Start Command |
|---------|------|---------|---|
| **tide-dashboard** | 8080 | Main web dashboard UI | Built into docker-compose |
| **meshtastic-api** | 8001 | Meshtastic device communication | Built into docker-compose |
| **meshtastic-aggregator** | 8002 | Aggregates data from multiple Meshtastic sources | Built into docker-compose |
| **dashboard-socket** | 7500 | Real-time message counter (MQTT listener) | Built into docker-compose |
| **tide-postgres** | 5433 | PostgreSQL database (authentication, system configuration & audit) | Built into docker-compose |

## How to Access Each Service

### Dashboard (Main App)
- URL: `http://localhost:8080`
- Purpose: View units, logs, mesh network, system config
- Notes: Requires authentication

### Meshtastic Aggregator
- URL: `http://localhost:8080/meshtastic-aggregator`
- Purpose: View all mesh nodes across all Meshtastic API sources
- Direct API: `http://localhost:8002/api/sources`

### Meshtastic API
- Direct Access: `http://localhost:8001`
- Purpose: Meshtastic device communication
- Health: `http://localhost:8001/`

### Message Counter (Real-Time)
- API: `http://localhost:8080/api/message-counter/counts`
- Purpose: Real-time message counting from MQTT
- Runs in background, no UI

## Development Mode

For local development with hot reload:

```bash
export RUNNING_LOCALLY=true
npm run dev
```

This runs the dashboard at `http://localhost:8080` with live updates and connects to local containers.

## Environment Variables

Key variables in `.env.local`:
- `MQTT_URL` - MQTT broker connection (Meshtastic messages)
- `MESHTASTIC_AGGREGATOR_URL` - Aggregator service URL
- `LOCAL_MESHTASTIC_URL` - Meshtastic API endpoint

## Troubleshooting

**503 Error on Meshtastic Aggregator:**
```bash
export RUNNING_LOCALLY=true
npm run dev
```

**Dashboard not connecting to services:**
- Ensure `docker-compose up -d` is running
- Check `docker ps` to verify container status
- Set `RUNNING_LOCALLY=true` if running dashboard locally

**Message counter not updating:**
- Verify MQTT connection: Check `dashboard-socket` logs
- Ensure `MQTT_URL` is configured in `.env.local`
