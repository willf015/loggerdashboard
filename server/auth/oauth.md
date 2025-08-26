# OAuth 2.0 Client Credentials Flow Implementation

This implementation provides OAuth 2.0 Client Credentials flow authentication for server-to-server communication.

## Overview

The OAuth 2.0 Client Credentials flow is used when:
- Your application needs to authenticate as itself (not on behalf of a user)
- You have a client ID and client secret
- You need machine-to-machine authentication

## Configuration

Set the following environment variables:

```env
OAUTH_CLIENT_ID=your-oauth-client-id
OAUTH_CLIENT_SECRET=your-oauth-client-secret
OAUTH_TOKEN_ENDPOINT=https://your-oauth-provider.com/oauth/token
OAUTH_SCOPE=read:logs write:config  # Optional
```

## Supported Providers

The system supports several OAuth providers:

### Custom Provider
```env
OAUTH_TOKEN_ENDPOINT=https://your-custom-oauth-server.com/oauth/token
```

### Auth0
```env
OAUTH_TOKEN_ENDPOINT=https://your-domain.auth0.com/oauth/token
AUTH0_DOMAIN=https://your-domain.auth0.com
```

### Okta
```env
OAUTH_TOKEN_ENDPOINT=https://your-domain.okta.com/oauth2/default/v1/token
OKTA_DOMAIN=https://your-domain.okta.com
```

### Azure AD
```env
OAUTH_TOKEN_ENDPOINT=https://login.microsoftonline.com/your-tenant-id/oauth2/v2.0/token
```

### Google Cloud
```env
OAUTH_TOKEN_ENDPOINT=https://oauth2.googleapis.com/token
```

## API Endpoints

### POST /api/oauth/login
Exchanges client credentials for an access token.

**Request:**
```json
{
  "oauthProvider": "custom",
  "clientId": "your-client-id",
  "clientSecret": "your-client-secret"
}
```

**Response:**
```json
{
  "success": true,
  "token": "eyJhbGciOiJIUzI1NiIs...",
  "tokenType": "oauth",
  "expiresAt": 1640995200000,
  "user": {
    "id": "oauth_your-client-id",
    "username": "OAuth Client (your-client-id)",
    "email": null
  }
}
```

### GET /api/oauth/me
Returns information about the current OAuth token.

**Headers:**
```
Authorization: Bearer <oauth-token>
```

**Response:**
```json
{
  "success": true,
  "tokenType": "oauth",
  "user": {
    "id": "oauth_user",
    "username": "OAuth User",
    "email": null
  }
}
```

## Token Flow

1. **Client Credentials Exchange:**
   - Application sends client ID and secret to token endpoint
   - OAuth server validates credentials
   - Server returns access token with expiration time

2. **Token Caching:**
   - Tokens are cached in memory with expiration tracking
   - New tokens are requested only when current token expires
   - 60-second safety buffer prevents expired token usage

3. **API Authentication:**
   - All API requests include `Authorization: Bearer <token>` header
   - Middleware validates tokens (both JWT and OAuth supported)
   - Failed validation returns 401 Unauthorized

## Security Considerations

1. **Client Secret Protection:**
   - Never expose client secrets in frontend code
   - Store secrets securely as environment variables
   - Rotate secrets regularly

2. **Token Management:**
   - Tokens are cached securely in server memory
   - Tokens automatically expire and refresh
   - Invalid tokens are rejected immediately

3. **HTTPS Required:**
   - Always use HTTPS in production
   - OAuth endpoints require secure connections
   - Tokens should never be transmitted over HTTP

## Error Handling

Common error scenarios:

- **Invalid Credentials:** 401 with "Failed to obtain access token"
- **Network Issues:** 500 with "Internal server error"
- **Missing Configuration:** Warning logged, OAuth disabled
- **Token Expired:** 401 response, client should re-authenticate

## Frontend Integration

The frontend includes an OAuth login component accessible via the login page's "OAuth" tab. Users can:

1. Select their OAuth provider
2. Enter client ID and secret
3. Authenticate and receive access token
4. Use token for all subsequent API requests

## Development vs Production

**Development:**
- Use test OAuth credentials
- Enable verbose logging
- Use HTTP for local testing (with caution)

**Production:**
- Use production OAuth credentials
- Disable debug logging
- Require HTTPS for all OAuth endpoints
- Implement proper secret management

## Troubleshooting

1. **Token Request Fails:**
   - Verify client ID and secret
   - Check token endpoint URL
   - Ensure OAuth provider is configured correctly

2. **API Requests Fail:**
   - Verify token is included in Authorization header
   - Check token expiration
   - Ensure middleware is properly configured

3. **Provider Not Supported:**
   - Add provider to `getTokenEndpointForProvider` function
   - Update environment variable documentation
   - Test with provider's documentation
