# Multi-stage Docker build for TIDE Dashboard with OAuth Server
# Supports both development and production environments

# Stage 1: Build stage
FROM node:18-alpine AS builder

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./
COPY oauth-server/package*.json ./oauth-server/

# Install dependencies
RUN npm ci --only=production && \
    cd oauth-server && \
    npm ci --only=production

# Copy source code
COPY . .

# Build applications
RUN npm run build

# Stage 2: Production stage
FROM node:18-alpine AS production

# Install dumb-init for proper signal handling
RUN apk add --no-cache dumb-init

# Create app user
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nextjs -u 1001

# Set working directory
WORKDIR /app

# Copy built applications from builder stage
COPY --from=builder --chown=nextjs:nodejs /app/dist ./dist
COPY --from=builder --chown=nextjs:nodejs /app/oauth-server ./oauth-server
COPY --from=builder --chown=nextjs:nodejs /app/package*.json ./

# Copy environment templates
COPY --from=builder --chown=nextjs:nodejs /app/.env.template ./
COPY --from=builder --chown=nextjs:nodejs /app/oauth-server/.env.template ./oauth-server/

# Install production dependencies
RUN npm ci --only=production && \
    cd oauth-server && \
    npm ci --only=production

# Create directory for logs
RUN mkdir -p /app/logs && \
    chown nextjs:nodejs /app/logs

# Switch to non-root user
USER nextjs

# Expose ports
EXPOSE 8080 8090

# Health check
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD node -e "require('http').get('http://localhost:8080/api/ping', (res) => { process.exit(res.statusCode === 200 ? 0 : 1) }).on('error', () => process.exit(1))"

# Default command (can be overridden)
CMD ["dumb-init", "node", "dist/server/node-build.mjs"]

# Stage 3: Development stage
FROM node:18-alpine AS development

# Install development tools
RUN apk add --no-cache bash curl

# Set working directory
WORKDIR /app

# Copy package files
COPY package*.json ./
COPY oauth-server/package*.json ./oauth-server/

# Install all dependencies (including dev)
RUN npm install && \
    cd oauth-server && \
    npm install

# Copy source code
COPY . .

# Create non-root user for development
RUN addgroup -g 1001 -S nodejs && \
    adduser -S nextjs -u 1001 && \
    chown -R nextjs:nodejs /app

USER nextjs

# Expose ports
EXPOSE 8080 8090

# Development command
CMD ["npm", "run", "dev"]
