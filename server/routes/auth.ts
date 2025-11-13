import { Request, Response } from 'express';
import { validateUser, createUser, getAllUsers, updateUserPassword } from '../auth/users';
import { generateToken, AuthRequest } from '../auth/middleware';

export async function login(req: Request, res: Response): Promise<void> {
  try {
    const { username, password } = req.body;

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required' });
      return;
    }

    const user = await validateUser(username, password);
    if (!user) {
      res.status(401).json({ error: 'Invalid credentials' });
      return;
    }

    const token = generateToken(user.id, user.username);

    // Determine role based on username (admin/admin123 is always admin)
    const roles = user.username === 'admin' ? ['admin'] : ['user'];

    res.json({
      success: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        allowedUnits: (user as any).allowedUnits || [],
        role: roles.includes('admin') ? 'admin' : 'user',
        roles: roles
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function register(req: Request, res: Response): Promise<void> {
  try {
    const { username, password, email, organization, justification } = req.body;

    if (!username || !password) {
      res.status(400).json({ error: 'Username and password are required' });
      return;
    }

    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long' });
      return;
    }

    const user = await createUser(username, password, email, organization, justification);
    if (!user) {
      res.status(409).json({ error: 'Username already exists' });
      return;
    }

    const token = generateToken(user.id, user.username);

    // Determine role based on username (admin is always admin)
    const roles = user.username === 'admin' ? ['admin'] : ['user'];

    res.status(201).json({
      success: true,
      token,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        organization: (user as any).organization || '',
        justification: (user as any).justification || '',
        allowedUnits: (user as any).allowedUnits || [],
        role: roles.includes('admin') ? 'admin' : 'user',
        roles: roles
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export function me(req: AuthRequest, res: Response): void {
  res.json({
    success: true,
    user: req.user
  });
}

export function logout(req: Request, res: Response): void {
  // For JWT, logout is handled client-side by removing the token
  res.json({ success: true, message: 'Logged out successfully' });
}

// Change password for current user
export async function changePassword(req: AuthRequest, res: Response): Promise<void> {
  try {
    const { currentPassword, newPassword } = req.body;
    const userId = req.user?.id;

    if (!currentPassword || !newPassword) {
      res.status(400).json({ error: 'Current password and new password are required' });
      return;
    }

    if (!userId) {
      res.status(401).json({ error: 'User not authenticated' });
      return;
    }

    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters long' });
      return;
    }

    // Verify current password
    const user = await validateUser(req.user!.username, currentPassword);
    if (!user) {
      res.status(401).json({ error: 'Current password is incorrect' });
      return;
    }

    // Update password
    const success = await updateUserPassword(userId, newPassword);
    if (!success) {
      res.status(500).json({ error: 'Failed to update password' });
      return;
    }

    res.json({ success: true, message: 'Password updated successfully' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

// Admin route to list users
export function listUsers(req: AuthRequest, res: Response): void {
  try {
    const users = getAllUsers();
    res.json({ success: true, users });
  } catch (error) {
    console.error('List users error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
