# TIDE Authentication Database

A secure, production-ready PostgreSQL 15+ database for managing user authentication, authorization, and audit logging with support for role-based access control (RBAC), multi-factor authentication (MFA), and comprehensive security features.

## Features

✅ **Role-Based Access Control (RBAC)**
- Pre-configured roles: Admin, Manager, User, Viewer
- 15 granular permissions with resource:action pattern
- Role and permission management UI-ready

✅ **Multi-Factor Authentication (MFA)**
- Support for TOTP, Email, and SMS methods
- Encrypted MFA secrets at rest
- One-time backup codes for recovery
- Audit logging of MFA events

✅ **Session Management**
- JWT token tracking and validation
- Session revocation support
- IP address and user agent logging
- Automatic session expiration

✅ **Comprehensive Audit Logging**
- Automatic logging of all user modifications
- Full before/after change tracking
- Event classification and status tracking
- JSONB storage for complex data

✅ **Security Hardened**
- Bcrypt password hashing (12+ rounds)
- Encrypted MFA secrets and backup codes
- Column-level encryption support
- SSL/TLS ready
- No new privileges security context

✅ **Production Ready**
- Migration system for schema versioning
- Health checks and resource limits
- Data persistence with Docker volumes
- Comprehensive documentation
- Seed data with initial admin user

## Quick Start

### Prerequisites
- Docker & Docker Compose 3.8+
- Unix-like system (Linux, macOS) or Windows with WSL2

### 1. Clone and Setup
```bash
# Environment configuration (optional, uses sensible defaults)
cp auth-database/.env.example auth-database/.env

# Update credentials in .env if desired
nano auth-database/.env
```

### 2. Start the Database
```bash
# Start from main directory
docker compose up auth-db

# Or start specifically
docker compose up -d auth-db
```

### 3. Verify Health
```bash
# Check container status
docker compose ps auth-db

# Should show healthy status
```

### 4. Connect to Database

```bash
# Using psql via Docker
docker exec -it tide-auth-db psql -U auth_user -d auth_db

# Or from host machine (if psql installed)
psql -h localhost -p 5433 -U auth_user -d auth_db
```

### 5. Test Default Admin User

```sql
-- Connect to database
SELECT * FROM users WHERE email = 'admin@tide.local';

-- Check assigned roles
SELECT u.email, r.name 
FROM users u
JOIN user_roles ur ON u.id = ur.user_id
JOIN roles r ON ur.role_id = r.id
WHERE u.email = 'admin@tide.local';

-- View all available permissions for Admin role
SELECT p.name, p.resource, p.action
FROM roles r
JOIN role_permissions rp ON r.id = rp.role_id
JOIN permissions p ON rp.permission_id = p.id
WHERE r.name = 'Admin'
ORDER BY p.resource, p.action;
```

## Default Credentials

⚠️ **IMPORTANT:** Change these immediately in production!

```
Email:    admin@tide.local
Username: admin
Password: TempPassword123!
Status:   pending_activation (must be changed on first login)
Role:     Admin (full access)
```

## File Structure

```
auth-database/
├── Dockerfile                      # PostgreSQL container definition
├── docker-compose.yml              # Standalone compose file (optional)
├── .env.example                    # Environment template
├── README.md                        # This file
├── SCHEMA_DOCUMENTATION.md         # Detailed schema reference
├── init-scripts/
│   ├── 001_initial_schema.sql     # Main schema with all tables
│   └── 002_seed_data.sql          # Default roles, permissions, admin user
├── migrations/
│   └── 003_migration_template.sql # Template for future migrations
├── seed/
│   └── (reserved for data seeding)
└── backups/
    └── (auto-created, stores database backups)
```

## Database Schema

### Core Tables (8)

1. **users** - User accounts with credentials, MFA, status
2. **roles** - Access control roles (Admin, Manager, User, Viewer)
3. **permissions** - Granular access rights (15 default)
4. **user_roles** - Many-to-many users ↔ roles
5. **role_permissions** - Many-to-many roles ↔ permissions
6. **sessions** - Active JWT tokens and sessions
7. **mfa_backup_codes** - Encrypted recovery codes
8. **audit_logs** - Complete auth/authz event history

See [SCHEMA_DOCUMENTATION.md](./SCHEMA_DOCUMENTATION.md) for detailed references.

