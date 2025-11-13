import { Request, Response } from 'express';
import { query } from '../lib/db';
import { AuthRequest } from '../auth/middleware';

/**
 * Check if user is admin
 */
const isAdmin = (req: AuthRequest): boolean => {
  const roles = (req.user as any)?.roles || [];
  return roles.includes('admin');
};

/**
 * Get default roles (Keycloak removed, using static list)
 */
const getDefaultRoles = (): string[] => {
  return ['admin', 'user', 'operator'];
};

/**
 * GET all available roles
 */
export const getAvailableRoles = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const defaultRolesArray = getDefaultRoles();

    const roles = defaultRolesArray.map(role => ({
      id: role,
      name: role.charAt(0).toUpperCase() + role.slice(1),
      description: `${role} role permissions`
    }));

    res.json(roles);
  } catch (error) {
    console.error('Error fetching roles:', error);
    res.status(500).json({ error: 'Failed to fetch roles' });
  }
};

/**
 * GET all available pages
 */
export const getAvailablePages = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const result = await query(
      'SELECT id, label, description, category FROM available_pages ORDER BY category, label'
    );
    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching pages:', error);
    res.status(500).json({ error: 'Failed to fetch pages' });
  }
};

/**
 * GET all role-page permissions (matrix view)
 */
export const getRolePagePermissions = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'Forbidden: Admin access required' });
      return;
    }

    // Default pages if database is empty
    const defaultPages = [
      { id: 'dashboard', label: 'Dashboard', description: 'Main dashboard overview', category: 'core' },
      { id: 'map_view', label: 'Map View', description: 'Network map visualization', category: 'core' },
      { id: 'system_config', label: 'System Configuration', description: 'System settings', category: 'admin' },
      { id: 'logs', label: 'Logs', description: 'System logs', category: 'monitoring' },
      { id: 'meshtastic', label: 'Meshtastic Network', description: 'Meshtastic management', category: 'network' },
      { id: 'lora_mesh', label: 'LoRa Mesh', description: 'LoRa mesh dashboard', category: 'network' },
      { id: 'auth_database', label: 'Auth Database', description: 'Authentication database', category: 'admin' },
      { id: 'user_management', label: 'User Management', description: 'Manage users', category: 'admin' },
    ];

    // Get default roles
    const defaultRolesArray = getDefaultRoles();

    // Try to get data from database
    let pagesResult = { rows: [] };
    let permissionsResult = { rows: [] };

    try {
      pagesResult = await query(
        'SELECT id, label, category FROM available_pages ORDER BY category, label'
      );
    } catch (err) {
      console.warn('Could not fetch pages from DB, using defaults:', err);
    }

    try {
      permissionsResult = await query(
        'SELECT role_name, page_id FROM role_page_permissions'
      );
    } catch (err) {
      console.warn('Could not fetch permissions from DB, starting with empty:', err);
    }

    // Use default roles
    const roles = defaultRolesArray;

    const pages = pagesResult.rows.length > 0
      ? pagesResult.rows
      : defaultPages;

    const permissionsMap = new Map();
    permissionsResult.rows.forEach(row => {
      const key = `${row.role_name}:${row.page_id}`;
      permissionsMap.set(key, true);
    });

    // If no permissions exist, provide sensible defaults
    if (permissionsResult.rows.length === 0) {
      roles.forEach(role => {
        if (role === 'admin') {
          // Admin gets all pages
          defaultPages.forEach(page => {
            permissionsMap.set(`${role}:${page.id}`, true);
          });
        } else if (role.includes('DoD') || role.includes('Manager')) {
          // DoD Viewer and Manager get most pages except sensitive admin pages
          ['dashboard', 'map_view', 'logs', 'meshtastic', 'lora_mesh'].forEach(pageId => {
            permissionsMap.set(`${role}:${pageId}`, true);
          });
        } else {
          // Non-DoD and other roles get basic pages
          ['dashboard', 'map_view', 'logs'].forEach(pageId => {
            permissionsMap.set(`${role}:${pageId}`, true);
          });
        }
      });
    }

    // Build matrix data
    const matrix = roles.map(role => ({
      role: role,
      pages: pages.map(page => ({
        pageId: page.id,
        pageName: page.label,
        category: page.category,
        hasAccess: permissionsMap.has(`${role}:${page.id}`)
      }))
    }));

    res.json({
      roles: roles,
      pages: pages,
      matrix: matrix
    });
  } catch (error) {
    console.error('Error fetching role-page permissions:', error);
    res.status(500).json({ error: 'Failed to fetch permissions' });
  }
};

