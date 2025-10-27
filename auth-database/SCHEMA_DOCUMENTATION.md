# Authentication Database Schema Documentation

## Overview

This PostgreSQL 15+ database implements a secure, audit-enabled authentication system with:
- **Role-Based Access Control (RBAC)** - Flexible permission management
- **Multi-Factor Authentication (MFA)** - TOTP, Email, or SMS support
- **Audit Logging** - Complete history of all authentication/authorization events
- **Session Management** - JWT token tracking and revocation
- **Account Recovery** - Encrypted backup codes for MFA recovery

---

## Entity Relationship Diagram (ERD)

```
┌─────────────┐
│   ROLES     │
├─────────────┤
│ id (PK)     │
│ name        │
│ description │
│ is_system   │
└──────┬──────┘
       │
       ├──────────────────┐
       │                  │
       ▼                  ▼
┌──────────────────┐  ┌──────────────────┐
│ ROLE_PERMISSIONS │  │  USER_ROLES      │
├──────────────────┤  ├──────────────────┤
│ role_id (FK)     │  │ user_id (FK)     │
│ permission_id(FK)│  │ role_id (FK)     │
└──────────────────┘  └──────┬───────────┘
       │                      │
       │                      ▼
       │              ┌─────────────┐
       │              │    USERS    │
       │              ├─────────────┤
       │              │ id (PK)     │
       │              │ email       │
       │              │ username    │
       │              │ password_hash
       │              │ mfa_enabled │
       │              │ status      │
       │              └──────���──────┘
       │                     │
       │            ┌────────┴───────────┐
       │            │                    │
       │            ▼                    ▼
       │      ┌──────────────┐    ┌──────────────────┐
       │      │  SESSIONS    │    │ MFA_BACKUP_CODES │
       │      ├──────────────┤    ├──────────────────┤
       │      │ id (PK)      │    │ id (PK)          │
       │      │ user_id (FK) │    │ user_id (FK)     │
       │      │ token_hash   │    │ code_hash        │
       │      │ expires_at   │    │ used_at          │
       │      └──────────────┘    └──────────────────┘
       │
       ▼
┌──────────────────┐
│  PERMISSIONS     │
├──────────────────┤
│ id (PK)          │
│ name             │
│ resource         │
│ action           │
└──────────────────┘

AUDIT_LOGS (Not shown, logs all changes)
├─ user_id (FK) → USERS
├─ timestamp
├─ action
└─ old_values / new_values
```

---

## Table Reference

### 1. **USERS** - User Accounts with Credentials & MFA Settings

| Column | Type | Notes |
|--------|------|-------|
| `id` | UUID | Primary Key, auto-generated |
| `email` | VARCHAR(255) | Unique, indexed |
| `username` | VARCHAR(100) | Unique, indexed |
| `password_hash` | VARCHAR(255) | bcrypt hash (never store plaintext) |
| `first_name` | VARCHAR(100) | Optional |
| `last_name` | VARCHAR(100) | Optional |
| `status` | VARCHAR(20) | active, inactive, suspended, pending_activation |
| `mfa_enabled` | BOOLEAN | Whether MFA is required |
| `mfa_method` | VARCHAR(20) | totp, email, or sms |
| `mfa_secret_encrypted` | BYTEA | Encrypted TOTP secret |
| `last_login` | TIMESTAMP | Timestamp of last successful login |
| `password_changed_at` | TIMESTAMP | For password rotation tracking |
| `created_at` | TIMESTAMP | Account creation time |
| `updated_at` | TIMESTAMP | Last modification time |
| `deleted_at` | TIMESTAMP | Soft delete marker (NULL = active) |

**Indexes:**
- `idx_users_email` - Quick email lookup
- `idx_users_username` - Quick username lookup
- `idx_users_status` - Status filtering
- `idx_users_created_at` - Timeline queries

**Security Notes:**
- Passwords stored as bcrypt hashes only
- MFA secrets encrypted at rest using pgcrypto
- Soft delete with `deleted_at` preserves audit trail
- Email and username unique only for active users

---

### 2. **ROLES** - Predefined Access Control Roles

| Column | Type | Notes |
|--------|------|-------|
| `id` | SERIAL | Primary Key |
| `name` | VARCHAR(50) | Unique, system role names |
| `description` | TEXT | Role purpose and capabilities |
| `is_system` | BOOLEAN | TRUE for built-in roles |
| `created_at` | TIMESTAMP | Creation timestamp |
| `updated_at` | TIMESTAMP | Last modification timestamp |

**Default Roles:**
1. **Admin** - Full system access, manage all resources
2. **Manager** - Team management, content moderation
3. **User** - Standard access, manage own resources
4. **Viewer** - Read-only access to permitted resources

**Indexes:**
- `idx_roles_name` - Quick role lookup

---

### 3. **PERMISSIONS** - Granular Access Rights

