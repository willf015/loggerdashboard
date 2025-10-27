# OAuth Deployment Configuration Guide

This guide explains how to configure OAuth for different deployment scenarios: local development, Docker, and cloud.

## Environment Configurations

### 1. Local Development (npm dev with Docker OAuth server)

Use this when running the dev server locally with Docker containers:

```bash
# In .env.local
OAUTH_TOKEN_ENDPOINT=http://localhost:8090/oauth/token
MESHTASTIC_API_URL=http://localhost:8001
RUNNING_LOCALLY=true
```

**Start:**
```bash
npm run dev  # Runs on port 8081
docker-compose up oauth-server  # Runs OAuth server in Docker
```

### 2. Full Docker Development

Use this when running everything in Docker containers:

```bash
# In .env.local
OAUTH_TOKEN_ENDPOINT=http://oauth-server:8090/oauth/token
MESHTASTIC_API_URL=http://meshtastic-api:8000
RUNNING_LOCALLY=true
```

**Start:**
```bash
docker-compose up -d  # Runs all services
```

Access at: `http://localhost:8080`

### 3. Cloud Deployment

For production deployment to cloud (Netlify, Vercel, etc.):

```bash
# In environment variables (set via cloud provider dashboard)
OAUTH_TOKEN_ENDPOINT=https://your-oauth-server.com/oauth/token
MESHTASTIC_API_URL=https://your-api-server.com/api/meshtastic
RUNNING_LOCALLY=false
```

## Quick Start

1. **Copy the example config:**
   ```bash
   cp .env.local.example .env.local
   ```

2. **For local dev with Docker:**
   - Edit `.env.local` to use `http://localhost:8090/oauth/token`
   - Run: `npm run dev`
   - In another terminal: `docker-compose up oauth-server`

3. **For full Docker:**
   - Use default `.env.local` values
   - Run: `docker-compose up -d`

## OAuth Server Details

### Local OAuth Server (Docker)

- **Port:** 8090
- **Token Endpoint:** `/oauth/token`
- **Default Credentials:**
  - Client ID: `tide`
  - Client Secret: `tide-secret-2025`

### Endpoints

- **Health Check:** `http://oauth-server:8090/health`
- **Token:** `http://oauth-server:8090/oauth/token`
- **Introspect:** `http://oauth-server:8090/oauth/introspect`

## Troubleshooting

### Issue: "Failed to obtain access token"

**Cause:** OAuth endpoint URL is incorrect or service is unreachable

**Solution:**
- Check `OAUTH_TOKEN_ENDPOINT` in `.env.local`
- For Docker: use `http://oauth-server:8090/oauth/token`
- For local dev: use `http://localhost:8090/oauth/token`
- Verify OAuth server is running: `docker ps | grep oauth-server`

### Issue: "ECONNREFUSED 127.0.0.1:8090"

**Cause:** Inside Docker, `127.0.0.1` refers to the container itself, not the host

**Solution:**
- Use service names inside Docker: `http://oauth-server:8090/oauth/token`
- Use `localhost` for local dev server connections

### Issue: Network not found error

**Cause:** Docker network issue

**Solution:**
```bash
docker-compose down -v  # Remove volumes
docker-compose up -d   # Recreate everything
```

## Testing OAuth Locally

```bash
curl -X POST http://localhost:8090/oauth/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials&client_id=tide&client_secret=tide-secret-2025"
```

Expected response:
```json
{
  "access_token": "...",
  "token_type": "Bearer",
  "expires_in": 3600
}
```

## Environment Variables Reference

| Variable | Purpose | Example |
|----------|---------|---------|
| `OAUTH_TOKEN_ENDPOINT` | OAuth token endpoint URL | `http://oauth-server:8090/oauth/token` |
| `MESHTASTIC_API_URL` | Meshtastic API endpoint | `http://meshtastic-api:8000` |
| `RUNNING_LOCALLY` | Flag for local development | `true` or `false` |
| `DEFAULT_CLIENT_ID` | OAuth client ID | `tide` |
| `DEFAULT_CLIENT_SECRET` | OAuth client secret | `tide-secret-2025` |
| `NODE_ENV` | Node environment | `development` or `production` |
| `PORT` | Server port | `8080` |
