import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { AlertCircle, RefreshCw, CheckCircle } from 'lucide-react';
import { toast } from 'sonner';
import { messageSchedulerAPI, handleApiResponse } from '@/lib/api';
import type { UnitIPConfig } from 'system-view';

interface PicoConfigTabProps {
  unitId: string;
  unitIPConfig: UnitIPConfig | null;
}

interface PicoConfig {
  polling_interval: number;
}

interface PicoSensor {
  [key: string]: any;
}

export function PicoConfigTab({
  unitId,
  unitIPConfig,
}: PicoConfigTabProps) {
  const [loading, setLoading] = useState(true);
  const [sensorsLoading, setSensorsLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [config, setConfig] = useState<PicoConfig>({ polling_interval: 2 });
  const [sensors, setSensors] = useState<PicoSensor | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sensorsError, setSensorsError] = useState<string | null>(null);

  // Guard against missing IP config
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

  // Fetch Pico config from unit
  const fetchConfig = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.getPicoConfig(ipAddress, port);
      const data = await handleApiResponse<PicoConfig>(response);
      setConfig(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch Pico configuration';
      setError(message);
      toast.error('Fetch Error', { description: message });
    } finally {
      setLoading(false);
    }
  }, [unitIPConfig]);

  // Fetch Pico sensors from unit
  const fetchSensors = useCallback(async () => {
    setSensorsLoading(true);
    setSensorsError(null);

    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.getPicoSensors(ipAddress, port);
      const data = await handleApiResponse<PicoSensor>(response);
      setSensors(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch Pico sensors';
      setSensorsError(message);
      toast.error('Sensors Fetch Error', { description: message });
    } finally {
      setSensorsLoading(false);
    }
  }, [unitIPConfig]);

  // Load config and sensors on mount
  useEffect(() => {
    if (unitIPConfig?.ipAddress) {
      fetchConfig();
      fetchSensors();
    }
  }, [unitIPConfig?.ipAddress, unitIPConfig?.port]);

  // Save config to unit
  const handleSave = async () => {
    setSaving(true);
    setError(null);

    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.updatePicoConfig(ipAddress, config, port);
      await handleApiResponse(response);
      toast.success('Configuration Saved', {
        description: 'Pico configuration updated successfully',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save configuration';
      setError(message);
      toast.error('Save Error', { description: message });
    } finally {
      setSaving(false);
    }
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

      {/* Loading State */}
      {loading && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-center space-x-2">
              <RefreshCw className="w-5 h-5 animate-spin text-slate-500" />
              <p className="text-slate-500">Loading Pico configuration...</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Config Form */}
      {!loading && (
        <Card>
          <CardHeader>
            <CardTitle>Pico Configuration</CardTitle>
            <CardDescription>Configure Pico sensor polling settings</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Polling Interval */}
            <div className="space-y-3">
              <Label htmlFor="polling_interval" className="text-base font-medium">
                Polling Interval (seconds)
              </Label>
              <input
                id="polling_interval"
                type="number"
                min="0.1"
                step="0.1"
                value={config.polling_interval}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    polling_interval: parseFloat(e.target.value) || 2,
                  })
                }
                disabled={saving}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                How often to poll the Pico sensor (in seconds)
              </p>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
              <Button
                onClick={handleSave}
                disabled={saving || loading}
                className="bg-blue-600 hover:bg-blue-700 text-white"
              >
                {saving ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4 mr-2" />
                    Save Configuration
                  </>
                )}
              </Button>
              <Button
                onClick={fetchConfig}
                disabled={loading || saving}
                variant="outline"
              >
                <RefreshCw className="w-4 h-4 mr-2" />
                Refresh
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Sensors Error Display */}
      {sensorsError && (
        <div className="p-4 bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-lg flex items-start space-x-3">
          <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-red-800 dark:text-red-300">Sensors Error</p>
            <p className="text-sm text-red-700 dark:text-red-400 mt-1">{sensorsError}</p>
          </div>
        </div>
      )}

      {/* Sensors Loading State */}
      {sensorsLoading && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-center space-x-2">
              <RefreshCw className="w-5 h-5 animate-spin text-slate-500" />
              <p className="text-slate-500">Loading Pico sensors...</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Sensors Data */}
      {!sensorsLoading && sensors && (
        <Card>
          <CardHeader>
            <CardTitle>Pico Sensors</CardTitle>
            <CardDescription>Current sensor data and status</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {Object.entries(sensors).length > 0 ? (
                <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(sensors).map(([key, value]) => (
                    <div
                      key={key}
                      className="flex flex-col p-4 bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-800 dark:to-slate-750 rounded-lg border border-slate-200 dark:border-slate-700 hover:shadow-md transition-shadow"
                    >
                      <div className="flex items-start justify-between mb-3">
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex-1">
                          {key.replace(/_/g, ' ').toUpperCase()}
                        </h3>
                        <div className="flex-shrink-0 w-2 h-2 bg-green-500 rounded-full mt-1"></div>
                      </div>
                      <div className="flex-1">
                        {typeof value === 'object' && value !== null ? (
                          <div className="space-y-2">
                            {Array.isArray(value) ? (
                              <div className="text-xs text-slate-600 dark:text-slate-400 font-mono bg-slate-200 dark:bg-slate-900 p-2 rounded break-words">
                                {JSON.stringify(value, null, 2)}
                              </div>
                            ) : (
                              Object.entries(value).map(([k, v]) => (
                                <div key={k} className="text-xs">
                                  <span className="text-slate-600 dark:text-slate-400">{k}:</span>
                                  <span className="text-slate-900 dark:text-slate-100 font-semibold ml-1">
                                    {typeof v === 'object' ? JSON.stringify(v) : String(v)}
                                  </span>
                                </div>
                              ))
                            )}
                          </div>
                        ) : (
                          <p className="text-base font-semibold text-slate-900 dark:text-slate-100 break-all">
                            {String(value)}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex items-center justify-center p-8 bg-slate-50 dark:bg-slate-800 rounded-lg border border-dashed border-slate-300 dark:border-slate-600">
                  <p className="text-slate-500 dark:text-slate-400">No sensor data available</p>
                </div>
              )}
              <div className="pt-4 border-t border-slate-200 dark:border-slate-700">
                <Button
                  onClick={fetchSensors}
                  disabled={sensorsLoading}
                  variant="outline"
                >
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Refresh Sensors
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
