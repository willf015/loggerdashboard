import { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { usePermissions } from '@/hooks/usePermissions';
import { useToast } from '@/hooks/use-toast';
import { AppHeader } from '@/components/AppHeader';
import { AppLayout } from '@/components/AppLayout';

interface Feature {
  id: string;
  label: string;
}

interface RolePermissions {
  [role: string]: string[];
}

export default function RoleManagement() {
  const { toast } = useToast();
  const { can } = usePermissions();
  const [permissions, setPermissions] = useState<RolePermissions>({});
  const [features, setFeatures] = useState<Feature[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Check if user is admin
  if (!can('auth_database')) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Card className="p-8 max-w-md">
          <h2 className="text-xl font-semibold mb-4">Access Denied</h2>
          <p className="text-muted-foreground">
            Only administrators can manage role permissions.
          </p>
        </Card>
      </div>
    );
  }

  // Load permissions and features
  useEffect(() => {
    const loadData = async () => {
      try {
        setLoading(true);
        const [permRes, featRes] = await Promise.all([
          fetch('/api/admin/permissions'),
          fetch('/api/admin/features'),
        ]);

        if (!permRes.ok || !featRes.ok) {
          throw new Error('Failed to load data');
        }

        const perms = await permRes.json();
        const feats = await featRes.json();

        setPermissions(perms);
        setFeatures(feats);
      } catch (error) {
        console.error('Error loading permissions:', error);
        toast({
          title: 'Error',
          description: 'Failed to load permissions',
          variant: 'destructive',
        });
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, []);

  // Toggle feature access for a role
  const toggleFeature = (role: string, featureId: string) => {
    setPermissions(prev => {
      const roleFeatures = prev[role] || [];
      const isEnabled = roleFeatures.includes(featureId);

      return {
        ...prev,
        [role]: isEnabled
          ? roleFeatures.filter(f => f !== featureId)
          : [...roleFeatures, featureId],
      };
    });
  };

  // Save permissions
  const handleSave = async () => {
    try {
      setSaving(true);
      const response = await fetch('/api/admin/permissions', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ permissions }),
      });

      if (!response.ok) {
        throw new Error('Failed to save permissions');
      }

      toast({
        title: 'Success',
        description: 'Role permissions updated successfully',
      });
    } catch (error) {
      console.error('Error saving permissions:', error);
      toast({
        title: 'Error',
        description: 'Failed to save permissions',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  // Reset to defaults
  const handleReset = async () => {
    if (!confirm('Reset all permissions to defaults?')) return;

    try {
      setSaving(true);
      const response = await fetch('/api/admin/permissions/reset', {
        method: 'POST',
      });

      if (!response.ok) {
        throw new Error('Failed to reset permissions');
      }

      const data = await response.json();
      setPermissions(data.permissions);

      toast({
        title: 'Success',
        description: 'Permissions reset to defaults',
      });
    } catch (error) {
      console.error('Error resetting permissions:', error);
      toast({
        title: 'Error',
        description: 'Failed to reset permissions',
        variant: 'destructive',
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="flex items-center justify-center h-screen">Loading...</div>;
  }

  const roles = Object.keys(permissions).sort();

  return (
    <AppLayout>
      <div className="bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800 flex-1 flex flex-col">
      <AppHeader
        title="Role Management"
        subtitle="Manage which features are accessible to each user role"
        backTo="/"
        showBack={true}
      />

      <div className="space-y-8 p-8 pt-32 md:pt-20">

      {/* Permissions Table */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-muted">
              <tr>
                <th className="px-6 py-3 text-left font-semibold">Feature</th>
                {roles.map(role => (
                  <th key={role} className="px-6 py-3 text-center font-semibold capitalize">
                    {role}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {features.map(feature => (
                <tr key={feature.id} className="hover:bg-muted/50">
                  <td className="px-6 py-4 font-medium">{feature.label}</td>
                  {roles.map(role => {
                    const hasFeature = (permissions[role] || []).includes(feature.id);
                    return (
                      <td key={`${role}-${feature.id}`} className="px-6 py-4 text-center">
                        <Checkbox
                          checked={hasFeature}
                          onCheckedChange={() => toggleFeature(role, feature.id)}
                          aria-label={`Toggle ${feature.label} for ${role}`}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Action Buttons */}
      <div className="flex gap-4">
        <Button
          onClick={handleSave}
          disabled={saving}
          className="bg-blue-600 hover:bg-blue-700"
        >
          {saving ? 'Saving...' : 'Save Changes'}
        </Button>
        <Button
          onClick={handleReset}
          disabled={saving}
          variant="outline"
        >
          Reset to Defaults
        </Button>
      </div>

      {/* Info Box */}
      <Card className="bg-blue-50 border-blue-200 p-6">
        <h3 className="font-semibold mb-2">How it works:</h3>
        <ul className="list-disc list-inside space-y-2 text-sm text-muted-foreground">
          <li>Check the box to grant a role access to a feature</li>
          <li>Uncheck the box to revoke access</li>
          <li>Click "Save Changes" to apply your changes</li>
          <li>Click "Reset to Defaults" to restore original settings</li>
          <li>Changes take effect immediately for newly logged-in users</li>
        </ul>
      </Card>
    </div>
    </div>
    </AppLayout>
  );
}
