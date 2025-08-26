# 🧪 Manual OAuth Testing Guide

This guide provides step-by-step instructions to manually test your OAuth implementation.

## ✅ Prerequisites Verified

Based on our setup, these components are confirmed working:
- ✅ **OAuth Server**: Running on port 9000
- ✅ **Health Endpoint**: `/health` responding correctly
- ✅ **Server Info**: Will Fontaine OAuth Server configured
- ✅ **Discovery Endpoint**: OAuth metadata properly exposed
- ✅ **Management Interface**: Web UI accessible at `/manage`
- ✅ **Client Configuration**: Default client credentials set up

## 🔧 Testing Steps

### 1. Verify OAuth Server Status

Open your browser or run these commands:

```bash
# Health check
curl http://localhost:9000/health

# Should return:
# {"status":"healthy","timestamp":"...","uptime":...,"version":"1.0.0"}

# Server information
curl http://localhost:9000/

# Should return server name: "tide-oauth-server"
```

### 2. Test OAuth Discovery

```bash
curl http://localhost:9000/.well-known/oauth-authorization-server
```

**Expected Response:**
```json
{
  "issuer": "tide-oauth-server",
  "token_endpoint": "http://localhost:9000/oauth/token",
  "introspection_endpoint": "http://localhost:9000/oauth/introspect",
  "grant_types_supported": ["client_credentials"],
  "token_endpoint_auth_methods_supported": ["client_secret_post", "client_secret_basic"],
  "scopes_supported": ["read", "write", "admin", "profile", "email"]
}
```

### 3. Test Management Interface

1. **Open Browser**: http://localhost:9000/manage
2. **Verify UI Elements**:
   - Page title: "OAuth Server Management"
   - Server information section
   - "Create New OAuth Client" form
   - "Your OAuth Clients" section
3. **Check Server Info Display**:
   - Server Name: `tide-oauth-server`
   - Environment: `development`
   - Status: `running`
   - Supported Scopes: Listed correctly

### 4. Test Token Generation (Command Line)

```bash
# Generate access token
curl -X POST http://localhost:9000/oauth/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials&client_id=tide-dashboard&client_secret=tide-dashboard-secret-2024&scope=read write admin"
```

**Expected Response:**
```json
{
  "access_token": "eyJ0eXAiOiJKV1QiLCJhbGciOiJIUzI1NiJ9...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "scope": "read write admin"
}
```

### 5. Test Token Validation

Using the access token from step 4:

```bash
# Validate token
curl -X POST http://localhost:9000/oauth/introspect \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "token=YOUR_ACCESS_TOKEN&client_id=tide-dashboard&client_secret=tide-dashboard-secret-2024"
```

**Expected Response:**
```json
{
  "active": true,
  "client_id": "will-fontaine-dashboard",
  "scope": "read write admin",
  "exp": 1640995200
}
```

### 6. Test Client Management API

Using the access token from step 4:

```bash
# List OAuth clients
curl -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  http://localhost:9000/clients
```

**Expected Response:**
```json
{
  "clients": [
    {
      "clientId": "tide-dashboard",
      "name": "TIDE Dashboard",
      "scopes": ["read", "write", "admin"],
      "createdAt": "...",
      "isActive": true
    }
  ],
  "total": 1
}
```

### 7. Test Main Application OAuth Login

1. **Start Main Application**:
   ```bash
   npm run dev
   ```

2. **Open Main App**: http://localhost:8080

3. **Navigate to OAuth Login**:
   - Click the **"OAuth"** tab on login page

4. **Enter OAuth Credentials**:
   - OAuth Provider: **Custom**
   - Client ID: `tide-dashboard`
   - Client Secret: `tide-dashboard-secret-2024`

5. **Click "Login with OAuth"**

6. **Verify Successful Login**:
   - Should be redirected to dashboard
   - User should be authenticated
   - Check browser network tab for successful token exchange

### 8. Test Management Interface Client Creation

1. **Open Management Interface**: http://localhost:9000/manage

2. **Create New Client**:
   - Client Name: "Test Mobile App"
   - Description: "Testing OAuth client creation"
   - Scopes: Select "read" and "profile"
   - Click "Create Client"

3. **Verify Response**:
   - Success message with new credentials
   - Client appears in "Your OAuth Clients" section
   - Copy and save the client secret (shown only once)

4. **Test New Client**:
   ```bash
   curl -X POST http://localhost:9000/oauth/token \
     -H "Content-Type: application/x-www-form-urlencoded" \
     -d "grant_type=client_credentials&client_id=NEW_CLIENT_ID&client_secret=NEW_CLIENT_SECRET&scope=read"
   ```

## 🚨 Troubleshooting Common Issues

### OAuth Server Not Responding
- **Check Process**: `ps aux | grep node`
- **Check Port**: OAuth server should be on port 9000
- **Restart Server**: 
  ```bash
  cd oauth-server
  npm run dev
  ```

### CORS Errors in Browser
- **Check Configuration**: `oauth-server/.env`
- **Verify CORS_ORIGIN**: Should be `http://localhost:8080`
- **Browser Console**: Look for specific CORS error messages

### Token Generation Fails
- **Verify Credentials**: Check client ID and secret exactly match
- **Check Server Logs**: Look for authentication errors
- **Validate Request Format**: Ensure proper URL encoding

### Main App Can't Connect to OAuth
- **Environment Variables**: Check `.env` file in root directory
- **Token Endpoint**: Should be `http://localhost:9000/oauth/token`
- **Network**: Ensure both servers are running

### Management Interface Issues
- **Static Files**: Ensure `/manage` route is working
- **JavaScript Errors**: Check browser console
- **Authentication**: Management interface uses admin client for operations

## ✅ Success Criteria

Your OAuth implementation is working correctly if:

1. ✅ **Health Endpoint**: Returns `{"status":"healthy"}`
2. ✅ **Server Info**: Shows `tide-oauth-server`
3. ✅ **Discovery**: Returns valid OAuth metadata
4. ✅ **Token Generation**: Returns valid access tokens
5. ✅ **Token Validation**: Introspection returns `active: true`
6. ✅ **Client Management**: Can list and create clients
7. ✅ **Management UI**: Accessible and functional
8. ✅ **Main App Login**: OAuth tab successfully authenticates users

## 📋 Test Results Checklist

Copy this checklist and mark each item as you test:

```
[ ] OAuth Server Health Check
[ ] Server Information Endpoint
[ ] OAuth Discovery Endpoint
[ ] Management Interface Access
[ ] Token Generation (Command Line)
[ ] Token Validation (Command Line)
[ ] Client Management API
[ ] Main Application OAuth Login
[ ] Management Interface Client Creation
[ ] New Client Token Generation
```

## 🎯 Next Steps After Testing

Once all tests pass:

1. **Document Your Setup**: Save client credentials securely
2. **Plan Production Deployment**: Review `oauth-server/DEPLOYMENT.md`
3. **Set Up Monitoring**: Configure health check alerts
4. **Backup Configuration**: Save environment variables
5. **Security Review**: Change default secrets for production

## 📚 Additional Resources

- **Setup Guide**: `OAUTH_SETUP_GUIDE.md`
- **Deployment Guide**: `oauth-server/DEPLOYMENT.md`
- **Environment Templates**: `.env.template`, `oauth-server/.env.template`
- **Management Interface**: http://localhost:9000/manage
- **OAuth Specification**: [RFC 6749](https://tools.ietf.org/html/rfc6749)
