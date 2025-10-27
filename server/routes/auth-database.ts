import express from 'express';
import { authMiddleware } from '../auth/middleware';

const router = express.Router();

// Apply authentication middleware to all routes
router.use(authMiddleware);

// Helper to connect to auth database
const getAuthDbConnection = async () => {
  // Using environment variables from .env or docker-compose
  const connectionString = `postgresql://${process.env.AUTH_DB_USER || 'auth_user'}:${process.env.AUTH_DB_PASSWORD || 'auth_password_123'}@${process.env.AUTH_DB_HOST || 'localhost'}:${process.env.AUTH_DB_PORT || 5433}/${process.env.AUTH_DB_NAME || 'auth_db'}`;
  
  const pg = require('pg');
  const client = new pg.Client(connectionString);
  await client.connect();
  return client;
};

// GET /api/auth-database/stats - Get database statistics
router.get('/stats', async (req, res) => {
  try {
    const client = await getAuthDbConnection();
    
    try {
      const queries = [
        { name: 'totalUsers', query: 'SELECT COUNT(*) as count FROM users WHERE deleted_at IS NULL' },
        { name: 'activeUsers', query: 'SELECT COUNT(*) as count FROM users WHERE status = \'active\' AND deleted_at IS NULL' },
        { name: 'totalRoles', query: 'SELECT COUNT(*) as count FROM roles' },
        { name: 'totalPermissions', query: 'SELECT COUNT(*) as count FROM permissions' },
        { name: 'activeSessions', query: 'SELECT COUNT(*) as count FROM sessions WHERE revoked_at IS NULL AND expires_at > NOW()' },
        { name: 'mfaEnabledUsers', query: 'SELECT COUNT(*) as count FROM users WHERE mfa_enabled = TRUE AND deleted_at IS NULL' },
        { name: 'adminUsers', query: 'SELECT COUNT(DISTINCT u.id) as count FROM users u JOIN user_roles ur ON u.id = ur.user_id WHERE ur.role_id = 1 AND u.deleted_at IS NULL' },
        { name: 'auditLogsCount', query: 'SELECT COUNT(*) as count FROM audit_logs' },
        { name: 'databaseSize', query: 'SELECT pg_size_pretty(pg_database_size(current_database())) as size' },
      ];

      const stats: any = {};
      
      for (const q of queries) {
        const result = await client.query(q.query);
        if (q.name === 'databaseSize') {
          stats[q.name] = result.rows[0].size;
        } else {
          stats[q.name] = parseInt(result.rows[0].count || 0);
        }
      }

      res.json(stats);
    } finally {
      await client.end();
    }
  } catch (error) {
    console.error('Auth database stats error:', error);
    res.status(500).json({ error: 'Failed to fetch database statistics' });
  }
});

