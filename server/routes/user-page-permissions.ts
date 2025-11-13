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
    res.status(500).json({ error: 'Failed to fetch available pages' });
  }
};

/**
 * GET pages for a specific user (what pages they have access to)
 */
export const getUserPages = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { userId } = req.params;

    // Users can only see their own pages, admins can see anyone's
    if (!isAdmin(req) && req.user?.id !== userId) {
      res.status(403).json({ error: 'Forbidden: Cannot view other users pages' });
      return;
    }

    const result = await query(
      `SELECT upp.id, upp.page_id, ap.label, ap.description, ap.category, upp.granted_at
       FROM user_page_permissions upp
       JOIN available_pages ap ON upp.page_id = ap.id
       WHERE upp.user_id = $1
       ORDER BY ap.category, ap.label`,
      [userId]
    );

    res.json(result.rows);
  } catch (error) {
    console.error('Error fetching user pages:', error);
    res.status(500).json({ error: 'Failed to fetch user pages' });
  }
};

/**
 * GET all users and their page permissions (admin only)
 */
export const getAllUsersPagePermissions = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'Forbidden: Admin access required' });
      return;
    }

    const result = await query(
      `SELECT u.id, u.username, u.email, 
              array_agg(DISTINCT upp.page_id) as granted_pages,
              array_agg(DISTINCT upp.page_id) filter (where upp.page_id IS NOT NULL) as page_count
       FROM users u
       LEFT JOIN user_page_permissions upp ON u.id = upp.user_id
       WHERE u.deleted_at IS NULL AND u.id != $1
       GROUP BY u.id, u.username, u.email
       ORDER BY u.username`,
      [req.user?.id || '']
    );

    const users = result.rows.map(row => ({
      id: row.id,
      username: row.username,
      email: row.email,
      granted_pages: row.granted_pages || [],
      page_count: row.page_count ? row.page_count.length : 0
    }));

    res.json(users);
  } catch (error) {
    console.error('Error fetching all users page permissions:', error);
    res.status(500).json({ error: 'Failed to fetch user permissions' });
  }
};

/**
 * GRANT a page to a user (admin only)
 */
export const grantPageAccess = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'Forbidden: Admin access required' });
      return;
    }

    const { userId, pageId } = req.body;

    if (!userId || !pageId) {
      res.status(400).json({ error: 'userId and pageId are required' });
      return;
    }

    // Verify page exists
    const pageCheck = await query('SELECT id FROM available_pages WHERE id = $1', [pageId]);
    if (pageCheck.rows.length === 0) {
      res.status(404).json({ error: 'Page not found' });
      return;
    }

    // Verify user exists
    const userCheck = await query('SELECT id FROM users WHERE id = $1 AND deleted_at IS NULL', [userId]);
    if (userCheck.rows.length === 0) {
      res.status(404).json({ error: 'User not found' });
      return;
    }

    // Check if permission already exists
    const existingCheck = await query(
      'SELECT id FROM user_page_permissions WHERE user_id = $1 AND page_id = $2',
      [userId, pageId]
    );

    if (existingCheck.rows.length > 0) {
      res.status(400).json({ error: 'User already has access to this page' });
      return;
    }

    // Grant permission
    const result = await query(
      `INSERT INTO user_page_permissions (user_id, page_id, granted_by, description)
       VALUES ($1, $2, $3, $4)
       RETURNING id, user_id, page_id, granted_at`,
      [userId, pageId, req.user?.id || null, `Granted by ${req.user?.username || 'system'}`]
    );

    res.json({
      success: true,
      permission: result.rows[0]
    });
  } catch (error) {
    console.error('Error granting page access:', error);
    res.status(500).json({ error: 'Failed to grant page access' });
  }
};

/**
 * REVOKE page access from a user (admin only)
 */
export const revokePageAccess = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'Forbidden: Admin access required' });
      return;
    }

    const { userId, pageId } = req.body;

    if (!userId || !pageId) {
      res.status(400).json({ error: 'userId and pageId are required' });
      return;
    }

    const result = await query(
      'DELETE FROM user_page_permissions WHERE user_id = $1 AND page_id = $2 RETURNING id',
      [userId, pageId]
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
 * GRANT multiple pages to a user at once (admin only)
 */
export const grantMultiplePages = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'Forbidden: Admin access required' });
      return;
    }

    const { userId, pageIds } = req.body;

    if (!userId || !Array.isArray(pageIds) || pageIds.length === 0) {
      res.status(400).json({ error: 'userId and pageIds array are required' });
      return;
    }

    // First, remove all existing permissions for this user
    await query('DELETE FROM user_page_permissions WHERE user_id = $1', [userId]);

    // Then insert new ones
    const placeholders = pageIds
      .map((_, i) => `($1, $${i + 2}, $${pageIds.length + 2})`)
      .join(',');

    const values = [userId, ...pageIds, req.user?.id || null];

    const result = await query(
      `INSERT INTO user_page_permissions (user_id, page_id, granted_by)
       VALUES ${placeholders}
       RETURNING user_id, page_id, granted_at`,
      values
    );

    res.json({
      success: true,
      grantedPages: result.rows.length,
      permissions: result.rows
    });
  } catch (error) {
    console.error('Error granting multiple pages:', error);
    res.status(500).json({ error: 'Failed to grant page access' });
  }
};

/**
 * CHECK if user has access to a specific page
 * Used by frontend and backend to verify permissions
 */
export const checkPageAccess = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { pageId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      res.status(401).json({ hasAccess: false, error: 'Not authenticated' });
      return;
    }

    // Admin has access to everything
    const roles = (req.user as any)?.roles || [];
    if (roles.includes('admin')) {
      res.json({ hasAccess: true, reason: 'admin_role' });
      return;
    }

    // Check if user has specific page permission
    const result = await query(
      'SELECT id FROM user_page_permissions WHERE user_id = $1 AND page_id = $2 LIMIT 1',
      [userId, pageId]
    );

    const hasAccess = result.rows.length > 0;
    res.json({
      hasAccess,
      userId,
      pageId,
      reason: hasAccess ? 'explicit_grant' : 'no_permission'
    });
  } catch (error) {
    console.error('Error checking page access:', error);
    res.status(500).json({ hasAccess: false, error: 'Failed to check access' });
  }
};
