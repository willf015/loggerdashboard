import { Request, Response, NextFunction } from 'express';
import { query } from '../lib/db';
import { AuthRequest } from './middleware';

/**
 * Middleware to check if user has access to a specific page
 * Usage: app.use(requirePageAccess('dashboard'))
 */
export const requirePageAccess = (pageId: string) => {
  return async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.user?.id;
      const roles = (req.user as any)?.roles || [];

      // Admin always has access
      if (roles.includes('admin')) {
        next();
        return;
      }

      // If not admin, check database for explicit permission
      if (userId) {
        const result = await query(
          'SELECT id FROM user_page_permissions WHERE user_id = $1 AND page_id = $2 LIMIT 1',
          [userId, pageId]
        );

        if (result.rows.length > 0) {
          next();
          return;
        }
      }

      // No access
      res.status(403).json({
        error: 'Access denied to this page',
        pageId,
        userId
      });
    } catch (error) {
      console.error('Error checking page access:', error);
      res.status(500).json({ error: 'Failed to verify access' });
    }
  };
};

/**
 * Get user's accessible pages from database
 * For frontend to determine which navigation items to show
 */
export const getUserAccessiblePages = async (userId: string): Promise<string[]> => {
  try {
    const result = await query(
      'SELECT page_id FROM user_page_permissions WHERE user_id = $1',
      [userId]
    );
    return result.rows.map(row => row.page_id);
  } catch (error) {
    console.error('Error fetching user accessible pages:', error);
    return [];
  }
};

/**
 * Get ALL users' permissions for admin audit
 */
export const getAllUserPermissions = async () => {
  try {
    const result = await query(
      `SELECT u.id, u.username, u.email,
              array_agg(upp.page_id) as granted_pages
       FROM users u
       LEFT JOIN user_page_permissions upp ON u.id = upp.user_id
       WHERE u.deleted_at IS NULL
       GROUP BY u.id, u.username, u.email
       ORDER BY u.username`
    );
    return result.rows;
  } catch (error) {
    console.error('Error fetching all user permissions:', error);
    return [];
  }
};

/**
 * API endpoint to get user's pages in /api/auth/me
 * This tells the frontend what to show in navigation
 */
export const attachUserPages = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  try {
    const userId = req.user?.id;
    const roles = (req.user as any)?.roles || [];

    if (!userId) {
      next();
      return;
    }

    // Admin gets access to all pages
    if (roles.includes('admin')) {
      const allPages = await query('SELECT id FROM available_pages ORDER BY id');
      (req.user as any).accessiblePages = allPages.rows.map((row: any) => row.id);
      next();
      return;
    }

    // Regular users get their granted pages
    const pages = await getUserAccessiblePages(userId);
    (req.user as any).accessiblePages = pages;

    next();
  } catch (error) {
    console.error('Error attaching user pages:', error);
    next();
  }
};
