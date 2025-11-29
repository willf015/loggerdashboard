import { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { AlertCircle, RefreshCw, Wifi, WifiOff, Settings } from 'lucide-react';
import { toast } from 'sonner';
import { messageSchedulerAPI, handleApiResponse } from '@/lib/api';
import type { UnitIPConfig } from 'system-view';
import type { TransmissionSchedule } from '@/system-view/types';
import { ScheduleForecast } from './BufferSections/ScheduleForecast';

interface CommDeviceStatus {
  [key: string]: any;
}

interface CommDeviceConfig {
  [key: string]: any;
}

interface CommsTabProps {
  unitId: string;
  unitIPConfig: UnitIPConfig | null;
}

const DEVICE_NAMES = ['meshtastic', 'lte'];

export function CommsTab({ unitId, unitIPConfig }: CommsTabProps) {
  const [loading, setLoading] = useState(true);
  const [deviceConfigs, setDeviceConfigs] = useState<Record<string, CommDeviceConfig | null>>({});
  const [deviceStatuses, setDeviceStatuses] = useState<Record<string, CommDeviceStatus | null>>({});
  const [error, setError] = useState<string | null>(null);
  const [configDialogOpen, setConfigDialogOpen] = useState(false);
  const [selectedDevice, setSelectedDevice] = useState<string | null>(null);
  const [editingConfig, setEditingConfig] = useState<CommDeviceConfig | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  // Transmission schedule state
  const [schedule, setSchedule] = useState<TransmissionSchedule | null>(null);
  const [scheduleHours, setScheduleHours] = useState(24);
  const autoRefreshRef = useRef<NodeJS.Timeout | null>(null);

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

  const fetchDeviceData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const { ipAddress, port } = unitIPConfig;
      const newConfigs: Record<string, CommDeviceConfig | null> = {};
      const newStatuses: Record<string, CommDeviceStatus | null> = {};

      for (const device of DEVICE_NAMES) {
        try {
          const configResponse = await messageSchedulerAPI.getCommDeviceConfig(ipAddress, device, port);
          const configData = await handleApiResponse<CommDeviceConfig>(configResponse);
          newConfigs[device] = configData;
        } catch (err) {
          console.debug(`Failed to fetch config for ${device}:`, err);
          newConfigs[device] = null;
        }

        try {
          const statusResponse = await messageSchedulerAPI.getCommDeviceStatus(ipAddress, device, port);
          const statusData = await handleApiResponse<CommDeviceStatus>(statusResponse);
          newStatuses[device] = statusData;
        } catch (err) {
          console.debug(`Failed to fetch status for ${device}:`, err);
          newStatuses[device] = null;
        }
      }

      setDeviceConfigs(newConfigs);
      setDeviceStatuses(newStatuses);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch device data';
      setError(message);
      toast.error('Error', { description: message });
    } finally {
      setLoading(false);
    }
  }, [unitIPConfig]);

  const loadSchedule = useCallback(async () => {
    if (!unitIPConfig?.ipAddress) return;

    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.getBuffersSchedule(ipAddress, scheduleHours, port);
      const data = await handleApiResponse<TransmissionSchedule>(response);
      setSchedule(data);
    } catch (err) {
      console.debug('Failed to load transmission schedule:', err);
    }
  }, [unitIPConfig, scheduleHours]);

  const handleScheduleHoursChange = useCallback(
    async (hours: number) => {
      setScheduleHours(hours);
      try {
        const { ipAddress, port } = unitIPConfig;
        const response = await messageSchedulerAPI.getBuffersSchedule(ipAddress, hours, port);
        const data = await handleApiResponse<TransmissionSchedule>(response);
        setSchedule(data);
      } catch (err) {
        console.debug('Failed to fetch schedule:', err);
      }
    },
    [unitIPConfig]
  );

  useEffect(() => {
    if (unitIPConfig?.ipAddress) {
      fetchDeviceData();
      loadSchedule();
    }

    autoRefreshRef.current = setInterval(() => {
      loadSchedule();
    }, 5000);

    return () => {
      if (autoRefreshRef.current) clearInterval(autoRefreshRef.current);
    };
  }, [unitIPConfig?.ipAddress, unitIPConfig?.port, fetchDeviceData, loadSchedule]);

  const handleOpenConfig = (device: string) => {
    setSelectedDevice(device);
    setEditingConfig(JSON.parse(JSON.stringify(deviceConfigs[device] || {})));
    setConfigDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setConfigDialogOpen(false);
    setSelectedDevice(null);
    setEditingConfig(null);
  };

  const handleApplyConfig = async () => {
    if (!selectedDevice || !editingConfig) return;

    setIsApplying(true);
    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.updateCommDeviceConfig(
        ipAddress,
        selectedDevice,
        editingConfig,
        port
      );
      await handleApiResponse(response);
      
      toast.success('Success', { description: `${selectedDevice} configuration updated` });
      setDeviceConfigs(prev => ({
        ...prev,
        [selectedDevice]: editingConfig
      }));
      
      handleCloseDialog();
      fetchDeviceData();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update configuration';
      toast.error('Error', { description: message });
    } finally {
      setIsApplying(false);
    }
  };

  const updateConfigField = (key: string, value: any) => {
    if (editingConfig) {
      setEditingConfig({
        ...editingConfig,
        [key]: value
      });
    }
  };

  const renderConfigValue = (value: any): string => {
    if (value === null || value === undefined) return 'N/A';
    if (typeof value === 'object') return JSON.stringify(value, null, 2);
    return String(value);
  };

  const renderStatusValue = (value: any): string => {
    if (value === null || value === undefined) return 'N/A';
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (typeof value === 'object') return JSON.stringify(value);
    return String(value);
  };

  const formatConfigForDisplay = (config: CommDeviceConfig): Record<string, any> => {
    const display: Record<string, any> = {};
    for (const [key, value] of Object.entries(config)) {
      if (typeof value === 'object' && value !== null) {
        display[key] = value;
      } else {
        display[key] = value;
      }
    }
    return display;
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

      {/* Device Cards */}
      {loading ? (
        <div className="flex items-center justify-center space-x-2 py-12">
          <RefreshCw className="w-5 h-5 animate-spin text-slate-500" />
          <p className="text-slate-500">Loading device data...</p>
        </div>
      ) : (
        <div className="grid gap-6 grid-cols-1 lg:grid-cols-2">
          {DEVICE_NAMES.map((device) => {
            const status = deviceStatuses[device];
            const isConnected = status?.connected || (status?.status === 'initialized');

            return (
              <Card key={device}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      {isConnected ? (
                        <Wifi className="w-5 h-5 text-green-600 dark:text-green-400" />
                      ) : (
                        <WifiOff className="w-5 h-5 text-slate-400 dark:text-slate-500" />
                      )}
                      <div>
                        <CardTitle className="capitalize">{device}</CardTitle>
                        <CardDescription>
                          {isConnected ? 'Connected' : 'Disconnected'}
                        </CardDescription>
                      </div>
                    </div>
                    <Button
                      onClick={() => handleOpenConfig(device)}
                      variant="outline"
                      size="sm"
                      className="gap-2"
                    >
                      <Settings className="w-4 h-4" />
                      Config
                    </Button>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Status Section */}
                  {status ? (
                    <div className="space-y-3">
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Status</h3>
                      <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-4 space-y-2">
                        {Object.entries(status).map(([key, value]) => (
                          <div key={key} className="flex justify-between items-start text-sm">
                            <span className="text-slate-600 dark:text-slate-400 font-medium capitalize">
                              {key.replace(/_/g, ' ')}
                            </span>
                            <span className="text-slate-900 dark:text-slate-100 text-right max-w-xs break-words">
                              {renderStatusValue(value)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-center p-8 bg-slate-50 dark:bg-slate-800 rounded-lg border border-dashed border-slate-300 dark:border-slate-600">
                      <p className="text-slate-500 dark:text-slate-400 text-sm">No status available</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Transmission Schedule */}
      {schedule && (
        <ScheduleForecast
          schedule={schedule}
          onHoursChange={handleScheduleHoursChange}
        />
      )}

      {/* Refresh Button */}
      <div className="flex gap-3">
        <Button onClick={fetchDeviceData} disabled={loading} variant="outline">
          <RefreshCw className="w-4 h-4 mr-2" />
          Refresh
        </Button>
      </div>

      {/* Configuration Modal */}
      <Dialog open={configDialogOpen} onOpenChange={setConfigDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="capitalize">
              {selectedDevice} Configuration
            </DialogTitle>
            <DialogDescription>
              View and edit the configuration settings for {selectedDevice}
            </DialogDescription>
          </DialogHeader>

          {editingConfig && (
            <div className="space-y-4 py-4">
              {Object.entries(editingConfig).map(([key, value]) => (
                <div key={key} className="space-y-2 border-b border-slate-200 dark:border-slate-700 pb-4 last:border-b-0">
                  <label className="text-sm font-semibold text-slate-900 dark:text-slate-100 capitalize">
                    {key.replace(/_/g, ' ')}
                  </label>

                  {typeof value === 'object' && value !== null ? (
                    <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
                      <pre className="text-xs text-slate-700 dark:text-slate-300 overflow-auto max-h-48">
                        {JSON.stringify(value, null, 2)}
                      </pre>
                      <textarea
                        value={JSON.stringify(value, null, 2)}
                        onChange={(e) => {
                          try {
                            updateConfigField(key, JSON.parse(e.target.value));
                          } catch {
                            // Keep previous value if JSON is invalid
                          }
                        }}
                        className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm font-mono"
                        rows={Math.min(Object.keys(value).length + 2, 8)}
                      />
                    </div>
                  ) : typeof value === 'boolean' ? (
                    <select
                      value={value ? 'true' : 'false'}
                      onChange={(e) => updateConfigField(key, e.target.value === 'true')}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm"
                    >
                      <option value="true">True</option>
                      <option value="false">False</option>
                    </select>
                  ) : typeof value === 'number' ? (
                    <input
                      type="number"
                      value={value}
                      onChange={(e) => updateConfigField(key, Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  ) : (
                    <input
                      type="text"
                      value={String(value)}
                      onChange={(e) => updateConfigField(key, e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm"
                    />
                  )}
                </div>
              ))}
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button
              onClick={handleCloseDialog}
              disabled={isApplying}
              variant="outline"
            >
              Cancel
            </Button>
            <Button
              onClick={handleApplyConfig}
              disabled={isApplying}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {isApplying ? 'Applying...' : 'Apply Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Info Box */}
      <Card className="bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800">
        <CardContent className="pt-6">
          <div className="flex gap-3">
            <AlertCircle className="w-5 h-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-blue-900 dark:text-blue-200">
                Communication Devices
              </p>
              <p className="text-blue-800 dark:text-blue-300 mt-1">
                Click the "Config" button to view and edit device settings.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