| Column | Type | Notes |
|--------|------|-------|
| `id` | SERIAL | Primary Key |
| `name` | VARCHAR(100) | Unique permission identifier |
| `description` | TEXT | Permission details |
| `resource` | VARCHAR(50) | Resource type (users, roles, settings) |
| `action` | VARCHAR(50) | Action type (read, create, update, delete) |
| `created_at` | TIMESTAMP | Creation timestamp |

**Permission Format:** `resource:action`

**Examples:**
- `users:read` - Read user data
- `users:create` - Create new users
- `audit_logs:export` - Export audit logs
- `settings:write` - Modify system settings

**Indexes:**
- `idx_permissions_resource` - Filter by resource
- `idx_permissions_action` - Filter by action
- `idx_permissions_resource_action` - Unique combination

**Default Permissions (15 total):**

| Resource | Actions |
|----------|---------|
| users | read, create, update, delete |
| roles | read, create, update, delete |
| permissions | read, create, update |
| audit_logs | read, export |
| settings | read, write |

---

### 4. **USER_ROLES** - Maps Users to Multiple Roles (Many-to-Many)

| Column | Type | Notes |
|--------|------|-------|
| `id` | SERIAL | Primary Key |
| `user_id` | UUID | FK → USERS (CASCADE delete) |
| `role_id` | INTEGER | FK → ROLES (CASCADE delete) |
| `assigned_at` | TIMESTAMP | When role was assigned |
| `assigned_by` | UUID | FK → USERS (who assigned it) |

**Purpose:** Allow users to have multiple roles (e.g., Admin + Manager)

**Constraints:**
- UNIQUE(user_id, role_id) - No duplicate role assignments
- Both FKs cascade on delete

**Indexes:**
- `idx_user_roles_user_id` - Find roles for a user
- `idx_user_roles_role_id` - Find users with a role

---

### 5. **ROLE_PERMISSIONS** - Maps Roles to Permissions (Many-to-Many)

| Column | Type | Notes |
|--------|------|-------|
| `id` | SERIAL | Primary Key |
| `role_id` | INTEGER | FK → ROLES (CASCADE delete) |
| `permission_id` | INTEGER | FK → PERMISSIONS (CASCADE delete) |
| `created_at` | TIMESTAMP | Assignment timestamp |

**Purpose:** Define which permissions belong to which roles

**Constraints:**
- UNIQUE(role_id, permission_id) - No duplicate assignments

**Indexes:**
- `idx_role_permissions_role_id` - Find permissions for a role
- `idx_role_permissions_permission_id` - Find roles with a permission

---

### 6. **SESSIONS** - Active JWT Tokens & Session Tracking

| Column | Type | Notes |
|--------|------|-------|
| `id` | UUID | Primary Key, session ID |
| `user_id` | UUID | FK → USERS (CASCADE delete) |
| `token_hash` | VARCHAR(255) | SHA-256 hash of JWT token |
| `ip_address` | INET | Client IP address |
| `user_agent` | TEXT | Browser/client info |
| `expires_at` | TIMESTAMP | Token expiration time |
| `revoked_at` | TIMESTAMP | Logout/revocation timestamp (NULL = active) |
| `created_at` | TIMESTAMP | Session creation time |

**Purpose:** Track active sessions and enable token revocation

**Indexes:**
- `idx_sessions_user_id` - Find sessions by user
- `idx_sessions_expires_at` - Clean up expired sessions
- `idx_sessions_revoked_at` - Filter active sessions (WHERE revoked_at IS NULL)
- `idx_sessions_created_at` - Timeline queries

**Notes:**
- Never store actual JWT tokens, only hashes
- Revocation works by checking `revoked_at IS NULL`
- Expired sessions can be cleaned up periodically

---

### 7. **MFA_BACKUP_CODES** - Encrypted Backup Codes for 2FA Recovery

| Column | Type | Notes |
|--------|------|-------|
| `id` | UUID | Primary Key |
| `user_id` | UUID | FK → USERS (CASCADE delete) |
| `code_hash` | VARCHAR(255) | SHA-256 hash of backup code |
| `used_at` | TIMESTAMP | When code was redeemed (NULL = unused) |
| `created_at` | TIMESTAMP | When codes were generated |

**Purpose:** Allow account recovery if MFA device is lost

**Constraints:**
- One-time use (marked with `used_at` timestamp)
- Store only hashes, never plaintext codes

**Indexes:**
- `idx_mfa_backup_codes_user_id` - Find codes for user
- `idx_mfa_backup_codes_used_at` - Find unused codes

**Usage:**
- Generate 10-16 codes when user enables MFA
- User stores in secure location
- Each code can only be used once
- Track usage with `used_at` timestamp

---

### 8. **AUDIT_LOGS** - Complete History of Auth/AuthZ Events

