FROM postgres:15-alpine

# Install curl for health checks
RUN apk add --no-cache curl

# Copy initialization scripts
COPY ./init-scripts/ /docker-entrypoint-initdb.d/

# Set working directory
WORKDIR /app

# Copy migration scripts
COPY ./migrations/ /app/migrations/

# Copy seed data
COPY ./seed/ /app/seed/

# Expose PostgreSQL port
EXPOSE 5432

# Health check
HEALTHCHECK --interval=10s --timeout=5s --retries=5 \
  CMD pg_isready -U ${POSTGRES_USER:-auth_user} -d ${POSTGRES_DB:-auth_db}
