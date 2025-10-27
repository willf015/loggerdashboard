-- =====================================================================
-- SEED DATA - Initial roles, permissions, and admin user
-- =====================================================================
-- This script inserts default system data needed for the application to function

-- =====================================================================
-- INSERT ROLES (4 predefined roles)
-- =====================================================================
INSERT INTO roles (id, name, description, is_system) VALUES
  (1, 'Admin', 'Full system access - can manage users, roles, and system settings', TRUE),
  (2, 'Manager', 'Can manage team members, view reports, and moderate content', TRUE),
  (3, 'User', 'Standard user access - can create and manage own resources', TRUE),
  (4, 'Viewer', 'Read-only access - can view data but cannot make changes', TRUE)
ON CONFLICT (name) DO NOTHING;

-- Reset sequence after bulk insert
SELECT setval('roles_id_seq', (SELECT MAX(id) FROM roles) + 1);

-- =====================================================================
-- INSERT PERMISSIONS (15 granular permissions)
-- =====================================================================
INSERT INTO permissions (name, description, resource, action) VALUES
  ('users:read', 'Read user information', 'users', 'read'),
  ('users:create', 'Create new users', 'users', 'create'),
  ('users:update', 'Update user information', 'users', 'update'),
  ('users:delete', 'Delete user accounts', 'users', 'delete'),
  
  ('roles:read', 'Read role definitions', 'roles', 'read'),
  ('roles:create', 'Create new roles', 'roles', 'create'),
  ('roles:update', 'Update role definitions', 'roles', 'update'),
  ('roles:delete', 'Delete roles', 'roles', 'delete'),
  
  ('permissions:read', 'Read permission definitions', 'permissions', 'read'),
  ('permissions:create', 'Create new permissions', 'permissions', 'create'),
  ('permissions:update', 'Update permissions', 'permissions', 'update'),
  
  ('audit_logs:read', 'Read audit logs', 'audit_logs', 'read'),
  ('audit_logs:export', 'Export audit logs', 'audit_logs', 'export'),
  
  ('settings:read', 'Read system settings', 'settings', 'read'),
  ('settings:write', 'Modify system settings', 'settings', 'write')
ON CONFLICT (name) DO NOTHING;

-- =====================================================================
-- MAP PERMISSIONS TO ROLES
-- =====================================================================

-- Admin: All permissions
INSERT INTO role_permissions (role_id, permission_id)
SELECT 1, id FROM permissions
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Manager: Users (read, create, update), roles (read), audit logs (read), settings (read)
INSERT INTO role_permissions (role_id, permission_id)
SELECT 2, id FROM permissions 
WHERE name IN (
  'users:read', 'users:create', 'users:update',
  'roles:read',
  'permissions:read',
  'audit_logs:read',
  'settings:read'
)
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- User: Users (read own), settings (read)
INSERT INTO role_permissions (role_id, permission_id)
SELECT 3, id FROM permissions
WHERE name IN (
  'users:read',
  'permissions:read',
  'settings:read'
)
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- Viewer: Read-only access
INSERT INTO role_permissions (role_id, permission_id)
SELECT 4, id FROM permissions
WHERE name IN (
  'users:read',
  'roles:read',
  'permissions:read',
  'settings:read'
)
ON CONFLICT (role_id, permission_id) DO NOTHING;

-- =====================================================================
-- CREATE INITIAL ADMIN USER
-- =====================================================================
-- IMPORTANT: Change this password on first login!
-- Default credentials: admin@tide.local / TempPassword123!

INSERT INTO users (
  email, username, password_hash, first_name, last_name, 
  status, mfa_enabled, password_changed_at
) VALUES (
  'admin@tide.local',
  'admin',
  -- Hash of "TempPassword123!" using bcrypt
  -- This is a placeholder - should be replaced with actual bcrypt hash
  '$2b$12$placeholder.bcrypt.hash.change.on.first.login.do.not.use.in.prod',
  'System',
  'Administrator',
  'pending_activation',
  FALSE,
  CURRENT_TIMESTAMP
)
ON CONFLICT (email) DO NOTHING;

-- Assign Admin role to admin user
INSERT INTO user_roles (user_id, role_id)
SELECT id, 1 FROM users WHERE email = 'admin@tide.local'
ON CONFLICT (user_id, role_id) DO NOTHING;

-- =====================================================================
-- AUDIT LOG ENTRY - Database initialization
-- =====================================================================
INSERT INTO audit_logs (
  event_type, resource_type, action, 
  new_values, status
) VALUES (
  'database_initialized',
  'system',
  'initialize',
  jsonb_build_object(
    'roles_created', (SELECT COUNT(*) FROM roles),
    'permissions_created', (SELECT COUNT(*) FROM permissions),
    'admin_user_created', EXISTS(SELECT 1 FROM users WHERE email = 'admin@tide.local')
  ),
  'success'
);

-- =====================================================================
-- RECORD MIGRATION
-- =====================================================================
INSERT INTO migration_tracker (migration_name, checksum)
VALUES ('002_seed_data.sql', 'seed-v1')
ON CONFLICT (migration_name) DO NOTHING;