/**
 * GRANT a page to a role (admin only)
 */
export const grantPageToRole = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'Forbidden: Admin access required' });
      return;
    }

    const { roleName, pageId } = req.body;

    if (!roleName || !pageId) {
      res.status(400).json({ error: 'roleName and pageId are required' });
      return;
    }

    // Verify page exists
    const pageCheck = await query('SELECT id FROM available_pages WHERE id = $1', [pageId]);
    if (pageCheck.rows.length === 0) {
      res.status(404).json({ error: 'Page not found' });
      return;
    }

    // Check if permission already exists
    const existingCheck = await query(
      'SELECT id FROM role_page_permissions WHERE role_name = $1 AND page_id = $2',
      [roleName, pageId]
    );

    if (existingCheck.rows.length > 0) {
      res.status(400).json({ error: 'Role already has access to this page' });
      return;
    }

    // Grant permission
    const result = await query(
      `INSERT INTO role_page_permissions (role_name, page_id)
       VALUES ($1, $2)
       RETURNING role_name, page_id, granted_at`,
      [roleName, pageId]
    );

    res.json({
      success: true,
      permission: result.rows[0]
    });
  } catch (error) {
    console.error('Error granting page to role:', error);
    res.status(500).json({ error: 'Failed to grant page access' });
  }
};

/**
 * REVOKE a page from a role (admin only)
 */
export const revokePageFromRole = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'Forbidden: Admin access required' });
      return;
    }

    const { roleName, pageId } = req.body;

    if (!roleName || !pageId) {
      res.status(400).json({ error: 'roleName and pageId are required' });
      return;
    }

    const result = await query(
      'DELETE FROM role_page_permissions WHERE role_name = $1 AND page_id = $2 RETURNING id',
      [roleName, pageId]
    );

    if (result.rows.length === 0) {
      res.status(404).json({ error: 'Permission not found' });
      return;
    }

    res.json({ success: true, message: 'Page access revoked' });
  } catch (error) {
    console.error('Error revoking page access:', error);
    res.status(500).json({ error: 'Failed to revoke page access' });
  }
};

/**
 * UPDATE all permissions for a role at once
 */
export const updateRolePagePermissions = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'Forbidden: Admin access required' });
      return;
    }

    const { roleName, pageIds } = req.body;

    if (!roleName || !Array.isArray(pageIds)) {
      res.status(400).json({ error: 'roleName and pageIds array are required' });
      return;
    }

    // Delete all existing permissions for this role
    await query('DELETE FROM role_page_permissions WHERE role_name = $1', [roleName]);

    // Insert new permissions
    if (pageIds.length > 0) {
      const placeholders = pageIds
        .map((_, i) => `($1, $${i + 2})`)
        .join(',');

      const values = [roleName, ...pageIds];

      const result = await query(
        `INSERT INTO role_page_permissions (role_name, page_id)
         VALUES ${placeholders}
         RETURNING role_name, page_id, granted_at`,
        values
      );

      res.json({
        success: true,
        grantedPages: result.rows.length,
        permissions: result.rows
      });
    } else {
      res.json({
        success: true,
        grantedPages: 0,
        permissions: []
      });
    }
  } catch (error) {
    console.error('Error updating role permissions:', error);
    res.status(500).json({ error: 'Failed to update permissions' });
  }
};
