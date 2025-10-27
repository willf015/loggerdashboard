# Stage: development
FROM node:22-alpine AS development

# Install development tools
RUN apk add --no-cache bash curl

# Set working directory
WORKDIR /app

#RUN addgroup -g 1001 -S nodejs && \
#    adduser -S nextjs -u 1001

# Copy package files
COPY package*.json ./
#COPY oauth-server/package*.json ./oauth-server/

# Install all dependencies (including dev)
RUN npm install --legacy-peer-deps
#    cd oauth-server && \
#    npm install

# Copy source code
COPY . .
# TODO copy as group?

# Create non-root user for development

#    chown -R nextjs:nodejs /app
#USER nextjs

# Expose ports
EXPOSE 8080 8090

# Development command
CMD ["npm", "run", "dev"]
