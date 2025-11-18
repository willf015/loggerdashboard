import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Input } from '@/components/ui/input';
import { AlertTriangle, Users, Shield, Lock, FileText, Activity, Key, RefreshCw, ArrowLeft } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { authenticatedGet } from '@/lib/api';

interface DatabaseStats {
  totalUsers: number;
  activeUsers: number;
  totalRoles: number;
  totalPermissions: number;
  activeSessions: number;
  mfaEnabledUsers: number;
  adminUsers: number;
  auditLogsCount: number;
  databaseSize: string;
  lastBackup?: string;
}

interface User {
  id: string;
  email: string;
  username: string;
  status: string;
  mfa_enabled: boolean;
  created_at: string;
  last_login?: string;
}

interface Role {
  id: number;
  name: string;
  description?: string;
  is_system: boolean;
  permissionCount?: number;
}

interface Permission {
  id: number;
  name: string;
  resource: string;
  action: string;
}

interface AuditLog {
  id: number;
  user_id?: string;
  event_type: string;
  action: string;
  status: string;
  created_at: string;
}

export default function AuthDatabase() {
  const navigate = useNavigate();
  const { toast } = useToast();

  // Helper function to format timestamps to EST
  const formatDateToEST = (timestamp: string) => {
    if (!timestamp) return 'N/A';
    try {
      let dateStr = String(timestamp);

      // Truncate nanoseconds if present
      if (dateStr.includes('T') && dateStr.includes('.')) {
        const parts = dateStr.split('.');
        dateStr = parts[0];
      }

      // Parse as UTC by adding 'Z' if not present
      if (!dateStr.includes('Z') && dateStr.includes('T')) {
        dateStr = dateStr + 'Z';
      }

      const utcDate = new Date(dateStr);

      if (isNaN(utcDate.getTime())) {
        return 'Invalid date';
      }

      // Manually convert UTC to EST (UTC-5)
      const estDate = new Date(utcDate.getTime() - (5 * 60 * 60 * 1000));

      const month = String(estDate.getUTCMonth() + 1).padStart(2, '0');
      const day = String(estDate.getUTCDate()).padStart(2, '0');
      const year = estDate.getUTCFullYear();

      return `${month}/${day}/${year}`;
    } catch {
      return String(timestamp);
    }
  };

  const formatDateTimeToEST = (timestamp: string) => {
    if (!timestamp) return 'N/A';
    try {
      let dateStr = String(timestamp);

      // Truncate nanoseconds if present
      if (dateStr.includes('T') && dateStr.includes('.')) {
        const parts = dateStr.split('.');
        dateStr = parts[0];
      }

      // Parse as UTC by adding 'Z' if not present
      if (!dateStr.includes('Z') && dateStr.includes('T')) {
        dateStr = dateStr + 'Z';
      }

      const utcDate = new Date(dateStr);

      if (isNaN(utcDate.getTime())) {
        return 'Invalid date';
      }

      // Manually convert UTC to EST (UTC-5)
      const estDate = new Date(utcDate.getTime() - (5 * 60 * 60 * 1000));

      const month = String(estDate.getUTCMonth() + 1).padStart(2, '0');
      const day = String(estDate.getUTCDate()).padStart(2, '0');
      const year = estDate.getUTCFullYear();
      let hours = estDate.getUTCHours();
      const minutes = String(estDate.getUTCMinutes()).padStart(2, '0');
      const seconds = String(estDate.getUTCSeconds()).padStart(2, '0');

      const isPM = hours >= 12;
      const hours12 = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
      const hoursStr = String(hours12).padStart(2, '0');
      const ampm = isPM ? 'PM' : 'AM';

      return `${month}/${day}/${year}, ${hoursStr}:${minutes}:${seconds} ${ampm}`;
    } catch {
      return String(timestamp);
    }
  };
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<DatabaseStats | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [roles, setRoles] = useState<Role[]>([]);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [activeTab, setActiveTab] = useState<'overview' | 'users' | 'roles' | 'permissions' | 'audit'>('overview');
  const [searchTerm, setSearchTerm] = useState('');

  const fetchData = async () => {
    setLoading(true);
    try {
      // Fetch stats
      const statsRes = await authenticatedGet('/api/auth-database/stats');
      if (statsRes.ok) {
        const data = await statsRes.json();
        setStats(data);
      }

      // Fetch users
      const usersRes = await authenticatedGet('/api/auth-database/users');
      if (usersRes.ok) {
        const data = await usersRes.json();
        setUsers(data);
      }

      // Fetch roles
      const rolesRes = await authenticatedGet('/api/auth-database/roles');
      if (rolesRes.ok) {
        const data = await rolesRes.json();
        setRoles(data);
      }

      // Fetch permissions
      const permsRes = await authenticatedGet('/api/auth-database/permissions');
      if (permsRes.ok) {
        const data = await permsRes.json();
        setPermissions(data);
      }

      // Fetch audit logs
      const auditRes = await authenticatedGet('/api/auth-database/audit-logs?limit=50');
      if (auditRes.ok) {
        const data = await auditRes.json();
        setAuditLogs(data);
      }

      toast({ title: 'Data loaded', description: 'Auth database data refreshed successfully' });
    } catch (error) {
      toast({
        title: 'Error loading data',
        description: error instanceof Error ? error.message : 'Failed to load auth database data',
        variant: 'destructive'
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filteredUsers = users.filter(u =>
    u.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
    u.username.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const filteredAuditLogs = auditLogs.filter(log =>
    log.event_type.toLowerCase().includes(searchTerm.toLowerCase()) ||
    log.action.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-slate-900 dark:text-white">Auth Database</h1>
          <p className="text-slate-600 dark:text-slate-400 mt-1">User authentication, roles, and permissions management</p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={() => navigate('/')} variant="outline" className="flex items-center gap-2">
            <ArrowLeft className="w-4 h-4" />
            Back to Dashboard
          </Button>
          <Button onClick={fetchData} disabled={loading} className="flex items-center gap-2">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-700">
        {['overview', 'users', 'roles', 'permissions', 'audit'].map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab as any)}
            className={`px-4 py-2 font-medium border-b-2 transition-colors ${
              activeTab === tab
                ? 'border-blue-500 text-blue-600 dark:text-blue-400'
                : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
            }`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Users className="w-4 h-4" />
                Total Users
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.totalUsers || 0}</div>
              <p className="text-xs text-slate-600 dark:text-slate-400">{stats?.activeUsers || 0} active</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Shield className="w-4 h-4" />
                Roles
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.totalRoles || 0}</div>
              <p className="text-xs text-slate-600 dark:text-slate-400">{stats?.adminUsers || 0} admin users</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Lock className="w-4 h-4" />
                MFA Enabled
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.mfaEnabledUsers || 0}</div>
              <p className="text-xs text-slate-600 dark:text-slate-400">Multi-factor authentication</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Activity className="w-4 h-4" />
                Active Sessions
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.activeSessions || 0}</div>
              <p className="text-xs text-slate-600 dark:text-slate-400">JWT tokens</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Users Tab */}
      {activeTab === 'users' && (
        <Card>
          <CardHeader>
            <CardTitle>Users</CardTitle>
            <CardDescription>{filteredUsers.length} total users</CardDescription>
            <Input
              placeholder="Search by email or username..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="mt-4"
            />
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="text-left py-2 px-4 font-semibold">Email</th>
                    <th className="text-left py-2 px-4 font-semibold">Username</th>
                    <th className="text-left py-2 px-4 font-semibold">Status</th>
                    <th className="text-left py-2 px-4 font-semibold">MFA</th>
                    <th className="text-left py-2 px-4 font-semibold">Created</th>
                    <th className="text-left py-2 px-4 font-semibold">Last Login</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((user) => (
                    <tr key={user.id} className="border-b border-slate-200 dark:border-slate-700">
                      <td className="py-2 px-4">{user.email}</td>
                      <td className="py-2 px-4">{user.username}</td>
                      <td className="py-2 px-4">
                        <Badge variant={user.status === 'active' ? 'default' : 'secondary'}>
                          {user.status}
                        </Badge>
                      </td>
                      <td className="py-2 px-4">
                        {user.mfa_enabled ? (
                          <Badge className="bg-green-600 hover:bg-green-700">Enabled</Badge>
                        ) : (
                          <Badge variant="outline">Disabled</Badge>
                        )}
                      </td>
                      <td className="py-2 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {formatDateToEST(user.created_at)}
                      </td>
                      <td className="py-2 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {user.last_login ? formatDateTimeToEST(user.last_login) : 'Never'}
                      </td>
                    </tr>
                  ))}
                  {filteredUsers.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-4 px-4 text-center text-slate-600 dark:text-slate-400">
                        No users found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Roles Tab */}
      {activeTab === 'roles' && (
        <div className="grid gap-4">
          {roles.map((role) => (
            <Card key={role.id}>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="flex items-center gap-2">
                      {role.name}
                      {role.is_system && <Badge variant="outline" className="text-xs">System</Badge>}
                    </CardTitle>
                    <CardDescription>{role.description}</CardDescription>
                  </div>
                  {role.permissionCount !== undefined && (
                    <Badge variant="secondary">{role.permissionCount} permissions</Badge>
                  )}
                </div>
              </CardHeader>
            </Card>
          ))}
        </div>
      )}

      {/* Permissions Tab */}
      {activeTab === 'permissions' && (
        <Card>
          <CardHeader>
            <CardTitle>Permissions</CardTitle>
            <CardDescription>{permissions.length} total permissions available</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4">
              {['users', 'roles', 'permissions', 'audit_logs', 'settings'].map((resource) => {
                const resourcePerms = permissions.filter(p => p.resource === resource);
                return (
                  <div key={resource}>
                    <h3 className="font-semibold capitalize mb-2 text-slate-900 dark:text-white">{resource}</h3>
                    <div className="flex flex-wrap gap-2">
                      {resourcePerms.map((perm) => (
                        <Badge key={perm.id} variant="secondary" className="text-xs">
                          {perm.action}
                        </Badge>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Audit Logs Tab */}
      {activeTab === 'audit' && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="w-5 h-5" />
              Audit Logs
            </CardTitle>
            <CardDescription>Recent authentication and authorization events</CardDescription>
            <Input
              placeholder="Search by event type or action..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="mt-4"
            />
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-slate-200 dark:border-slate-700">
                  <tr>
                    <th className="text-left py-2 px-4 font-semibold">Event</th>
                    <th className="text-left py-2 px-4 font-semibold">Action</th>
                    <th className="text-left py-2 px-4 font-semibold">Status</th>
                    <th className="text-left py-2 px-4 font-semibold">Timestamp</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredAuditLogs.map((log) => (
                    <tr key={log.id} className="border-b border-slate-200 dark:border-slate-700">
                      <td className="py-2 px-4">{log.event_type}</td>
                      <td className="py-2 px-4">{log.action}</td>
                      <td className="py-2 px-4">
                        <Badge variant={log.status === 'success' ? 'default' : 'destructive'}>
                          {log.status}
                        </Badge>
                      </td>
                      <td className="py-2 px-4 text-xs text-slate-600 dark:text-slate-400">
                        {formatDateTimeToEST(log.created_at)}
                      </td>
                    </tr>
                  ))}
                  {filteredAuditLogs.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-4 px-4 text-center text-slate-600 dark:text-slate-400">
                        No audit logs found
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Footer Info */}
      {stats && (
        <Alert>
          <AlertTriangle className="w-4 h-4" />
          <AlertDescription>
            Database size: <strong>{stats.databaseSize}</strong>
            {stats.lastBackup && <span> • Last backup: {new Date(stats.lastBackup).toLocaleString()}</span>}
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
