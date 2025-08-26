# 🔐 Complete OAuth Setup Guide

This guide provides step-by-step instructions for setting up and using your custom OAuth system.

## 📋 Overview

Your OAuth implementation consists of:
1. **OAuth Server** (`oauth-server/`) - Independent authorization server
2. **Main Application** - Your TIDE Dashboard with OAuth integration
3. **Management Interface** - Web UI for managing OAuth clients

## 🚀 Quick Start

### 1. Start OAuth Server
```bash
cd oauth-server
npm run dev
```

### 2. Start Main Application
```bash
npm run dev
```

### 3. Access Applications
- **Main App**: http://localhost:8080
- **OAuth Server**: http://localhost:9000
- **Management Interface**: http://localhost:9000/manage

## 🔑 Your OAuth Credentials

### Local Development
- **Client ID**: `tide-dashboard`
- **Client Secret**: `tide-dashboard-secret-2024`
- **Server**: `tide-oauth-server`
- **Token Endpoint**: `http://localhost:9000/oauth/token`

### How to Login
1. Go to http://localhost:8080
2. Click the **"OAuth"** tab
3. Select **"Custom"** as OAuth Provider
4. Enter your credentials:
   - Client ID: `tide-dashboard`
   - Client Secret: `tide-dashboard-secret-2024`
5. Click **"Login with OAuth"**

## 🏗️ Environment Configurations

### Local Development (`.env`)
```bash
# OAuth Configuration - Local
OAUTH_CLIENT_ID=tide-dashboard
OAUTH_CLIENT_SECRET=tide-dashboard-secret-2024
OAUTH_TOKEN_ENDPOINT=http://localhost:9000/oauth/token
OAUTH_SCOPE=read,write,admin
```

### Production Setup
```bash
# OAuth Configuration - Production
OAUTH_CLIENT_ID=your-production-app
OAUTH_CLIENT_SECRET=your-production-secret-super-secure-2024
OAUTH_TOKEN_ENDPOINT=https://oauth.yourdomain.com/oauth/token
OAUTH_SCOPE=read,write,admin
```

## 🛠️ Managing OAuth Clients

### Web Interface (Recommended)
1. Go to http://localhost:9000/manage
2. View server information and existing clients
3. Create new OAuth clients with custom scopes
4. Copy client credentials for your applications

### API Interface
Create new clients programmatically:
```bash
# Get access token
curl -X POST http://localhost:9000/oauth/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials&client_id=tide-dashboard&client_secret=tide-dashboard-secret-2024&scope=admin"

# Create new client
curl -X POST http://localhost:9000/clients \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer YOUR_ACCESS_TOKEN" \
  -d '{"name":"My Mobile App","scopes":["read","profile"],"metadata":{"description":"Mobile application client"}}'
```

## 🔧 Configuration Files

### OAuth Server Configurations

#### Local Development (`oauth-server/.env.local`)
- Custom server name: `tide-oauth-server`
- Development-friendly settings
- In-memory database
- Relaxed security for testing

#### Staging (`oauth-server/.env.staging`)
- Staging-specific credentials
- HTTPS enforcement
- Database-backed storage
- Moderate security

#### Production (`oauth-server/.env.production`)
- Production-grade security
- Strict HTTPS requirements
- Database-backed storage
- Enhanced rate limiting

### Main Application Configuration

#### Templates Available:
- `.env.template` - Complete configuration template
- `.env` - Your current local development setup

## 🌐 Cloud Deployment

### Netlify Deployment (Recommended)
1. **Prepare OAuth Server**:
   ```bash
   cd oauth-server
   cp .env.production .env
   # Update production values in .env
   ```

2. **Deploy to Netlify**:
   - Connect GitHub repository
   - Set environment variables from `.env.production`
   - Deploy both OAuth server and main app

3. **Update Main App Configuration**:
   ```bash
   # Update .env with production OAuth server URL
   OAUTH_TOKEN_ENDPOINT=https://your-oauth-server.netlify.app/oauth/token
   ```

