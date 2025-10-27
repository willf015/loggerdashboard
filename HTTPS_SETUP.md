# HTTPS Setup Guide

This guide explains how to enable HTTPS on your AWS EC2 deployment.

## Quick Start

### 1. Generate Self-Signed Certificates (Development)

To quickly generate self-signed certificates:

```bash
npm run generate-ssl-cert
```

This creates certificates in the `certs/` directory:
- `certs/server.crt` - Certificate file
- `certs/server.key` - Private key file

The certificates are valid for 365 days.

### 2. Run the Server with HTTPS

When you start the server, it will automatically detect and use the certificates:

```bash
npm start
```

If certificates are found, the server will start with HTTPS on the configured port.

## Production Deployment on AWS EC2

### Step 1: Generate or Obtain Certificates

**Option A: Self-Signed Certificates (Recommended for initial setup)**

```bash
npm run generate-ssl-cert
```

**Option B: Use System Paths**

If you already have certificates in system paths, the server will look for them at:
- `/etc/ssl/certs/server.crt`
- `/etc/ssl/private/server.key`

### Step 2: Deploy to EC2

When deploying your built application to EC2:

1. Copy the `dist/` directory and `certs/` directory to your EC2 instance:

```bash
scp -r dist/ ubuntu@your-ec2-ip:/app/
scp -r certs/ ubuntu@your-ec2-ip:/app/
```

2. On the EC2 instance, set environment variables or configure paths:

```bash
export SSL_CERT_PATH="/app/certs/server.crt"
export SSL_KEY_PATH="/app/certs/server.key"
export PORT=443  # Standard HTTPS port
```

3. Start the server:

```bash
npm start
```

### Step 3: AWS Security Group Configuration

Ensure your EC2 security group allows HTTPS traffic:

1. Go to **AWS EC2 Dashboard → Security Groups**
2. Select your security group
3. Add an **Inbound Rule**:
   - Type: HTTPS
   - Protocol: TCP
   - Port: 443
   - Source: 0.0.0.0/0 (or restrict to your IP range)

## Environment Variables

You can customize certificate paths using environment variables:

```bash
export SSL_CERT_PATH="/path/to/certificate.crt"
export SSL_KEY_PATH="/path/to/private.key"
export PORT=443  # Default: 3000
```

## Upgrading to Public Certificates

When you're ready to use a public SSL certificate (e.g., from Let's Encrypt, AWS ACM, or your certificate provider):

1. Obtain your certificate files from your provider
2. Set the environment variables to point to your certificate files:

```bash
export SSL_CERT_PATH="/path/to/your-public-cert.crt"
export SSL_KEY_PATH="/path/to/your-private-key.key"
```

3. Restart the server

No code changes are needed - the server automatically handles both self-signed and public certificates.

## Troubleshooting

### Certificates Not Found

If you see this message at startup:
```
ℹ️ SSL certificates not found. HTTPS is disabled.
```

**Solution:** Run `npm run generate-ssl-cert` or set the `SSL_CERT_PATH` and `SSL_KEY_PATH` environment variables.

### Port 443 Permission Denied

If running on Linux/macOS with port 443 (requires root):

```bash
sudo npm start
```

Or use a different port:

```bash
export PORT=8443
npm start
```

Then access via: `https://your-domain:8443`

### Browser Warnings (Self-Signed Certificates)

If using self-signed certificates, browsers will show a warning. This is normal and secure. Users can proceed by accepting the certificate.

For production with user-facing traffic, upgrade to a public certificate.

## Certificate Renewal

Self-signed certificates expire after 365 days. To generate new ones:

```bash
rm -rf certs/
npm run generate-ssl-cert
# Restart your server
npm start
```

## Additional Notes

- The server checks for certificates on startup
- If no certificates are found, the server falls back to HTTP
- HTTPS is only enabled if both certificate and key files are present and readable
- For production, consider using AWS Certificate Manager (ACM) with an Application Load Balancer (ALB) for automatic certificate renewal
