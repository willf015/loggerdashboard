import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertCircle, RefreshCw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { messageSchedulerAPI, handleApiResponse } from '@/lib/api';
import type { UnitIPConfig } from 'system-view';

interface AggregatorConfig {
  [key: string]: any;
}

interface AggregatorTabProps {
  unitId: string;
  unitIPConfig: UnitIPConfig | null;
}

export function AggregatorTab({ unitId, unitIPConfig }: AggregatorTabProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<AggregatorConfig | null>(null);
  const [editingConfig, setEditingConfig] = useState<AggregatorConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasChanges, setHasChanges] = useState(false);

  if (!unitIPConfig || !unitIPConfig.ipAddress) {
    return (
      <div className="flex items-center space-x-3 p-6 bg-yellow-50 dark:bg-yellow-950 border border-yellow-200 dark:border-yellow-800 rounded-lg">
        <AlertCircle className="w-6 h-6 text-yellow-600 dark:text-yellow-400 flex-shrink-0" />
        <div>
          <p className="text-sm font-medium text-yellow-800 dark:text-yellow-300">
            REST API Configuration Required
          </p>
          <p className="text-sm text-yellow-700 dark:text-yellow-400 mt-1">
            Please configure the REST API connection in Unit Settings.
          </p>
        </div>
      </div>
    );
  }

  const fetchConfig = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.getAggregatorConfig(ipAddress, port);
      const data = await handleApiResponse<AggregatorConfig>(response);
      setConfig(data);
      setEditingConfig(JSON.parse(JSON.stringify(data)));
      setHasChanges(false);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch aggregator config';
      setError(message);
      toast.error('Error', { description: message });
    } finally {
      setLoading(false);
    }
  }, [unitIPConfig]);

  useEffect(() => {
    if (unitIPConfig?.ipAddress) {
      fetchConfig();
    }
  }, [unitIPConfig?.ipAddress, unitIPConfig?.port, fetchConfig]);

  const handleFieldChange = (key: string, value: any) => {
    if (editingConfig) {
      const updated = { ...editingConfig, [key]: value };
      setEditingConfig(updated);
      setHasChanges(JSON.stringify(updated) !== JSON.stringify(config));
    }
  };

  const handleSave = async () => {
    if (!editingConfig) return;

    setSaving(true);
    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.setAggregatorConfig(ipAddress, editingConfig, port);
      await handleApiResponse(response);
      
      setConfig(editingConfig);
      setHasChanges(false);
      toast.success('Success', { description: 'Aggregator configuration updated' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save configuration';
      toast.error('Error', { description: message });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setEditingConfig(JSON.parse(JSON.stringify(config)));
    setHasChanges(false);
  };

  const renderConfigField = (key: string, value: any) => {
    if (typeof value === 'object' && value !== null) {
      return (
        <div key={key} className="space-y-2 border-b border-slate-200 dark:border-slate-700 pb-4 last:border-b-0">
          <label className="text-sm font-semibold text-slate-900 dark:text-slate-100 capitalize">
            {key.replace(/_/g, ' ')}
          </label>
          <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
            <textarea
              value={JSON.stringify(value, null, 2)}
              onChange={(e) => {
                try {
                  handleFieldChange(key, JSON.parse(e.target.value));
                } catch {
                  // Keep previous value if JSON is invalid
                }
              }}
              disabled={saving}
              className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-mono disabled:opacity-50 disabled:cursor-not-allowed"
              rows={Math.min(Object.keys(value).length + 2, 8)}
            />
          </div>
        </div>
      );
    }

    if (typeof value === 'boolean') {
      return (
        <div key={key} className="space-y-2 border-b border-slate-200 dark:border-slate-700 pb-4 last:border-b-0">
          <label className="text-sm font-semibold text-slate-900 dark:text-slate-100 capitalize">
            {key.replace(/_/g, ' ')}
          </label>
          <select
            value={value ? 'true' : 'false'}
            onChange={(e) => handleFieldChange(key, e.target.value === 'true')}
            disabled={saving}
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <option value="true">True</option>
            <option value="false">False</option>
          </select>
        </div>
      );
    }

    if (typeof value === 'number') {
      return (
        <div key={key} className="space-y-2 border-b border-slate-200 dark:border-slate-700 pb-4 last:border-b-0">
          <label className="text-sm font-semibold text-slate-900 dark:text-slate-100 capitalize">
            {key.replace(/_/g, ' ')}
          </label>
          <input
            type="number"
            value={value}
            onChange={(e) => handleFieldChange(key, Number(e.target.value))}
            disabled={saving}
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
          />
        </div>
      );
    }

    return (
      <div key={key} className="space-y-2 border-b border-slate-200 dark:border-slate-700 pb-4 last:border-b-0">
        <label className="text-sm font-semibold text-slate-900 dark:text-slate-100 capitalize">
          {key.replace(/_/g, ' ')}
        </label>
        <input
          type="text"
          value={String(value)}
          onChange={(e) => handleFieldChange(key, e.target.value)}
          disabled={saving}
          className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
        />
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Error Display */}
      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-lg flex items-start space-x-3">
          <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-red-800 dark:text-red-300">Error</p>
            <p className="text-sm text-red-700 dark:text-red-400 mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* Configuration Card */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Aggregator Configuration</CardTitle>
              <CardDescription>Manage sensor data aggregation settings</CardDescription>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center space-x-2 py-12">
              <RefreshCw className="w-5 h-5 animate-spin text-slate-500" />
              <p className="text-slate-500">Loading configuration...</p>
            </div>
          ) : editingConfig ? (
            <>
              <div className="space-y-4">
                {Object.entries(editingConfig).map(([key, value]) =>
                  renderConfigField(key, value)
                )}
              </div>

              {/* Action Buttons */}
              <div className="flex gap-3 pt-6 border-t border-slate-200 dark:border-slate-700 mt-6">
                <Button
                  onClick={handleSave}
                  disabled={!hasChanges || saving}
                  className="bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
                >
                  <Save className="w-4 h-4 mr-2" />
                  {saving ? 'Saving...' : 'Save Changes'}
                </Button>

                {hasChanges && (
                  <Button onClick={handleReset} disabled={saving} variant="outline">
                    Reset
                  </Button>
                )}

                <Button onClick={fetchConfig} disabled={loading || saving} variant="outline">
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Refresh
                </Button>
              </div>
            </>
          ) : (
            <div className="flex items-center justify-center p-8 bg-slate-50 dark:bg-slate-800 rounded-lg border border-dashed border-slate-300 dark:border-slate-600">
              <p className="text-slate-500 dark:text-slate-400">No configuration available</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Info Box */}
      <Card className="bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800">
        <CardContent className="pt-6">
          <div className="flex gap-3">
            <AlertCircle className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-blue-900 dark:text-blue-200">
                Aggregator Settings
              </p>
              <p className="text-blue-800 dark:text-blue-300 mt-1">
                Configure how sensor data is aggregated and processed across channels.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
