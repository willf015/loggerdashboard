# OAuth Server Deployment Guide

This guide explains how to deploy your custom OAuth server to various cloud platforms.

## 🏗️ Environment Setup

### Local Development
Use `.env.local` for local development:
```bash
cp .env.local .env
npm run dev
```

### Staging Deployment
Use `.env.staging` for staging environment:
```bash
cp .env.staging .env
npm start
```

### Production Deployment
Use `.env.production` for production:
```bash
cp .env.production .env
npm start
```

## ☁️ Cloud Platform Deployment

### 1. Netlify Deployment

#### Prerequisites
- Netlify account
- Git repository with your OAuth server code

#### Steps
1. **Connect Repository**
   ```bash
   # Push your code to GitHub/GitLab
   git add .
   git commit -m "OAuth server ready for deployment"
   git push origin main
   ```

2. **Configure Netlify**
   - Go to [Netlify Dashboard](https://app.netlify.com)
   - Click "Add new site" > "Import an existing project"
   - Connect your Git repository
   - Set build settings:
     - **Build command**: `npm run build`
     - **Publish directory**: `dist`

3. **Environment Variables**
   Go to Site Settings > Environment Variables and add:
   ```
   NODE_ENV=production
   JWT_SECRET=your-super-secure-production-jwt-secret-2024
   JWT_ISSUER=your-company-oauth-server
   BASE_URL=https://your-oauth-server.netlify.app
   CORS_ORIGIN=https://your-frontend-app.netlify.app
   DEFAULT_CLIENT_ID=your-production-app
   DEFAULT_CLIENT_SECRET=your-production-secret-super-secure-2024
   ```

4. **Deploy**
   - Click "Deploy site"
   - Your OAuth server will be available at: `https://your-site-name.netlify.app`

#### Custom Domain (Optional)
1. Go to Domain management
2. Add custom domain: `oauth.yourdomain.com`
3. Update DNS records as instructed
4. Update `BASE_URL` environment variable

### 2. Vercel Deployment

#### Prerequisites
- Vercel account
- Git repository

#### Steps
1. **Install Vercel CLI**
   ```bash
   npm i -g vercel
   ```

2. **Deploy**
   ```bash
   vercel
   ```

3. **Configure Environment Variables**
   ```bash
   vercel env add NODE_ENV production
   vercel env add JWT_SECRET your-super-secure-production-jwt-secret-2024
   vercel env add BASE_URL https://your-oauth-server.vercel.app
   vercel env add CORS_ORIGIN https://your-frontend-app.vercel.app
   # Add other variables from .env.production
   ```

4. **Redeploy with Environment Variables**
   ```bash
   vercel --prod
   ```

### 3. Railway Deployment

#### Steps
1. **Connect Repository**
   - Go to [Railway Dashboard](https://railway.app)
   - Click "New Project" > "Deploy from GitHub repo"

2. **Environment Variables**
   Add all variables from `.env.production`

3. **Custom Domain**
   - Go to Settings > Domains
   - Add custom domain: `oauth.yourdomain.com`

### 4. AWS/DigitalOcean/Google Cloud

#### For VPS/Container Deployment
1. **Containerize (Docker)**
   ```dockerfile
   FROM node:18-alpine
   WORKDIR /app
   COPY package*.json ./
   RUN npm ci --only=production
   COPY . .
   EXPOSE 9000
   CMD ["npm", "start"]
   ```

2. **Environment Variables**
   Create `.env` from `.env.production` template

3. **Deploy**
   ```bash
   docker build -t oauth-server .
   docker run -p 9000:9000 --env-file .env oauth-server
   ```

## 🔒 Security Considerations

### Required for Production
1. **Change all default secrets**:
   - `JWT_SECRET`
   - `COOKIE_SECRET`
   - All client secrets

2. **Enable HTTPS**:
   - Set `REQUIRE_HTTPS=true`
   - Use SSL/TLS certificates

3. **Database**:
   - Use PostgreSQL/MySQL instead of in-memory storage
   - Set up proper database credentials

4. **Rate Limiting**:
   - Configure appropriate limits for your use case
   - Consider using Redis for distributed rate limiting

5. **CORS**:
   - Set specific origins, not wildcards
   - List all your frontend domains

### Security Checklist
- [ ] Changed all default secrets
- [ ] Enabled HTTPS
- [ ] Configured production database
- [ ] Set up proper CORS origins
- [ ] Configured rate limiting
- [ ] Set up monitoring/logging
- [ ] Backed up client credentials
- [ ] Tested token generation/validation

## 📊 Monitoring & Maintenance

### Health Checks
Your OAuth server provides a health endpoint:
```
GET /health
```

Configure your cloud provider to monitor this endpoint.

### Logs
Monitor application logs for:
- Failed authentication attempts
- Token generation errors
- Rate limit violations
- Database connection issues

### Backup
Regularly backup:
- Client configurations
- Database (if using persistent storage)
- Environment variables

## 🔧 Post-Deployment Configuration

### 1. Update Your Main Application
Update your main app's environment variables:

```bash
# .env for your main application
OAUTH_CLIENT_ID=your-production-app
OAUTH_CLIENT_SECRET=your-production-secret-super-secure-2024
OAUTH_TOKEN_ENDPOINT=https://your-oauth-server.yourdomain.com/oauth/token
OAUTH_SCOPE=read,write
```

### 2. Test OAuth Flow
1. Go to your OAuth management interface:
   `https://your-oauth-server.yourdomain.com/manage`

2. Create test clients

3. Test token generation:
   ```bash
   curl -X POST https://your-oauth-server.yourdomain.com/oauth/token \
     -H "Content-Type: application/x-www-form-urlencoded" \
     -d "grant_type=client_credentials&client_id=test-client&client_secret=test-secret"
   ```

### 3. Client Integration
Update your application's OAuth configuration to use the production endpoints.

## 🚨 Troubleshooting

### Common Issues

1. **CORS Errors**
   - Check `CORS_ORIGIN` environment variable
   - Ensure it matches your frontend domain exactly

2. **Token Generation Fails**
   - Verify client credentials
   - Check logs for authentication errors

3. **404 Errors**
   - Ensure build process completed successfully
   - Check if static files are being served

4. **Environment Variables Not Loading**
   - Verify variables are set in cloud provider dashboard
   - Restart the application after adding variables

### Getting Help
- Check application logs in your cloud provider dashboard
- Use the health endpoint to verify server status
- Test endpoints using curl or Postman
- Review OAuth 2.0 RFC for specification details

## 📚 Next Steps

After successful deployment:
1. Set up monitoring and alerts
2. Configure automated backups
3. Plan for scaling (load balancers, multiple instances)
4. Implement audit logging
5. Set up CI/CD pipeline for updates
