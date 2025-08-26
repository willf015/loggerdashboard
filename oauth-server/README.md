# TIDE OAuth Server

A complete OAuth 2.0 Authorization Server implementation for the TIDE Dashboard, supporting the Client Credentials flow for machine-to-machine authentication.

## Features

- **OAuth 2.0 Client Credentials Flow** (RFC 6749)
- **Token Introspection** (RFC 7662)
- **Token Revocation** (RFC 7009)
- **Discovery Endpoint** (RFC 8414)
- **Client Management API**
- **Rate Limiting**
- **Comprehensive Logging**
- **Health Checks**

## Quick Start

1. **Install dependencies:**
   ```bash
   cd oauth-server
   npm install
   ```

2. **Configure environment:**
   ```bash
   cp .env.example .env
   # Edit .env with your configuration
   ```

3. **Start the server:**
   ```bash
   npm run dev  # Development mode
   npm start    # Production mode
   ```

4. **Server will be available at:** `http://localhost:8090`

## API Endpoints

### OAuth 2.0 Endpoints

#### POST /oauth/token
Exchange client credentials for an access token.

**Request:**
```bash
curl -X POST http://localhost:8090/oauth/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials&client_id=tide-dashboard-client&client_secret=tide-dashboard-secret-12345&scope=read write"
```

**Response:**
```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "scope": "read write"
}
```

#### POST /oauth/introspect
Introspect a token to get information about it.

**Request:**
```bash
curl -X POST http://localhost:8090/oauth/introspect \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "token=eyJhbGciOiJIUzI1NiIs...&client_id=tide-dashboard-client&client_secret=tide-dashboard-secret-12345"
```

#### POST /oauth/revoke
Revoke an access token.

**Request:**
```bash
curl -X POST http://localhost:8090/oauth/revoke \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "token=eyJhbGciOiJIUzI1NiIs...&client_id=tide-dashboard-client&client_secret=tide-dashboard-secret-12345"
```

#### GET /oauth/validate
Validate a token (simplified public endpoint).

**Request:**
```bash
curl -H "Authorization: Bearer eyJhbGciOiJIUzI1NiIs..." \
  http://localhost:8090/oauth/validate
```

### Client Management

#### GET /clients
List all clients (admin scope required).

#### POST /clients
Create a new client (admin scope required).

**Request:**
```json
{
  "name": "My API Client",
  "scopes": ["read", "write"],
  "metadata": {
    "description": "Client for accessing API"
  }
}
```

#### GET /clients/:clientId
Get specific client information.

#### PUT /clients/:clientId
Update client information.

#### DELETE /clients/:clientId
Delete a client (admin scope required).

#### GET /clients/:clientId/tokens
List tokens for a specific client.

### Discovery & Health

#### GET /.well-known/oauth-authorization-server
OAuth 2.0 discovery endpoint.

#### GET /health
Basic health check.

#### GET /health/detailed
Detailed health information.

## Configuration

### Environment Variables

```env
# Server Configuration
PORT=8090
NODE_ENV=development
CORS_ORIGIN=http://localhost:8082

# JWT Configuration
JWT_SECRET=oauth-server-secret-change-in-production
JWT_ISSUER=tide-oauth-server
JWT_AUDIENCE=tide-dashboard

# Token Configuration
ACCESS_TOKEN_EXPIRES_IN=3600
REFRESH_TOKEN_EXPIRES_IN=2592000

# Default Client
DEFAULT_CLIENT_ID=tide-dashboard-client
DEFAULT_CLIENT_SECRET=tide-dashboard-secret-12345
```

### Scopes

The server supports three scopes:

- **read**: Read access to resources
- **write**: Write access to resources  
- **admin**: Administrative access (can manage clients)

## Security Considerations

1. **Production Deployment:**
   - Change all default secrets
   - Use HTTPS only
   - Implement proper secret management
   - Use a real database instead of in-memory storage

2. **Client Secrets:**
   - Store securely and rotate regularly
   - Never expose in client-side code
   - Use strong, randomly generated secrets

3. **Token Security:**
   - Tokens are JWTs signed with HS256
   - Implement proper token lifecycle management
   - Consider using shorter expiration times

## Default Clients

The server comes with two pre-configured clients:

1. **TIDE Dashboard Client**
   - Client ID: `tide-dashboard-client`
   - Scopes: `read`, `write`, `admin`
   - For main dashboard authentication

2. **Example API Client**
   - Client ID: `api-client-example`
   - Scopes: `read`
   - For demonstration purposes

## Integration with TIDE Dashboard

Update your main application's OAuth configuration:

```env
OAUTH_CLIENT_ID=tide-dashboard-client
OAUTH_CLIENT_SECRET=tide-dashboard-secret-12345
OAUTH_TOKEN_ENDPOINT=http://localhost:8090/oauth/token
OAUTH_SCOPE=read write admin
```

## Development

### Running Tests
```bash
npm test  # Not implemented yet
```

### Debug Logging
Set `LOG_LEVEL=debug` for verbose logging.

### Rate Limiting
Default: 100 requests per minute per IP. Configurable in middleware.

## Production Deployment

1. **Use a real database** for client and token storage
2. **Implement Redis** for rate limiting and token caching
3. **Set up proper monitoring** and alerting
4. **Use HTTPS** with valid certificates
5. **Implement proper secret management**
6. **Set up log aggregation**

## Troubleshooting

### Common Issues

1. **Token verification fails:**
   - Check JWT secret configuration
   - Ensure token hasn't expired
   - Verify client credentials

2. **Rate limiting errors:**
   - Check if IP is being rate limited
   - Adjust rate limit settings if needed

3. **Client authentication fails:**
   - Verify client ID and secret
   - Check if client is active
   - Ensure correct authentication method

### Logs

All operations are logged with structured JSON in production:

```json
{
  "timestamp": "2024-01-15T10:30:00.000Z",
  "level": "INFO",
  "message": "Generated access token for client tide-dashboard-client",
  "clientId": "tide-dashboard-client",
  "scopes": ["read", "write"]
}
```