// GET /api/auth-database/users - Get all users
router.get('/users', async (req, res) => {
  try {
    const client = await getAuthDbConnection();
    
    try {
      const result = await client.query(`
        SELECT 
          id, 
          email, 
          username, 
          status, 
          mfa_enabled, 
          created_at, 
          last_login
        FROM users 
        WHERE deleted_at IS NULL
        ORDER BY created_at DESC
      `);

      res.json(result.rows);
    } finally {
      await client.end();
    }
  } catch (error) {
    console.error('Auth database users error:', error);
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

// GET /api/auth-database/roles - Get all roles with permission counts
router.get('/roles', async (req, res) => {
  try {
    const client = await getAuthDbConnection();
    
    try {
      const result = await client.query(`
        SELECT 
          r.id, 
          r.name, 
          r.description, 
          r.is_system,
          COUNT(rp.permission_id) as permission_count
        FROM roles r
        LEFT JOIN role_permissions rp ON r.id = rp.role_id
        GROUP BY r.id, r.name, r.description, r.is_system
        ORDER BY r.is_system DESC, r.name
      `);

      const roles = result.rows.map(row => ({
        ...row,
        permissionCount: parseInt(row.permission_count)
      }));

      res.json(roles);
    } finally {
      await client.end();
    }
  } catch (error) {
    console.error('Auth database roles error:', error);
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
});

// GET /api/auth-database/permissions - Get all permissions
router.get('/permissions', async (req, res) => {
  try {
    const client = await getAuthDbConnection();
    
    try {
      const result = await client.query(`
        SELECT 
          id, 
          name, 
          resource, 
          action
        FROM permissions
        ORDER BY resource, action
      `);

      res.json(result.rows);
    } finally {
      await client.end();
    }
  } catch (error) {
    console.error('Auth database permissions error:', error);
    res.status(500).json({ error: 'Failed to fetch permissions' });
  }
});

// GET /api/auth-database/audit-logs - Get recent audit logs
router.get('/audit-logs', async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit as string) || 50, 1000);
    
    const client = await getAuthDbConnection();
    
    try {
      const result = await client.query(`
        SELECT 
          id, 
          user_id, 
          event_type, 
          action, 
          status, 
          created_at
        FROM audit_logs
        ORDER BY created_at DESC
        LIMIT $1
      `, [limit]);

      res.json(result.rows);
    } finally {
      await client.end();
    }
  } catch (error) {
    console.error('Auth database audit logs error:', error);
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
});

// GET /api/auth-database/user-roles - Get users with their roles
router.get('/user-roles', async (req, res) => {
  try {
    const client = await getAuthDbConnection();
    
    try {
      const result = await client.query(`
        SELECT 
          u.id,
          u.email,
          u.username,
          string_agg(r.name, ', ' ORDER BY r.name) as roles
        FROM users u
        LEFT JOIN user_roles ur ON u.id = ur.user_id
        LEFT JOIN roles r ON ur.role_id = r.id
        WHERE u.deleted_at IS NULL
        GROUP BY u.id, u.email, u.username
        ORDER BY u.email
      `);

      res.json(result.rows);
    } finally {
      await client.end();
    }
  } catch (error) {
    console.error('Auth database user roles error:', error);
    res.status(500).json({ error: 'Failed to fetch user roles' });
  }
});

// GET /api/auth-database/role-permissions/:roleId - Get permissions for a specific role
router.get('/role-permissions/:roleId', async (req, res) => {
  try {
    const { roleId } = req.params;
    
    const client = await getAuthDbConnection();
    
    try {
      const result = await client.query(`
        SELECT 
          p.id,
          p.name,
          p.resource,
          p.action
        FROM role_permissions rp
        JOIN permissions p ON rp.permission_id = p.id
        WHERE rp.role_id = $1
        ORDER BY p.resource, p.action
      `, [roleId]);

      res.json(result.rows);
    } finally {
      await client.end();
    }
  } catch (error) {
    console.error('Auth database role permissions error:', error);
    res.status(500).json({ error: 'Failed to fetch role permissions' });
  }
});

// GET /api/auth-database/sessions - Get active sessions
router.get('/sessions', async (req, res) => {
  try {
    const client = await getAuthDbConnection();
    
    try {
      const result = await client.query(`
        SELECT 
          s.id,
          s.user_id,
          u.email,
          u.username,
          s.ip_address,
          s.created_at,
          s.expires_at,
          s.revoked_at
        FROM sessions s
        LEFT JOIN users u ON s.user_id = u.id
        ORDER BY s.created_at DESC
        LIMIT 100
      `);

      res.json(result.rows);
    } finally {
      await client.end();
    }
  } catch (error) {
    console.error('Auth database sessions error:', error);
    res.status(500).json({ error: 'Failed to fetch sessions' });
  }
});

// GET /api/auth-database/health - Check database connection
router.get('/health', async (req, res) => {
  try {
    const client = await getAuthDbConnection();
    
    try {
      const result = await client.query('SELECT 1');
      res.json({ status: 'connected', message: 'Auth database is connected and operational' });
    } finally {
      await client.end();
    }
  } catch (error) {
    console.error('Auth database health check error:', error);
    res.status(503).json({ status: 'error', message: 'Cannot connect to auth database' });
  }
});

export default router;
