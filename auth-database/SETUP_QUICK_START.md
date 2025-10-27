# Auth Database - Quick Start Guide

## 60-Second Setup

```bash
# 1. Start the database
docker compose up -d auth-db

# 2. Wait for health check (should show "healthy" in ~20 seconds)
docker compose ps auth-db

# 3. Connect to database
docker exec -it tide-auth-db psql -U auth_user -d auth_db

# 4. Test default admin user
SELECT email, username, status FROM users WHERE email = 'admin@tide.local';
```

Expected output:
```
       email        | username |      status      
-------------------+----------+------------------
 admin@tide.local   | admin    | pending_activation
```

## Default Credentials

⚠️ **Change immediately!**

```
Email:    admin@tide.local
Username: admin
Password: TempPassword123!
Role:     Admin (full system access)
```

## What's Included

### ✅ 8 Core Tables
- **users** - User accounts with MFA settings
- **roles** - 4 predefined roles (Admin, Manager, User, Viewer)
- **permissions** - 15 granular permissions
- **user_roles** - Users ↔ Roles mapping
- **role_permissions** - Roles ↔ Permissions mapping
- **sessions** - JWT token tracking
- **mfa_backup_codes** - 2FA recovery codes
- **audit_logs** - Complete event history

### ✅ Security Features
- Bcrypt password hashing
- Encrypted MFA secrets
- Session revocation
- Comprehensive audit logging
- Role-based access control (RBAC)
- Encrypted backup codes

### ✅ 4 Default Roles

| Role | Access Level | Use Case |
|------|-------------|----------|
| **Admin** | Full access | System administrators |
| **Manager** | User management | Team leads, moderators |
| **User** | Standard access | Regular users |
| **Viewer** | Read-only | Stakeholders, auditors |

### ✅ 15 Permissions
```
users:read, users:create, users:update, users:delete
roles:read, roles:create, roles:update, roles:delete
permissions:read, permissions:create, permissions:update
audit_logs:read, audit_logs:export
settings:read, settings:write
```

## Directory Structure

```
auth-database/
├── Dockerfile                    # Container definition
├── README.md                     # Full documentation
├── SCHEMA_DOCUMENTATION.md       # Detailed schema reference
├── SETUP_QUICK_START.md         # This file
├── .env.example                 # Environment template
├── .gitignore                   # Git ignore rules
├── docker-compose.yml           # Optional standalone compose
├── init-scripts/
│   ├── 001_initial_schema.sql  # Schema with 8 tables
│   └── 002_seed_data.sql       # Default roles, permissions, admin
├── migrations/
│   └── 003_migration_template.sql  # Template for future changes
├── scripts/
│   ├── backup.sh               # Backup script
│   └── restore.sh              # Restore script
└── backups/                    # Auto-created backup volume
```

## Common Tasks

### Connect to Database
```bash
docker exec -it tide-auth-db psql -U auth_user -d auth_db
```

### List All Users
```sql
SELECT id, email, username, status, created_at 
FROM users 
WHERE deleted_at IS NULL;
```

### View User Roles
```sql
SELECT u.email, r.name, r.description
FROM users u
JOIN user_roles ur ON u.id = ur.user_id
JOIN roles r ON ur.role_id = r.id
WHERE u.email = 'admin@tide.local';
```

### View User Permissions
```sql
SELECT DISTINCT p.name, p.resource, p.action
FROM users u
JOIN user_roles ur ON u.id = ur.user_id
JOIN role_permissions rp ON ur.role_id = rp.role_id
JOIN permissions p ON rp.permission_id = p.id
WHERE u.email = 'admin@tide.local'
ORDER BY p.resource, p.action;
```

### Create New User
```sql
-- Add user
INSERT INTO users (email, username, password_hash, status)
VALUES ('user@example.com', 'newuser', 
        '$2b$12$[bcrypt_hash]', 'active');

-- Assign role (3 = User role)
INSERT INTO user_roles (user_id, role_id)
SELECT id, 3 FROM users WHERE email = 'user@example.com';
```

### View Recent Audit Logs
```sql
SELECT id, event_type, action, status, created_at
FROM audit_logs
ORDER BY created_at DESC
LIMIT 20;
```

## Essential Configuration

### Change Admin Password
```sql
UPDATE users 
SET password_hash = '$2b$12$[new_bcrypt_hash]', 
    password_changed_at = NOW(),
    status = 'active'
WHERE email = 'admin@tide.local';
```

### Enable MFA for Admin
```sql
UPDATE users 
SET mfa_enabled = TRUE, mfa_method = 'totp'
WHERE id IN (
  SELECT user_id FROM user_roles WHERE role_id = 1
);
```

