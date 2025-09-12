import { Request, Response } from 'express';
import { addRequest, listRequests, updateRequestStatus, getRequestById } from '../auth/requests';
import { createUser, getAllUsers, getUserById, setAllowedUnits } from '../auth/users';
import { AuthRequest } from '../auth/middleware';

function isAdmin(req: AuthRequest): boolean {
  const uname = req.user?.username;
  // Treat the 'tide' OAuth user as admin, and existing 'admin' user as admin
  return uname === 'tide' || uname === 'admin';
}

export async function submitAccountRequest(req: Request, res: Response): Promise<void> {
  try {
    const { fullName, email, reason } = req.body;
    if (!fullName || typeof fullName !== 'string') {
      res.status(400).json({ error: 'Full name is required' });
      return;
    }

    const saved = addRequest(fullName, email, reason);
    res.status(201).json({ success: true, request: saved });
  } catch (error) {
    console.error('Submit account request error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function listAccountRequests(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const requests = listRequests();
    res.json({ success: true, requests });
  } catch (error) {
    console.error('List account requests error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function updateAccountRequestStatus(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const { id } = req.params;
    const { status } = req.body;
    if (!['pending','approved','declined'].includes(status)) {
      res.status(400).json({ error: 'Invalid status' });
      return;
    }

    const updated = updateRequestStatus(id, status as 'pending'|'approved'|'declined', req.user?.username);
    if (!updated) {
      res.status(404).json({ error: 'Request not found' });
      return;
    }
    res.json({ success: true, request: updated });
  } catch (error) {
    console.error('Update account request status error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function createUserAdmin(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }

    const { username, password, email, allowedUnits, requestId } = req.body;
    if (!username || !password) {
      res.status(400).json({ error: 'username and password are required' });
      return;
    }

    const user = await createUser(username, password, email);
    if (!user) {
      res.status(409).json({ error: 'Username already exists' });
      return;
    }

    if (Array.isArray(allowedUnits) && allowedUnits.length > 0) {
      setAllowedUnits(user.id, allowedUnits);
    }

    // Optionally mark request as approved
    if (requestId) {
      updateRequestStatus(requestId, 'approved', req.user?.username);
    }

    res.status(201).json({ success: true, user: { id: user.id, username: user.username, email: user.email, allowedUnits: (user as any).allowedUnits || [] } });
  } catch (error) {
    console.error('Admin create user error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function getUsersAdmin(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const users = getAllUsers();
    res.json({ success: true, users });
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}

export async function updateUserAllowedUnits(req: AuthRequest, res: Response): Promise<void> {
  try {
    if (!isAdmin(req)) {
      res.status(403).json({ error: 'Forbidden' });
      return;
    }
    const { id } = req.params;
    const { allowedUnits } = req.body;
    if (!Array.isArray(allowedUnits)) {
      res.status(400).json({ error: 'allowedUnits must be an array' });
      return;
    }
    const success = setAllowedUnits(id, allowedUnits);
    if (!success) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const user = getUserById(id);
    res.json({ success: true, user: user ? { id: user.id, username: user.username, email: user.email, allowedUnits: (user as any).allowedUnits || [] } : null });
  } catch (error) {
    console.error('Update user allowedUnits error:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
}