| Column | Type | Notes |
|--------|------|-------|
| `id` | BIGSERIAL | Primary Key (high volume) |
| `user_id` | UUID | FK → USERS (SET NULL on delete) |
| `event_type` | VARCHAR(100) | Type of event (login, permission_change, etc.) |
| `resource_type` | VARCHAR(100) | Resource affected (users, roles, permissions) |
| `resource_id` | VARCHAR(255) | ID of specific resource |
| `action` | VARCHAR(50) | Action performed (create, update, delete) |
| `old_values` | JSONB | Previous state (for updates) |
| `new_values` | JSONB | New state (for inserts/updates) |
| `ip_address` | INET | Client IP address |
| `user_agent` | TEXT | Browser/client info |
| `status` | VARCHAR(20) | success, failure, warning |
| `error_message` | TEXT | Error details if failed |
| `created_at` | TIMESTAMP | Event timestamp |

**Event Types:**
- `user_login` - Successful login
- `user_login_failed` - Failed login attempt
- `user_created` - User account created
- `user_modified` - User profile changed
- `user_deleted` - User deleted
- `mfa_enabled` - MFA activated
- `password_changed` - Password updated
- `permission_granted` - Permission assigned
- `permission_revoked` - Permission removed
- `role_created` - Role created
- `role_deleted` - Role deleted

**Indexes:**
- `idx_audit_logs_user_id` - Events by user
- `idx_audit_logs_event_type` - Events by type
- `idx_audit_logs_action` - Events by action
- `idx_audit_logs_created_at` - Timeline queries
- `idx_audit_logs_resource` - Events by resource

**Retention:** Recommended to keep 1-5 years per compliance requirements

---

### 9. **MIGRATION_TRACKER** - Track Applied Schema Migrations

| Column | Type | Notes |
|--------|------|-------|
| `id` | SERIAL | Primary Key |
| `migration_name` | VARCHAR(255) | Unique migration file name |
| `applied_at` | TIMESTAMP | When migration was applied |
| `checksum` | VARCHAR(255) | File checksum for validation |

**Purpose:** Prevent re-running migrations and track schema version

---

## Security Features

### Password Security
- Passwords hashed with **bcrypt** (minimum 12 rounds)
- Never store or log plaintext passwords
- Enforce minimum password complexity
- Require password change on first login for service accounts

### MFA Security
- TOTP secrets **encrypted at rest** using pgcrypto
- Support for email, SMS, and authenticator app methods
- Backup codes hashed and one-time-use only
- Secure recovery without storing recovery questions

### Session Management
- JWT tokens stored as **SHA-256 hashes** only
- Sessions can be revoked immediately via `revoked_at`
- Track IP address and user agent for anomaly detection
- Automatic expiration based on `expires_at`

### Audit Trail
- All user modifications logged automatically via trigger
- Immutable audit logs for compliance
- JSONB storage of before/after values
- Track who, what, when, where, and why

### Encryption
- Use PostgreSQL's **pgcrypto** extension
- Column-level encryption for sensitive data
- TLS/SSL for all database connections
- Encrypted backups recommended

### Row-Level Security (Optional)
```sql
-- Can be enabled per table as needed:
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY rls_user_isolation ON users
  USING (id = current_user_id());
```

---

## Setup & Configuration

### 1. Environment Variables
Create `.env` file from `.env.example`:
```bash
POSTGRES_DB=auth_db
POSTGRES_USER=auth_user
POSTGRES_PASSWORD=very_secure_password
AUTH_DB_PORT=5433
```

### 2. Start Container
```bash
docker compose up auth-db
```

### 3. Verify Health
```bash
docker compose ps auth-db
```

Should show: `healthy` status

### 4. Connect to Database
```bash
psql -h localhost -p 5433 -U auth_user -d auth_db
```

### 5. First-Time Setup
- Change admin password immediately
- Enable MFA for admin account
- Configure backup procedure
- Review and customize roles/permissions

---

## Maintenance

### Regular Tasks
- **Weekly:** Monitor slow queries, review error logs
- **Monthly:** Analyze table statistics, vacuum database
- **Quarterly:** Review audit logs for anomalies
- **Annually:** Review and update security policies

### Backup Strategy
```bash
# Manual backup
docker exec tide-auth-db pg_dump -U auth_user -d auth_db > backup.sql

# Restore from backup
cat backup.sql | docker exec -i tide-auth-db psql -U auth_user -d auth_db
```

### Scaling Considerations
- Add read replicas for high query load
- Implement connection pooling (PgBouncer)
- Archive old audit logs to separate table/storage
- Monitor slow queries and add indexes as needed

---

## Compliance & Standards

- **SOC 2 Type II:** Comprehensive audit logging
- **GDPR:** Right to deletion support (soft deletes), data export
- **HIPAA:** Encryption at rest and in transit, audit trails
- **PCI-DSS:** Strong password hashing, access controls
- **ISO 27001:** Information security management

---

## Support

For issues or questions:
1. Check PostgreSQL logs: `docker compose logs auth-db`
2. Verify migrations: `SELECT * FROM migration_tracker;`
3. Review audit logs: `SELECT * FROM audit_logs ORDER BY created_at DESC;`
4. Contact system administrator with database credentials

---

**Last Updated:** 2024
**Schema Version:** 1.0
**Database:** PostgreSQL 15+