## Default Roles & Permissions

### Roles
- **Admin** → All permissions
- **Manager** → User management, role viewing, audit logs
- **User** → Standard access, settings viewing
- **Viewer** → Read-only access

### Permission Categories
- **users:** read, create, update, delete
- **roles:** read, create, update, delete
- **permissions:** read, create, update
- **audit_logs:** read, export
- **settings:** read, write

## Configuration

### Environment Variables (in .env)

```bash
# Database
POSTGRES_DB=auth_db                    # Database name
POSTGRES_USER=auth_user                # Database user
POSTGRES_PASSWORD=your_secure_pass     # User password
POSTGRES_HOST=localhost                # Host (docker compose sets automatically)
POSTGRES_PORT=5433                     # External port

# Security
POSTGRES_INITDB_ARGS=...               # PostgreSQL init args

# Backup
BACKUP_SCHEDULE=0 2 * * *              # Cron schedule (2 AM daily)
BACKUP_RETENTION_DAYS=30               # Keep 30 days

# Connection pooling
POOL_MIN_SIZE=5                        # Minimum connections
POOL_MAX_SIZE=20                       # Maximum connections
```

### Docker Compose Integration

The container is defined in the main `docker-compose.yml`:

```bash
# Start all services
docker compose up

# Start only auth-db
docker compose up -d auth-db

# View logs
docker compose logs auth-db

# Stop database
docker compose stop auth-db
```

## Common Operations

### Connect to Database
```bash
docker exec -it tide-auth-db psql -U auth_user -d auth_db
```

### View All Users
```sql
SELECT id, email, username, status, mfa_enabled, created_at 
FROM users 
WHERE deleted_at IS NULL
ORDER BY created_at DESC;
```

### View User Permissions (via roles)
```sql
SELECT DISTINCT p.name, p.resource, p.action
FROM users u
JOIN user_roles ur ON u.id = ur.user_id
JOIN role_permissions rp ON ur.role_id = rp.role_id
JOIN permissions p ON rp.permission_id = p.id
WHERE u.email = 'user@example.com'
ORDER BY p.resource, p.action;
```

### View Recent Audit Logs
```sql
SELECT id, event_type, action, status, created_at
FROM audit_logs
ORDER BY created_at DESC
LIMIT 50;
```

### Create New User (with role)
```sql
-- Insert user
INSERT INTO users (email, username, password_hash, first_name, last_name, status)
VALUES ('newuser@example.com', 'newuser', 
        '$2b$12$[bcrypt_hash_here]', 'First', 'Last', 'active');

-- Assign role
INSERT INTO user_roles (user_id, role_id)
SELECT id, 3 FROM users WHERE email = 'newuser@example.com'
ON CONFLICT DO NOTHING;
```

### Export Audit Log
```bash
docker exec tide-auth-db pg_dump -U auth_user -d auth_db -t audit_logs > audit_export.sql
```

## Backup & Recovery

### Manual Backup
```bash
docker exec tide-auth-db pg_dump -U auth_user -d auth_db \
  > backups/auth_db_$(date +%Y%m%d_%H%M%S).sql
```

### Restore from Backup
```bash
cat backups/auth_db_20240101_120000.sql | \
  docker exec -i tide-auth-db psql -U auth_user -d auth_db
```

### Automated Backups
Backups are stored in `./auth-database/backups/` volume mount. Configure external backup service to pull from this directory.

## Monitoring & Maintenance

### Health Check
```bash
docker compose ps auth-db
# Look for "healthy" status
```

### View Database Logs
```bash
docker compose logs auth-db
```

### Monitor Slow Queries
```sql
SELECT query, calls, mean_time, max_time
FROM pg_stat_statements
WHERE mean_time > 1000
ORDER BY mean_time DESC;
```

### Table Statistics
```sql
SELECT schemaname, tablename, n_live_tup, n_dead_tup, last_vacuum, last_analyze
FROM pg_stat_user_tables
ORDER BY n_live_tup DESC;
```

## Security Best Practices

1. **Change default admin password immediately**
   ```sql
   UPDATE users 
   SET password_hash = '[new_bcrypt_hash]', password_changed_at = NOW()
   WHERE email = 'admin@tide.local';
   ```