### View System Status
```sql
-- Check total users
SELECT 'Total Users' as metric, COUNT(*) as count FROM users WHERE deleted_at IS NULL
UNION ALL
-- Check active sessions
SELECT 'Active Sessions', COUNT(*) FROM sessions WHERE revoked_at IS NULL AND expires_at > NOW()
UNION ALL
-- Check MFA enabled
SELECT 'MFA Enabled Users', COUNT(*) FROM users WHERE mfa_enabled = TRUE
UNION ALL
-- Check admin users
SELECT 'Admin Users', COUNT(DISTINCT u.id) FROM users u
  JOIN user_roles ur ON u.id = ur.user_id
  WHERE ur.role_id = 1 AND u.deleted_at IS NULL;
```

## Backup & Recovery

### Create Backup
```bash
# Using provided script
bash auth-database/scripts/backup.sh auth-database/backups 30

# Manual backup
docker exec tide-auth-db pg_dump -U auth_user -d auth_db > backup.sql
```

### Restore Backup
```bash
# Using provided script
bash auth-database/scripts/restore.sh auth-database/backups/auth_db_20240101_120000.sql.gz

# Manual restore
cat backup.sql | docker exec -i tide-auth-db psql -U auth_user -d auth_db
```

## Integration Example

Once set up, you can integrate with your application:

```javascript
// Example: Check user permissions before API call
async function checkPermission(userId, requiredPermission) {
  const query = `
    SELECT p.name
    FROM users u
    JOIN user_roles ur ON u.id = ur.user_id
    JOIN role_permissions rp ON ur.role_id = rp.role_id
    JOIN permissions p ON rp.permission_id = p.id
    WHERE u.id = $1 AND p.name = $2
  `;
  
  const result = await db.query(query, [userId, requiredPermission]);
  return result.rows.length > 0;
}

// Example: Log authentication event
async function logAuthEvent(userId, eventType, success) {
  const query = `
    INSERT INTO audit_logs 
    (user_id, event_type, action, status, ip_address, user_agent)
    VALUES ($1, $2, 'authenticate', $3, $4, $5)
  `;
  
  await db.query(query, [
    userId,
    eventType,
    success ? 'success' : 'failure',
    req.ip,
    req.get('user-agent')
  ]);
}
```

## Monitoring

### Health Check
```bash
docker compose ps auth-db
# Should show: "healthy"
```

### View Container Logs
```bash
docker compose logs auth-db -f
```

### Check Database Size
```sql
SELECT pg_size_pretty(pg_database_size('auth_db'));
```

### Monitor Slow Queries
```sql
-- Enable query logging
ALTER SYSTEM SET log_statement = 'all';
SELECT pg_reload_conf();

-- View slow queries
SELECT query, calls, mean_time, max_time
FROM pg_stat_statements
WHERE mean_time > 1000
ORDER BY mean_time DESC
LIMIT 10;
```

## Troubleshooting

### Container won't start
```bash
# Check logs
docker compose logs auth-db

# Verify image built
docker image ls | grep postgres
```

### Can't connect
```bash
# Verify container is running
docker compose ps auth-db

# Check if port is available
lsof -i :5433

# Try connecting with longer timeout
psql -h localhost -p 5433 -U auth_user -d auth_db --connect-timeout=10
```

### Permission denied on connect
```bash
# Verify credentials
cat auth-database/.env | grep POSTGRES

# Check user exists
docker exec tide-auth-db psql -U postgres -c "\du auth_user"
```

## Next Steps

1. **Change admin password** - Don't use default credentials
2. **Enable MFA** - Secure admin account with TOTP
3. **Create users** - Add application users with appropriate roles
4. **Test permissions** - Verify RBAC working as expected
5. **Set up backups** - Automated daily backups recommended
6. **Configure monitoring** - Set up alerts for failed auth events

## Additional Resources

- **Full Documentation:** [SCHEMA_DOCUMENTATION.md](./SCHEMA_DOCUMENTATION.md)
- **Complete Setup Guide:** [README.md](./README.md)
- **Migration Guide:** See init-scripts/003_migration_template.sql
- **Backup/Restore:** Use scripts/backup.sh and scripts/restore.sh

## Support

For issues:
1. Check logs: `docker compose logs auth-db`
2. Verify settings: `docker compose config | grep -A 10 auth-db`
3. Review documentation: [SCHEMA_DOCUMENTATION.md](./SCHEMA_DOCUMENTATION.md)
4. Check migrations: `SELECT * FROM migration_tracker;`

---

**Status:** ✅ Production Ready  
**PostgreSQL Version:** 15 Alpine  
**Default Port:** 5433  
**Backup Schedule:** Daily (configurable)  
**Last Updated:** 2024
