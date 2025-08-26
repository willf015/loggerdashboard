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

  // Try JWT token first
  const decoded = verifyToken(token);
  if (decoded) {
    // Get user from storage
    const user = getUserById(decoded.userId);
    if (!user) {
      res.status(401).json({ error: 'User not found' });
      return;
    }

    // Add user to request
    req.user = {
      id: user.id,
      username: user.username,
      email: user.email
    };

    next();
    return;
  }

  // Try OAuth token if JWT fails and OAuth service is available
  if (oauthService) {
    const isValidOAuth = await oauthService.validateToken(token);
    if (isValidOAuth) {
      // Add OAuth user to request
      req.user = {
        id: 'oauth_user',
        username: 'OAuth User',
        email: undefined
      };

      next();
      return;
    }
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