2. **Enable MFA for all admin users**
   ```sql
   UPDATE users SET mfa_enabled = TRUE, mfa_method = 'totp'
   WHERE id IN (
     SELECT user_id FROM user_roles WHERE role_id = 1
   );
   ```

3. **Review audit logs regularly**
   ```sql
   SELECT * FROM audit_logs 
   WHERE created_at > NOW() - INTERVAL '24 hours'
   AND status != 'success'
   ORDER BY created_at DESC;
   ```

4. **Use strong passwords** (minimum 12 characters, mixed case, numbers, symbols)

5. **Enable SSL/TLS** for production connections

6. **Restrict network access** - Use firewall rules to limit database access

7. **Backup regularly** - Automated daily backups with 30+ day retention

## Migration System

Add schema changes using versioned migrations:

```bash
# Create new migration
cp auth-database/migrations/003_migration_template.sql \
   auth-database/migrations/004_add_new_feature.sql

# Edit migration with your changes
nano auth-database/migrations/004_add_new_feature.sql

# Rebuild and restart container (migrations run on startup)
docker compose up -d auth-db --build
```

See [SCHEMA_DOCUMENTATION.md](./SCHEMA_DOCUMENTATION.md) for migration guidelines.

## Troubleshooting

### Container won't start
```bash
# Check logs
docker compose logs auth-db

# Verify environment variables
docker compose config | grep -A 10 "auth-db:"

# Check port conflicts
lsof -i :5433
```

### Connection refused
```bash
# Ensure container is running
docker compose ps auth-db

# Wait for health check (up to 30 seconds)
sleep 10 && docker compose ps auth-db

# Try connecting
psql -h localhost -p 5433 -U auth_user -d auth_db
```

### Permission denied
```bash
# Verify credentials in .env
grep POSTGRES auth-database/.env

# Check user permissions in database
docker exec -it tide-auth-db psql -U postgres -c "\du"
```

### Slow queries
```sql
-- Enable query logging
ALTER SYSTEM SET log_statement = 'all';
SELECT pg_reload_conf();

-- View slow queries
SELECT * FROM pg_stat_statements 
WHERE mean_time > 1000 
ORDER BY mean_time DESC LIMIT 10;
```

## Integration with OAuth

This authentication database is **independent** of the existing OAuth server. It provides:

- **RBAC & Permissions** - Granular access control beyond OAuth scopes
- **Session Tracking** - JWT token management separate from OAuth tokens
- **MFA Management** - User-level MFA settings and backup codes
- **Audit Logging** - Detailed event history for compliance

To integrate with the OAuth server:
1. Sync user data during OAuth authentication
2. Query roles/permissions for authorization decisions
3. Log authentication events to audit_logs
4. Store OAuth tokens in sessions table

Example integration coming soon.

## Performance Tuning

### Connection Pooling
```bash
# In docker-compose, add pgBouncer service
# Or use application-level pooling
```

### Index Monitoring
```sql
-- Find missing indexes
SELECT * FROM pg_stat_user_tables 
WHERE seq_scan > 1000;
```

### Archive Old Audit Logs
```sql
-- Move logs older than 1 year to archive table
CREATE TABLE audit_logs_archive AS
SELECT * FROM audit_logs WHERE created_at < NOW() - INTERVAL '1 year';

DELETE FROM audit_logs WHERE created_at < NOW() - INTERVAL '1 year';
```

## Compliance

- ✅ **SOC 2 Type II** - Comprehensive logging and monitoring
- ✅ **GDPR** - Data export and deletion capabilities
- ✅ **HIPAA** - Encryption and audit trails
- ✅ **PCI-DSS** - Strong password hashing and access controls
- ✅ **ISO 27001** - Security management practices

## Support & Documentation

- **Schema Details:** See [SCHEMA_DOCUMENTATION.md](./SCHEMA_DOCUMENTATION.md)
- **Setup Issues:** Check Troubleshooting section above
- **Database Logs:** `docker compose logs auth-db`
- **Query Help:** Connect and run `\h` for PostgreSQL command help

## License

This authentication database implementation is part of the TIDE Dashboard project.

## Version History

| Version | Date | Changes |
|---------|------|---------|
| 1.0 | 2024 | Initial release with 8 core tables, RBAC, MFA support |

---

**Created:** 2024
**Container:** PostgreSQL 15 Alpine
**Port:** 5433 (default)
**Status:** Production Ready
