import jwt from 'jsonwebtoken';
const { sign, verify } = jwt;
import { Request, Response, NextFunction } from 'express';
import { getUserById } from './users';
import { oauthService } from './oauth';

// JWT secret from environment or default for development
const JWT_SECRET = process.env.JWT_SECRET || 'tide-dashboard-secret-change-in-production';

export interface AuthRequest extends Request {
  user?: {
    id: string;
    username: string;
    email?: string;
    // Optional list of allowed units for the authenticated user
    allowedUnits?: string[];
    // User roles for authorization checks
    roles?: string[];
  };
}

export function generateToken(userId: string, username: string): string {
  return sign(
    { userId, username },
    JWT_SECRET,
    { expiresIn: '24h' }
  );
}

export function verifyToken(token: string): { userId: string; username: string } | null {
  try {
    const decoded = verify(token, JWT_SECRET) as { userId: string; username: string };
    return decoded;
  } catch (error) {
    return null;
  }
}

export async function authMiddleware(req: AuthRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) {
    res.status(401).json({ error: 'No token provided' });
    return;
  }

  // Try JWT token
  const decoded = verifyToken(token);
  if (decoded) {
    // Get user from storage
    const user = getUserById(decoded.userId);
    if (!user) {
      res.status(401).json({ error: 'User not found' });
      return;
    }

    // Determine roles based on username
    const roles = user.username === 'admin' ? ['admin'] : ['user'];

    // Add user to request
    req.user = {
      id: user.id,
      username: user.username,
      email: user.email,
      allowedUnits: (user as any).allowedUnits || [],
      roles: roles
    };

    next();
    return;
  }

  // Try OAuth token if JWT fails — validate against in-memory token store even if oauthService config is missing
  try {
    // Import standalone validator to avoid relying on oauthService instance
    const { validateTokenStandalone } = await import('./oauth');
    const { getUserByUsername } = await import('./users');
    const oauthClientId = await validateTokenStandalone(token);
    if (oauthClientId) {
      // Try to find a local user matching the oauth client id and copy allowedUnits
      const localUser = getUserByUsername(oauthClientId);
      req.user = {
        id: localUser ? localUser.id : `oauth_${oauthClientId}`,
        username: oauthClientId,
        email: localUser ? localUser.email : undefined,
        allowedUnits: (localUser as any)?.allowedUnits || []
      };
      next();
      return;
    }
  } catch (err) {
    // if import or validation fails, fall through to invalid token response
    console.warn('OAuth token validation unavailable:', err);
  }

  res.status(401).json({ error: 'Invalid token' });
}

// Optional middleware for cookie-based auth
export function authMiddlewareCookie(req: AuthRequest, res: Response, next: NextFunction): void {
  const token = req.cookies?.authToken;

  if (!token) {
    res.status(401).json({ error: 'No token provided' });
    return;
  }

  const decoded = verifyToken(token);
  if (!decoded) {
    res.status(401).json({ error: 'Invalid token' });
    return;
  }

  const user = getUserById(decoded.userId);
  if (!user) {
    res.status(401).json({ error: 'User not found' });
    return;
  }

  req.user = {
    id: user.id,
    username: user.username,
    email: user.email
  };

  next();
}
