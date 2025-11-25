import { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { AlertCircle, RefreshCw, Trash2, CheckCircle, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';

export type AggregationMode = 'none' | 'min_max_avg' | 'batch';

export interface CommDeviceConfig {
  enabled: boolean;
  transmission_interval_seconds: number;
  aggregation_mode: AggregationMode;
  max_payload_bytes: number;
  backfill_rate_limit: {
    messages_per_second: number;
    batch_size: number;
  };
}

export interface ChannelRouting {
  target_comm: string;
  fallback_comm: string | null;
  enabled: boolean;
}

interface PairingCardProps {
  pairingIndex: number;
  channelName: string;
  routing: ChannelRouting;
  availableChannels: string[];
  availableDevices: string[];
  deviceConfigs: Map<string, CommDeviceConfig>;
  onApply: (channelName: string, routing: ChannelRouting, deviceUpdates: Map<string, Partial<CommDeviceConfig>>) => Promise<void>;
  onDelete: (channelName: string) => Promise<void>;
  onRefresh: () => void;
  isLoading?: boolean;
  deviceStatus?: Map<string, boolean>;
}

const formatOptions = [
  { value: 'none', label: 'None (Real-time)' },
  { value: 'min_max_avg', label: 'Min/Max/Avg (Compressed)' },
  { value: 'batch', label: 'Batch (Bundle)' },
];

export function PairingCard({
  pairingIndex,
  channelName,
  routing,
  availableChannels,
  availableDevices,
  deviceConfigs,
  onApply,
  onDelete,
  onRefresh,
  isLoading = false,
  deviceStatus = new Map(),
}: PairingCardProps) {
  const [localChannelName, setLocalChannelName] = useState(channelName);
  const [localRouting, setLocalRouting] = useState<ChannelRouting>(routing);
  const [localDeviceConfigs, setLocalDeviceConfigs] = useState<Map<string, Partial<CommDeviceConfig>>>(new Map());
  const [isApplying, setIsApplying] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);

  const primaryConfig = deviceConfigs.get(localRouting.target_comm);
  const fallbackConfig = localRouting.fallback_comm ? deviceConfigs.get(localRouting.fallback_comm) : null;

  const hasChanges = 
    localChannelName !== channelName ||
    localRouting.target_comm !== routing.target_comm ||
    localRouting.fallback_comm !== routing.fallback_comm ||
    localRouting.enabled !== routing.enabled ||
    localDeviceConfigs.size > 0;

  const getDeviceStatus = (deviceName: string): boolean => {
    return deviceStatus?.get(deviceName) ?? false;
  };

  const handleChannelChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setLocalChannelName(e.target.value);
  };

  const handleFormatChange = (format: AggregationMode) => {
    const updates = new Map(localDeviceConfigs);
    if (!updates.has(localRouting.target_comm)) {
      updates.set(localRouting.target_comm, {});
    }
    const deviceUpdate = updates.get(localRouting.target_comm)!;
    deviceUpdate.aggregation_mode = format;
    updates.set(localRouting.target_comm, deviceUpdate);
    setLocalDeviceConfigs(updates);
  };

  const handlePrimaryDeviceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    setLocalRouting({
      ...localRouting,
      target_comm: e.target.value,
    });
  };

  const handleFallbackDeviceChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const value = e.target.value || null;
    setLocalRouting({
      ...localRouting,
      fallback_comm: value,
    });
  };

  const handleAdvancedSettingChange = (deviceName: string, setting: string, value: number | string) => {
    const updates = new Map(localDeviceConfigs);
    if (!updates.has(deviceName)) {
      updates.set(deviceName, {});
    }
    const deviceUpdate = updates.get(deviceName)!;
    
    if (setting === 'interval') {
      deviceUpdate.transmission_interval_seconds = typeof value === 'string' ? parseInt(value) : value;
    } else if (setting === 'batchSize') {
      if (!deviceUpdate.backfill_rate_limit) {
        deviceUpdate.backfill_rate_limit = { messages_per_second: 0, batch_size: 0 };
      }
      deviceUpdate.backfill_rate_limit.batch_size = typeof value === 'string' ? parseInt(value) : value;
    } else if (setting === 'rateLimit') {
      if (!deviceUpdate.backfill_rate_limit) {
        deviceUpdate.backfill_rate_limit = { messages_per_second: 0, batch_size: 0 };
      }
      deviceUpdate.backfill_rate_limit.messages_per_second = typeof value === 'string' ? parseFloat(value) : (value as number);
    }
    
    updates.set(deviceName, deviceUpdate);
    setLocalDeviceConfigs(updates);
  };

  const handleApply = async () => {
    if (!localRouting.target_comm) {
      toast.error('Validation Error', { description: 'Primary device is required' });
      return;
    }

    setIsApplying(true);
    try {
      await onApply(localChannelName, localRouting, localDeviceConfigs);
      setLocalDeviceConfigs(new Map());
      toast.success('Pairing Updated', { description: `${localChannelName} pairing applied successfully` });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to apply pairing';
      toast.error('Error', { description: message });
    } finally {
      setIsApplying(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Delete pairing for "${localChannelName}"? This cannot be undone.`)) {
      return;
    }

    setIsDeleting(true);
    try {
      await onDelete(channelName);
      toast.success('Pairing Deleted', { description: `${channelName} pairing removed successfully` });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete pairing';
      toast.error('Error', { description: message });
    } finally {
      setIsDeleting(false);
    }
  };

  const handleReset = () => {
    setLocalChannelName(channelName);
    setLocalRouting(routing);
    setLocalDeviceConfigs(new Map());
  };

  const currentFormat = primaryConfig?.aggregation_mode || 'none';
  const displayedFormat = localDeviceConfigs.get(localRouting.target_comm)?.aggregation_mode || currentFormat;

  return (
    <Card className="border-slate-200 dark:border-slate-700">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="text-lg">
              Pairing {pairingIndex}: {localChannelName || 'Unnamed'}
            </CardTitle>
            <CardDescription>Configure channel to communication device routing</CardDescription>
          </div>
          <div className="flex items-center gap-3">
            {localRouting.enabled && <div className="w-3 h-3 bg-green-500 rounded-full"></div>}
            {!localRouting.enabled && <div className="w-3 h-3 bg-slate-400 rounded-full"></div>}
            <Button
              onClick={() => setIsExpanded(!isExpanded)}
              variant="outline"
              size="sm"
              className="gap-2"
            >
              {isExpanded ? 'Hide Details' : 'Edit Pairing'}
              <ChevronDown className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Channel Selection */}
        <div className="space-y-2">
          <Label htmlFor={`channel-${pairingIndex}`} className="text-sm font-semibold">
            1️⃣ Channel
          </Label>
          <select
            id={`channel-${pairingIndex}`}
            value={localChannelName}
            onChange={handleChannelChange}
            disabled={isApplying || isDeleting || isLoading}
            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
          >
            <option value="">Select a channel...</option>
            {availableChannels.map((channel) => (
              <option key={channel} value={channel}>
                {channel}
              </option>
            ))}
          </select>
        </div>

        {/* Format Selection */}
        <div className="space-y-3">
          <Label className="text-sm font-semibold">2️⃣ Format</Label>
          <div className="space-y-2">
            {formatOptions.map((option) => (
              <div key={option.value} className="flex items-center gap-3">
                <input
                  type="radio"
                  id={`format-${pairingIndex}-${option.value}`}
                  name={`format-${pairingIndex}`}
                  value={option.value}
                  checked={displayedFormat === option.value}
                  onChange={() => handleFormatChange(option.value as AggregationMode)}
                  disabled={isApplying || isDeleting || isLoading}
                  className="w-4 h-4 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                />
                <label
                  htmlFor={`format-${pairingIndex}-${option.value}`}
                  className="cursor-pointer text-sm text-slate-700 dark:text-slate-300"
                >
                  {option.label}
                </label>
              </div>
            ))}
          </div>
        </div>

        {/* Primary and Fallback Devices */}
        <div className="space-y-3">
          <Label className="text-sm font-semibold">3���⃣ Communication Devices</Label>
          <div className="space-y-3">
            {/* Primary */}
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <label htmlFor={`primary-${pairingIndex}`} className="text-xs text-slate-600 dark:text-slate-400 mb-1 block">
                  Primary
                </label>
                <select
                  id={`primary-${pairingIndex}`}
                  value={localRouting.target_comm}
                  onChange={handlePrimaryDeviceChange}
                  disabled={isApplying || isDeleting || isLoading}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select device...</option>
                  {availableDevices.map((device) => (
                    <option key={device} value={device}>
                      {device}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-center gap-1 mt-6">
                <div className={`w-2 h-2 rounded-full ${getDeviceStatus(localRouting.target_comm) ? 'bg-green-500' : 'bg-slate-400'}`}></div>
                <span className="text-xs text-slate-600 dark:text-slate-400">
                  {getDeviceStatus(localRouting.target_comm) ? 'Online' : 'Offline'}
                </span>
              </div>
            </div>

            {/* Fallback */}
            <div className="flex items-center gap-2">
              <div className="flex-1">
                <label htmlFor={`fallback-${pairingIndex}`} className="text-xs text-slate-600 dark:text-slate-400 mb-1 block">
                  Fallback
                </label>
                <select
                  id={`fallback-${pairingIndex}`}
                  value={localRouting.fallback_comm || ''}
                  onChange={handleFallbackDeviceChange}
                  disabled={isApplying || isDeleting || isLoading}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">None</option>
                  {availableDevices.filter((d) => d !== localRouting.target_comm).map((device) => (
                    <option key={device} value={device}>
                      {device}
                    </option>
                  ))}
                </select>
              </div>
              {localRouting.fallback_comm && (
                <div className="flex items-center justify-center gap-1 mt-6">
                  <div className={`w-2 h-2 rounded-full ${getDeviceStatus(localRouting.fallback_comm) ? 'bg-green-500' : 'bg-slate-400'}`}></div>
                  <span className="text-xs text-slate-600 dark:text-slate-400">
                    {getDeviceStatus(localRouting.fallback_comm) ? 'Online' : 'Offline'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {isExpanded && (
          <>
            {/* Advanced Settings */}
            <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-700">
              <Label className="text-sm font-semibold">⚙️ Advanced Settings (Primary Device)</Label>
              <div className="grid grid-cols-1 gap-3 pl-4">
                {/* Interval */}
                <div>
                  <label htmlFor={`interval-${pairingIndex}`} className="text-xs text-slate-600 dark:text-slate-400 mb-1 block">
                    Transmission Interval (seconds)
                  </label>
                  <input
                    id={`interval-${pairingIndex}`}
                    type="number"
                    min="1"
                    max="86400"
                    value={
                      localDeviceConfigs.get(localRouting.target_comm)?.transmission_interval_seconds ??
                      primaryConfig?.transmission_interval_seconds ??
                      300
                    }
                    onChange={(e) => handleAdvancedSettingChange(localRouting.target_comm, 'interval', e.target.value)}
                    disabled={isApplying || isDeleting || isLoading}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {(() => {
                      const seconds = localDeviceConfigs.get(localRouting.target_comm)?.transmission_interval_seconds ??
                        primaryConfig?.transmission_interval_seconds ?? 300;
                      const minutes = Math.floor(seconds / 60);
                      const hours = Math.floor(minutes / 60);
                      if (hours > 0) return `${hours}h ${minutes % 60}m`;
                      if (minutes > 0) return `${minutes}m`;
                      return `${seconds}s`;
                    })()}
                  </p>
                </div>

                {/* Batch Size */}
                <div>
                  <label htmlFor={`batch-${pairingIndex}`} className="text-xs text-slate-600 dark:text-slate-400 mb-1 block">
                    Batch Size (messages)
                  </label>
                  <input
                    id={`batch-${pairingIndex}`}
                    type="number"
                    min="1"
                    max="10000"
                    value={
                      localDeviceConfigs.get(localRouting.target_comm)?.backfill_rate_limit?.batch_size ??
                      primaryConfig?.backfill_rate_limit?.batch_size ??
                      50
                    }
                    onChange={(e) => handleAdvancedSettingChange(localRouting.target_comm, 'batchSize', e.target.value)}
                    disabled={isApplying || isDeleting || isLoading}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* Rate Limit */}
                <div>
                  <label htmlFor={`rate-${pairingIndex}`} className="text-xs text-slate-600 dark:text-slate-400 mb-1 block">
                    Rate Limit (messages/sec)
                  </label>
                  <input
                    id={`rate-${pairingIndex}`}
                    type="number"
                    min="0.1"
                    max="1000"
                    step="0.1"
                    value={
                      localDeviceConfigs.get(localRouting.target_comm)?.backfill_rate_limit?.messages_per_second ??
                      primaryConfig?.backfill_rate_limit?.messages_per_second ??
                      10
                    }
                    onChange={(e) => handleAdvancedSettingChange(localRouting.target_comm, 'rateLimit', e.target.value)}
                    disabled={isApplying || isDeleting || isLoading}
                    className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Enabled Toggle */}
            <div className="flex items-center gap-3 pt-4 border-t border-slate-200 dark:border-slate-700">
              <input
                type="checkbox"
                id={`enabled-${pairingIndex}`}
                checked={localRouting.enabled}
                onChange={(e) => setLocalRouting({ ...localRouting, enabled: e.target.checked })}
                disabled={isApplying || isDeleting || isLoading}
                className="w-4 h-4 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              />
              <label htmlFor={`enabled-${pairingIndex}`} className="text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                Enabled
              </label>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-2 pt-4 border-t border-slate-200 dark:border-slate-700">
              <Button
                onClick={handleApply}
                disabled={!hasChanges || isApplying || isDeleting || isLoading}
                className="bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-50"
              >
                {isApplying ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Applying...
                  </>
                ) : (
                  <>
                    <CheckCircle className="w-4 h-4 mr-2" />
                    Apply
                  </>
                )}
              </Button>

              {hasChanges && (
                <Button onClick={handleReset} disabled={isApplying || isDeleting || isLoading} variant="outline">
                  Reset
                </Button>
              )}

              <Button
                onClick={handleDelete}
                disabled={isDeleting || isApplying || isLoading}
                variant="destructive"
                className="ml-auto"
              >
                {isDeleting ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Deleting...
                  </>
                ) : (
                  <>
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete Pairing
                  </>
                )}
              </Button>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