### Alternative Platforms
- **Vercel**: Similar process with `vercel` CLI
- **Railway**: Direct GitHub integration
- **AWS/GCP**: Use Docker deployment guide

## 🔒 Security Best Practices

### For Production Deployment

1. **Change All Secrets**:
   ```bash
   # Generate secure secrets
   JWT_SECRET=$(openssl rand -hex 32)
   COOKIE_SECRET=$(openssl rand -hex 32)
   CLIENT_SECRET=$(openssl rand -hex 32)
   ```

2. **Enable HTTPS**:
   ```bash
   REQUIRE_HTTPS=true
   BASE_URL=https://oauth.yourdomain.com
   ```

3. **Configure Database**:
   ```bash
   DB_TYPE=postgres
   DATABASE_URL=postgresql://user:pass@host:5432/oauth_db
   ```

4. **Set CORS Properly**:
   ```bash
   CORS_ORIGIN=https://your-app.yourdomain.com
   ```

5. **Enable Rate Limiting**:
   ```bash
   RATE_LIMIT_MAX=50  # Adjust based on needs
   ```

## 🧪 Testing Your OAuth Setup

### 1. Test Token Generation
```bash
curl -X POST http://localhost:9000/oauth/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials&client_id=tide-dashboard&client_secret=tide-dashboard-secret-2024"
```

Expected response:
```json
{
  "access_token": "...",
  "token_type": "Bearer",
  "expires_in": 3600,
  "scope": "read write admin"
}
```

### 2. Test Token Validation
```bash
curl -X POST http://localhost:9000/oauth/introspect \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "token=YOUR_ACCESS_TOKEN&client_id=tide-dashboard&client_secret=tide-dashboard-secret-2024"
```

### 3. Test Web Login
1. Go to http://localhost:8080
2. Try OAuth login with your credentials
3. Verify successful authentication

## 📊 Monitoring & Maintenance

### Health Checks
- OAuth Server: http://localhost:9000/health
- Main App: http://localhost:8080 (should show login/dashboard)

### Logs
Monitor for:
- Authentication failures
- Token generation errors
- Rate limit violations

### Backup Considerations
- Client configurations
- Environment variables
- Database (if using persistent storage)

## 🆘 Troubleshooting

### Common Issues

#### OAuth Login Fails
1. Check client credentials in both applications
2. Verify OAuth server is running on port 9000
3. Check CORS configuration
4. Review browser console for errors

#### CORS Errors
```bash
# Update OAuth server CORS settings
CORS_ORIGIN=http://localhost:8080
```

#### Token Generation Fails
1. Verify client exists in OAuth server
2. Check client secret matches exactly
3. Ensure OAuth server is accessible

#### Environment Variables Not Loading
1. Restart both applications after changes
2. Verify .env file is in correct location
3. Check for syntax errors in .env files

### Getting Help
1. Check application logs
2. Use health endpoints to verify services
3. Test with curl commands
4. Review OAuth 2.0 specification

## 🎯 Next Steps

### Immediate Actions
1. ✅ Test local OAuth flow
2. ✅ Create additional OAuth clients
3. ✅ Backup your configuration

### For Production
1. 🔄 Set up cloud deployment
2. 🔄 Configure production database
3. 🔄 Set up monitoring
4. 🔄 Implement backup strategy

### Advanced Features
1. 🔜 Add OAuth scopes for fine-grained permissions
2. 🔜 Implement refresh tokens
3. 🔜 Add audit logging
4. 🔜 Set up automated testing

## 📚 Additional Resources

- [OAuth 2.0 RFC 6749](https://tools.ietf.org/html/rfc6749)
- [OAuth 2.0 Security Best Practices](https://tools.ietf.org/html/draft-ietf-oauth-security-topics)
- [Deployment Guide](oauth-server/DEPLOYMENT.md)
- [Management Interface](http://localhost:9000/manage)
