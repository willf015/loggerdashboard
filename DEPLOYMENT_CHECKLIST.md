# 🚀 OAuth Server Deployment Checklist

Use this checklist to ensure a successful deployment of your TIDE Dashboard with OAuth server.

## 📋 Pre-Deployment Checklist

### 1. Local Testing ✅
- [ ] OAuth server running locally on port 9000
- [ ] Main application running locally on port 8080
- [ ] OAuth login flow working with test credentials
- [ ] Management interface accessible at `/manage`
- [ ] Health endpoints responding correctly
- [ ] All environment variables configured

### 2. Configuration Preparation
- [ ] **Secrets Updated**: All default secrets changed to secure values
- [ ] **Environment Files**: Created for target environment (staging/production)
- [ ] **Database Setup**: Database configured (if not using in-memory)
- [ ] **CORS Configuration**: Frontend domains properly configured
- [ ] **SSL Certificates**: HTTPS certificates obtained (for production)

### 3. Security Review
- [ ] **JWT Secrets**: Strong, unique secrets generated
- [ ] **Client Secrets**: All OAuth client secrets changed from defaults
- [ ] **Rate Limiting**: Appropriate limits configured
- [ ] **HTTPS**: SSL/TLS enabled for production
- [ ] **Environment Variables**: No secrets committed to repository

## 🌐 Platform-Specific Deployment

### Netlify Deployment

#### Pre-Deployment
- [ ] Netlify account created
- [ ] Repository connected to Netlify
- [ ] Build settings configured:
  - Build command: `npm run build`
  - Publish directory: `dist/spa`

#### Environment Variables to Set
```bash
# Required
NODE_ENV=production
JWT_SECRET=your-super-secure-production-jwt-secret-2024
JWT_ISSUER=your-company-oauth-server
BASE_URL=https://your-app.netlify.app
CORS_ORIGIN=https://your-frontend.netlify.app

# OAuth Configuration
DEFAULT_CLIENT_ID=your-production-app
DEFAULT_CLIENT_SECRET=your-production-secret-super-secure-2024
DEFAULT_CLIENT_NAME=Your Production Application
DEFAULT_CLIENT_SCOPES=read,write,admin

# Security
REQUIRE_HTTPS=true
BCRYPT_ROUNDS=12
RATE_LIMIT_MAX=50

# Optional
LOG_LEVEL=warn
METRICS_ENABLED=true
```

#### Post-Deployment
- [ ] Custom domain configured (optional)
- [ ] Environment variables verified
- [ ] Health check: `https://your-app.netlify.app/health`
- [ ] OAuth discovery: `https://your-app.netlify.app/.well-known/oauth-authorization-server`
- [ ] Management interface: `https://your-app.netlify.app/manage`

### Vercel Deployment

#### Pre-Deployment
- [ ] Vercel account created
- [ ] Vercel CLI installed: `npm i -g vercel`
- [ ] Project initialized: `vercel`

#### Environment Variables
Set via Vercel dashboard or CLI:
```bash
vercel env add NODE_ENV production
vercel env add JWT_SECRET your-super-secure-production-jwt-secret-2024
vercel env add BASE_URL https://your-app.vercel.app
vercel env add CORS_ORIGIN https://your-frontend.vercel.app
# Add all other production variables...
```

#### Post-Deployment
- [ ] Domain verified
- [ ] Functions deployed correctly
- [ ] OAuth endpoints accessible
- [ ] CORS headers working

### Railway Deployment

#### Pre-Deployment
- [ ] Railway account created
- [ ] Railway CLI installed: `npm i -g @railway/cli`
- [ ] Project initialized: `railway login && railway init`

#### Environment Variables
Set via Railway dashboard:
- [ ] All production environment variables configured
- [ ] Database URL configured (if using Railway PostgreSQL)
- [ ] Custom domain configured (optional)

#### Post-Deployment
- [ ] Application deployed successfully
- [ ] Database connected (if applicable)
- [ ] Health checks passing

### Docker Deployment

#### Pre-Deployment
- [ ] Docker installed
- [ ] Docker Compose installed (for multi-container setup)
- [ ] Environment files prepared

#### Build and Test
```bash
# Build production image
docker build -t tide-oauth --target production .

# Test production container
docker run -p 8080:8080 -p 9000:9000 \
  --env-file .env.production \
  tide-oauth

# Or use Docker Compose
docker-compose -f docker-compose.yml -f docker-compose.production.yml up
```

#### Post-Deployment
- [ ] Containers running successfully
- [ ] Health checks passing
- [ ] Volumes mounted correctly
- [ ] Network connectivity verified

## 🔧 Post-Deployment Verification

### 1. Health Checks
Test these endpoints after deployment:

```bash
# OAuth server health
curl https://your-domain.com/health

# Expected response:
# {"status":"healthy","timestamp":"...","uptime":...}

# OAuth discovery
curl https://your-domain.com/.well-known/oauth-authorization-server

# Main application (should serve your app)
curl https://your-domain.com/
```

