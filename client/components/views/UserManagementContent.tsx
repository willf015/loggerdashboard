import { useEffect, useState } from 'react';
import { authenticatedGet, authenticatedPost, handleApiResponse } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface AccountRequest {
  id: string;
  fullName: string;
  email?: string;
  reason?: string;
  status: string;
  createdAt: string;
  processedAt?: string;
  processedBy?: string;
}

export default function UserManagementContent() {
  const [requests, setRequests] = useState<AccountRequest[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [newUser, setNewUser] = useState({ username: '', password: '', email: '', allowedUnits: '' });

  const fetchData = async () => {
    setLoading(true);
    try {
      const r = await authenticatedGet('/api/admin/account-requests');
      const rr = await handleApiResponse<{ success: boolean; requests: AccountRequest[] }>(r);
      setRequests(rr.requests);
    } catch (e) {
      console.warn('Failed to load account requests:', e instanceof Error ? e.message : e);
      setRequests([]);
    }

    try {
      const u = await authenticatedGet('/api/admin/users');
      const uu = await handleApiResponse<{ success: boolean; users: any[] }>(u);
      setUsers(uu.users);
    } catch (e) {
      console.warn('Failed to load users:', e instanceof Error ? e.message : e);
      setUsers([]);
    }

    setLoading(false);
  };

  useEffect(() => { fetchData(); }, []);

  const approveRequest = async (reqId: string) => {
    // Admin will create user manually using the form below; here we just mark approved
    try {
      const res = await authenticatedPost(`/api/admin/account-requests/${reqId}/status`, { status: 'approved' });
      await handleApiResponse(res);
      fetchData();
    } catch (e) {
      console.warn('Failed to approve request:', e instanceof Error ? e.message : e);
    }
  };

  const declineRequest = async (reqId: string) => {
    try {
      const res = await authenticatedPost(`/api/admin/account-requests/${reqId}/status`, { status: 'declined' });
      await handleApiResponse(res);
      fetchData();
    } catch (e) {
      console.warn('Failed to decline request:', e instanceof Error ? e.message : e);
    }
  };

  const createUser = async () => {
    try {
      const allowedUnits = newUser.allowedUnits ? newUser.allowedUnits.split(',').map(s => s.trim()).filter(Boolean) : [];
      const res = await authenticatedPost('/api/admin/users', { username: newUser.username, password: newUser.password, email: newUser.email, allowedUnits });
      await handleApiResponse(res);
      setNewUser({ username: '', password: '', email: '', allowedUnits: '' });
      fetchData();
    } catch (e) {
      console.warn('Failed to create user:', e instanceof Error ? e.message : e);
    }
  };

  const updateAllowedUnits = async (userId: string, allowedUnitsStr: string) => {
    try {
      const allowedUnits = allowedUnitsStr.split(',').map(s => s.trim()).filter(Boolean);
      const res = await fetch(`/api/admin/users/${userId}/allowed-units`, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${localStorage.getItem('auth_token') || ''}` }, body: JSON.stringify({ allowedUnits }) });
      await handleApiResponse(res as unknown as Response);
      fetchData();
    } catch (e) {
      console.warn('Failed to update allowed units:', e instanceof Error ? e.message : e);
    }
  };

  return (
    <div className="p-4">
      <h2 className="text-xl font-semibold mb-4">User Management</h2>

      <section className="mb-6">
        <h3 className="font-medium">Pending Account Requests</h3>
        {loading ? <p>Loading...</p> : (
          <div className="space-y-2 mt-2">
            {requests.length === 0 && <p className="text-sm text-gray-500">No pending requests</p>}
            {requests.map(r => (
              <div key={r.id} className="p-3 border rounded">
                <div className="flex justify-between">
                  <div>
                    <div className="font-semibold">{r.fullName}</div>
                    <div className="text-sm text-gray-600">{r.email || 'No email provided'}</div>
                    <div className="text-sm mt-1">{r.reason || 'No reason provided'}</div>
                    <div className="text-xs text-gray-400 mt-1">Requested: {new Date(r.createdAt).toLocaleString()}</div>
                  </div>
                  <div className="space-y-2 text-right">
                    <Button size="sm" onClick={() => approveRequest(r.id)}>Approve</Button>
                    <Button size="sm" variant="outline" onClick={() => declineRequest(r.id)}>Decline</Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mb-6">
        <h3 className="font-medium">Create New User</h3>
        <div className="grid grid-cols-1 gap-2 mt-2 max-w-md">
          <div>
            <Label>Username</Label>
            <Input value={newUser.username} onChange={e => setNewUser(prev => ({ ...prev, username: e.target.value }))} />
          </div>
          <div>
            <Label>Password</Label>
            <Input type="password" value={newUser.password} onChange={e => setNewUser(prev => ({ ...prev, password: e.target.value }))} />
          </div>
          <div>
            <Label>Email (optional)</Label>
            <Input value={newUser.email} onChange={e => setNewUser(prev => ({ ...prev, email: e.target.value }))} />
          </div>
          <div>
            <Label>Allowed Units (comma separated, e.g. 2-03,2-04)</Label>
            <Input value={newUser.allowedUnits} onChange={e => setNewUser(prev => ({ ...prev, allowedUnits: e.target.value }))} />
          </div>
          <div>
            <Button onClick={createUser}>Create User</Button>
          </div>
        </div>
      </section>

      <section>
        <h3 className="font-medium">Existing Users</h3>
        <div className="mt-2 space-y-2">
          {users.length === 0 && <div className="text-sm text-gray-500">No users found</div>}
          {users.map(u => (
            <div key={u.id} className="p-3 border rounded">
              <div className="flex justify-between">
                <div>
                  <div className="font-semibold">{u.username}</div>
                  <div className="text-sm text-gray-600">{u.email || 'No email'}</div>
                  <div className="text-sm text-gray-600">Allowed Units: {(u.allowedUnits || []).join(', ')}</div>
                </div>
                <div className="space-y-2 text-right">
                  <button className="text-sm underline" onClick={() => {
                    const allowed = prompt('Enter allowed units comma separated', (u.allowedUnits || []).join(','));
                    if (allowed !== null) updateAllowedUnits(u.id, allowed);
                  }}>Edit Allowed Units</button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
