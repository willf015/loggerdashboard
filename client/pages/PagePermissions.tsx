import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/hooks/useAuth';
import { getAuthToken } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { Lock, Save, ArrowLeft, Loader } from 'lucide-react';

interface Page {
  id: string;
  label: string;
  description: string;
  category: string;
}

interface RolePermissionMatrix {
  role: string;
  pages: Array<{
    pageId: string;
    pageName: string;
    category: string;
    hasAccess: boolean;
  }>;
}

export default function PagePermissions() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [matrix, setMatrix] = useState<RolePermissionMatrix[]>([]);
  const [pages, setPages] = useState<Page[]>([]);
  const [roles, setRoles] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [changes, setChanges] = useState<Map<string, Set<string>>>(new Map());

  // Verify admin access
  const isAdmin = user?.role === 'admin' || user?.roles?.includes('admin');

  useEffect(() => {
    if (!isAdmin) return;
    loadData();
  }, [isAdmin]);

  const loadData = async () => {
    try {
      setLoading(true);
      const token = getAuthToken();

      console.log('Fetching role-page-permissions with token:', token ? 'exists' : 'missing');

      const response = await fetch('/api/role-page-permissions', {
        headers: { Authorization: `Bearer ${token}` }
      });

      console.log('API response status:', response.status);

      if (response.ok) {
        const data = await response.json();
        console.log('Loaded data:', { roles: data.roles?.length, pages: data.pages?.length, matrix: data.matrix?.length });
        setRoles(data.roles || []);
        setPages(data.pages || []);
        setMatrix(data.matrix || []);
      } else {
        const errorText = await response.text();
        console.error('API error response:', response.status, errorText);
        toast.error(`Failed to load permissions: ${response.status}`);
      }
    } catch (error) {
      console.error('Failed to load permissions:', error);
      toast.error('Failed to load page permissions: ' + String(error));
    } finally {
      setLoading(false);
    }
  };

  const handleToggleAccess = (role: string, pageId: string, hasAccess: boolean) => {
    // Track changes
    const roleChanges = changes.get(role) || new Set();
    if (hasAccess) {
      roleChanges.delete(pageId);
    } else {
      roleChanges.add(pageId);
    }
    setChanges(new Map(changes.set(role, roleChanges)));

    // Update matrix display
    setMatrix(matrix.map(r =>
      r.role === role
        ? {
            ...r,
            pages: r.pages.map(p =>
              p.pageId === pageId ? { ...p, hasAccess: !hasAccess } : p
            )
          }
        : r
    ));
  };

  const handleSavePermissions = async () => {
    try {
      setSaving(true);
      const token = getAuthToken();

      if (!token) {
        toast.error('Authentication token not found. Please log in again.');
        setSaving(false);
        return;
      }

      // Save changes for each role
      for (const [role, pageIds] of changes.entries()) {
        if (pageIds.size === 0) continue;

        // Get current pages for this role from matrix
        const currentPages = matrix.find(m => m.role === role)?.pages || [];
        const grantedPageIds = currentPages
          .filter(p => p.hasAccess)
          .map(p => p.pageId);

        const response = await fetch('/api/role-page-permissions', {
          method: 'PUT',
          headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            roleName: role,
            pageIds: grantedPageIds
          })
        });

        if (!response.ok) {
          const errorData = await response.json().catch(() => ({}));
          console.error(`Failed to update permissions for ${role}:`, response.status, errorData);
          toast.error(`Failed to update permissions for ${role}: ${response.status}`);
          return;
        }
      }

      toast.success('All permissions updated successfully');
      setChanges(new Map());
      loadData();
    } catch (error) {
      console.error('Error saving permissions:', error);
      toast.error('Error saving permissions: ' + String(error));
    } finally {
      setSaving(false);
    }
  };

  const pagesByCategory = pages.reduce((acc, page) => {
    if (!acc[page.category]) {
      acc[page.category] = [];
    }
    acc[page.category].push(page);
    return acc;
  }, {} as Record<string, Page[]>);

  if (!isAdmin) {
    return (
      <div className="p-8 max-w-md mx-auto">
        <div className="text-center">
          <h1 className="text-2xl font-bold text-red-600">Access Denied</h1>
          <p className="text-slate-600 mt-2">Only administrators can manage page permissions</p>
        </div>
        <div className="flex justify-center mt-6">
          <Button onClick={() => navigate(-1)} variant="outline" className="gap-2">
            ← Go Back
          </Button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="p-8 text-center">
        <div className="inline-block animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
        <p className="mt-2 text-slate-600">Loading permissions...</p>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6 flex items-start justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Lock className="w-8 h-8 text-blue-600" />
            Page Access Control
          </h1>
          <p className="text-slate-600 mt-1">
            Manage which roles can access which pages. Changes are stored securely in the database.
          </p>
        </div>
        <Button onClick={() => navigate('/')} variant="outline" className="whitespace-nowrap">
          ← Dashboard
        </Button>
      </div>

      {/* Role-Page Matrix */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Role-Based Page Permissions</CardTitle>
        </CardHeader>
        <CardContent>
          {matrix.length === 0 ? (
            <div className="text-center py-8 text-slate-600">
              <p>No roles or pages loaded. Showing default permissions below.</p>
            </div>
          ) : null}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left p-3 font-semibold text-slate-700">Role</th>
                  {Object.entries(pagesByCategory).map(([category, categoryPages]) => (
                    <th key={category} colSpan={categoryPages.length} className="text-center p-2 border-l text-slate-700 font-semibold">
                      {category.charAt(0).toUpperCase() + category.slice(1)}
                    </th>
                  ))}
                </tr>
                <tr className="border-b">
                  <th className="text-left p-3"></th>
                  {pages.map(page => (
                    <th
                      key={page.id}
                      className="text-center p-2 text-xs text-slate-600 border-l"
                      title={page.description}
                    >
                      <div className="whitespace-normal text-wrap max-w-[80px]">
                        {page.label}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matrix.map(row => (
                  <tr key={row.role} className="border-b hover:bg-slate-50">
                    <td className="p-3 font-semibold text-slate-800 capitalize min-w-32">
                      {row.role}
                    </td>
                    {row.pages.map(permission => (
                      <td
                        key={`${row.role}-${permission.pageId}`}
                        className="text-center p-2 border-l"
                      >
                        <Checkbox
                          checked={permission.hasAccess}
                          onCheckedChange={() =>
                            handleToggleAccess(row.role, permission.pageId, permission.hasAccess)
                          }
                          className="cursor-pointer"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Show save button even if no changes yet */}
          {matrix.length > 0 && (
          <>
          {/* Changes indicator and save button */}
          {changes.size > 0 && (
            <div className="mt-4 flex items-center justify-between p-4 bg-amber-50 border border-amber-200 rounded-md">
              <div className="text-sm text-amber-900">
                ⚠️ You have unsaved changes for {changes.size} role{changes.size !== 1 ? 's' : ''}
              </div>
              <Button
                onClick={handleSavePermissions}
                disabled={saving}
                className="bg-green-600 hover:bg-green-700 gap-2"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Saving...' : 'Save Changes'}
              </Button>
            </div>
          )}
          </>
          )}
        </CardContent>
      </Card>

      {/* Info Card */}
      <Card className="bg-blue-50 border-blue-200">
        <CardHeader>
          <CardTitle className="text-sm">ℹ️ How It Works</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-slate-700 space-y-2">
          <p>
            • Each row represents a role from your Keycloak realm ({roles.length > 0 ? roles.join(', ') : 'loading...'})
          </p>
          <p>
            • Each column represents a page in the application.
          </p>
          <p>
            • Check the box to grant a role access to a page; uncheck to revoke access.
          </p>
          <p>
            • Changes are stored securely in the database and enforced server-side.
          </p>
          <p>
            • Users cannot override these permissions - they are validated on every request.
          </p>
          <p>
            • Changes take effect immediately for new logins.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
