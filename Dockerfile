# Stage: development
FROM node:22-alpine AS development

# Install development tools
RUN apk add --no-cache bash curl

# Set working directory
WORKDIR /app

#RUN addgroup -g 1001 -S nodejs && \
#    adduser -S nextjs -u 1001

# Copy package files
COPY package*.json pnpm-lock.yaml* ./
COPY .npmrc* ./

# Install pnpm and all dependencies
RUN npm install -g pnpm@10.14.0 && \
    pnpm install --no-frozen-lockfile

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