### 2. OAuth Flow Testing

#### Generate Token
```bash
curl -X POST https://your-domain.com/oauth/token \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "grant_type=client_credentials&client_id=YOUR_CLIENT_ID&client_secret=YOUR_CLIENT_SECRET"
```

#### Validate Token
```bash
curl -X POST https://your-domain.com/oauth/introspect \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "token=ACCESS_TOKEN&client_id=YOUR_CLIENT_ID&client_secret=YOUR_CLIENT_SECRET"
```

### 3. Web Interface Testing
- [ ] **Main Application**: Login page loads correctly
- [ ] **OAuth Tab**: OAuth login form functional
- [ ] **Management Interface**: Accessible at `/manage`
- [ ] **Client Creation**: Can create new OAuth clients
- [ ] **Authentication**: OAuth login flow completes successfully

### 4. Security Verification
- [ ] **HTTPS**: All endpoints use HTTPS in production
- [ ] **CORS**: Only authorized origins allowed
- [ ] **Rate Limiting**: Endpoints properly rate limited
- [ ] **Headers**: Security headers present
- [ ] **Secrets**: No default secrets in use

## 🔄 Environment Updates

### Updating Main Application OAuth Configuration

After OAuth server deployment, update your main application:

```bash
# .env for main application
OAUTH_CLIENT_ID=your-production-app
OAUTH_CLIENT_SECRET=your-production-secret-super-secure-2024
OAUTH_TOKEN_ENDPOINT=https://your-oauth-server.com/oauth/token
OAUTH_SCOPE=read,write,admin
```

### Database Migration (if applicable)
- [ ] Database schema created
- [ ] Default clients initialized
- [ ] Data migration completed
- [ ] Backup strategy implemented

## 📊 Monitoring Setup

### Health Monitoring
Set up monitoring for:
- [ ] Application uptime
- [ ] OAuth server health endpoint
- [ ] Database connectivity (if applicable)
- [ ] SSL certificate expiration

### Logging
Configure logging for:
- [ ] Authentication failures
- [ ] Token generation/validation
- [ ] Rate limit violations
- [ ] Security events

### Alerts
Set up alerts for:
- [ ] Service downtime
- [ ] High error rates
- [ ] Security incidents
- [ ] Resource usage

## 🔒 Security Hardening

### Production Security Checklist
- [ ] **Secrets Rotation**: Plan for rotating secrets
- [ ] **Access Logs**: Monitor access patterns
- [ ] **Backup Strategy**: Regular backups configured
- [ ] **Incident Response**: Security incident plan ready
- [ ] **Updates**: Plan for security updates

## 📚 Documentation Updates

### Post-Deployment Documentation
- [ ] **Deployment URLs**: Document production URLs
- [ ] **Client Credentials**: Securely store production credentials
- [ ] **Environment Variables**: Document all production settings
- [ ] **Monitoring**: Document monitoring and alerting setup
- [ ] **Runbooks**: Create operational runbooks

## 🎯 Success Criteria

Your deployment is successful when:

✅ **All Health Checks Pass**
- OAuth server returns healthy status
- Main application serves correctly
- Database connectivity (if applicable)

✅ **OAuth Flow Works**
- Token generation successful
- Token validation working
- Login flow completes end-to-end

✅ **Security Measures Active**
- HTTPS enforced
- Rate limiting working
- CORS properly configured

✅ **Management Interface Functional**
- Web UI accessible
- Client creation working
- Admin operations functional

✅ **Monitoring Active**
- Health monitoring setup
- Logging configured
- Alerts functioning

## 🆘 Troubleshooting

### Common Issues

#### OAuth Server Not Responding
1. Check environment variables
2. Verify build process completed
3. Check logs for startup errors
4. Verify port configuration

#### CORS Errors
1. Check `CORS_ORIGIN` setting
2. Verify frontend domain
3. Check browser network tab
4. Validate preflight requests

#### Token Generation Fails
1. Verify client credentials
2. Check JWT secret configuration
3. Review server logs
4. Test with curl

#### Database Connection Issues
1. Verify DATABASE_URL
2. Check database server status
3. Validate credentials
4. Test connectivity

### Getting Help
- Review deployment logs
- Check OAuth specification (RFC 6749)
- Consult platform-specific documentation
- Use health endpoints for diagnostics

## 📈 Next Steps

After successful deployment:

1. **Performance Optimization**
   - Monitor response times
   - Optimize database queries
   - Configure caching

2. **Feature Enhancements**
   - Add additional OAuth scopes
   - Implement refresh tokens
   - Add audit logging

3. **Scaling Preparation**
   - Plan for load balancing
   - Consider database scaling
   - Implement caching strategy

4. **Compliance**
   - Review security compliance
   - Implement audit trails
   - Document data handling

---

**Deployment completed?** 🎉
Don't forget to update your documentation with the new production URLs and credentials!
