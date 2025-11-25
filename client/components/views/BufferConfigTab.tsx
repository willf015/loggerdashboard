import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { AlertCircle, RefreshCw, CheckCircle, Clock, Send, Clock3 } from 'lucide-react';
import { toast } from 'sonner';
import { messageSchedulerAPI, handleApiResponse } from '@/lib/api';
import type { UnitIPConfig, BufferConfig } from 'system-view';

interface BufferConfigTabProps {
  unitId: string;
  unitIPConfig: UnitIPConfig | null;
}

interface BufferStatus {
  total_messages: number;
  untransmitted_messages: number;
  transmitted_messages: number;
  db_size_bytes: number;
  db_size_mb: number;
  oldest_message_age_hours?: number;
  newest_message_age_seconds?: number;
  last_cleanup_at?: string | null;
  last_backfill_at?: string | null;
}

interface BufferMessagePayload {
  sensor_id?: string;
  gps?: {
    lat: number;
    lon: number;
  };
  temperature?: number;
  humidity?: number | null;
  [key: string]: any;
}

interface BufferMessageMetadata {
  location?: {
    region: string;
    deployment_site: string;
  };
  processed_at?: string;
  [key: string]: any;
}

interface BufferMessage {
  id: number;
  channel: string;
  buoy_id: string;
  message_type: string;
  timestamp: string;
  payload: BufferMessagePayload;
  metadata: BufferMessageMetadata;
  transmitted: boolean;
  transmitted_at?: string | null;
  [key: string]: any;
}

interface BufferMessagesResponse {
  messages?: BufferMessage[];
  count?: number;
  total?: number;
}

export function BufferConfigTab({
  unitId,
  unitIPConfig,
}: BufferConfigTabProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [messagesLoading, setMessagesLoading] = useState(false);
  const [config, setConfig] = useState<BufferConfig>({
    enabled: false,
    max_age_hours: 24,
    max_size_mb: 1000,
    cleanup_interval_seconds: 3600,
    backfill_rate_limit: {
      enabled: false,
      messages_per_second: 100,
      batch_size: 50,
    },
  });
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<BufferStatus | null>(null);
  const [pendingMessages, setPendingMessages] = useState<BufferMessage[]>([]);
  const [sentMessages, setSentMessages] = useState<BufferMessage[]>([]);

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

  // Fetch Buffer config from unit
  const fetchConfig = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.getBufferConfig(ipAddress, port);
      const data = await handleApiResponse<BufferConfig>(response);
      setConfig(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch Buffer configuration';
      setError(message);
      toast.error('Fetch Error', { description: message });
    } finally {
      setLoading(false);
    }
  }, [unitIPConfig]);

  // Fetch buffer status
  const fetchStatus = useCallback(async () => {
    setStatusLoading(true);
    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.getBufferStatus(ipAddress, port);
      const data = await handleApiResponse<BufferStatus>(response);
      setStatus(data);
    } catch (err) {
      console.debug('Failed to fetch buffer status:', err);
    } finally {
      setStatusLoading(false);
    }
  }, [unitIPConfig]);

  // Fetch pending messages
  const fetchPendingMessages = useCallback(async () => {
    setMessagesLoading(true);
    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.getBufferMessages(ipAddress, 50, false, port);
      const data = await handleApiResponse<BufferMessagesResponse>(response);
      setPendingMessages(data.messages || []);
    } catch (err) {
      console.debug('Failed to fetch pending messages:', err);
      setPendingMessages([]);
    } finally {
      setMessagesLoading(false);
    }
  }, [unitIPConfig]);

  // Fetch sent messages
  const fetchSentMessages = useCallback(async () => {
    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.getBufferMessages(ipAddress, 50, true, port);
      const data = await handleApiResponse<BufferMessagesResponse>(response);
      setSentMessages(data.messages || []);
    } catch (err) {
      console.debug('Failed to fetch sent messages:', err);
      setSentMessages([]);
    }
  }, [unitIPConfig]);

  // Load config on mount
  useEffect(() => {
    if (unitIPConfig?.ipAddress) {
      fetchConfig();
      fetchStatus();
      fetchPendingMessages();
      fetchSentMessages();
    }
  }, [unitIPConfig]);

  // Save config to unit
  const handleSave = async () => {
    setSaving(true);
    setError(null);

    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.updateBufferConfig(ipAddress, config, port);
      await handleApiResponse(response);
      toast.success('Configuration Saved', {
        description: 'Buffer configuration updated successfully',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save configuration';
      setError(message);
      toast.error('Save Error', { description: message });
    } finally {
      setSaving(false);
    }
  };

  // Refresh all data
  const handleRefreshAll = async () => {
    fetchConfig();
    fetchStatus();
    fetchPendingMessages();
    fetchSentMessages();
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

      {/* Buffer Status Card */}
      {!statusLoading && status && (
        <Card>
          <CardHeader>
            <CardTitle>Buffer Status</CardTitle>
            <CardDescription>Current buffer statistics</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 grid-cols-2 md:grid-cols-4">
              <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-lg">
                <p className="text-sm text-slate-600 dark:text-slate-400 mb-1">Total Messages</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">{status.total_messages}</p>
              </div>
              <div className="p-4 bg-orange-50 dark:bg-orange-950 rounded-lg">
                <p className="text-sm text-orange-700 dark:text-orange-300 mb-1">Untransmitted</p>
                <p className="text-2xl font-bold text-orange-900 dark:text-orange-100">{status.untransmitted_messages}</p>
              </div>
              <div className="p-4 bg-green-50 dark:bg-green-950 rounded-lg">
                <p className="text-sm text-green-700 dark:text-green-300 mb-1">Transmitted</p>
                <p className="text-2xl font-bold text-green-900 dark:text-green-100">{status.transmitted_messages}</p>
              </div>
              <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-lg">
                <p className="text-sm text-slate-600 dark:text-slate-400 mb-1">Database Size</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                  {(status?.db_size_mb ?? 0).toFixed(2)} MB
                </p>
              </div>
            </div>
            {(status.oldest_message_age_hours !== undefined || status.newest_message_age_seconds !== undefined) && (
              <div className="mt-4 pt-4 border-t border-slate-200 dark:border-slate-700 grid gap-4 grid-cols-2 md:grid-cols-3">
                {status?.oldest_message_age_hours !== undefined && status?.oldest_message_age_hours !== null && (
                  <div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">Oldest Message</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{(status.oldest_message_age_hours ?? 0).toFixed(2)} hrs</p>
                  </div>
                )}
                {status?.newest_message_age_seconds !== undefined && status?.newest_message_age_seconds !== null && (
                  <div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">Newest Message</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{(status.newest_message_age_seconds ?? 0).toFixed(2)} secs</p>
                  </div>
                )}
                {status.last_cleanup_at && (
                  <div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">Last Cleanup</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {new Date(status.last_cleanup_at).toLocaleString()}
                    </p>
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Pending Messages */}
      {!messagesLoading && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock3 className="w-5 h-5" />
              Messages Waiting to Send
            </CardTitle>
            <CardDescription>Messages pending transmission ({pendingMessages.length})</CardDescription>
          </CardHeader>
          <CardContent>
            {pendingMessages.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700">
                      <th className="text-left py-2 px-3 text-slate-600 dark:text-slate-400">ID</th>
                      <th className="text-left py-2 px-3 text-slate-600 dark:text-slate-400">Buoy</th>
                      <th className="text-left py-2 px-3 text-slate-600 dark:text-slate-400">Type</th>
                      <th className="text-left py-2 px-3 text-slate-600 dark:text-slate-400">Timestamp</th>
                      <th className="text-left py-2 px-3 text-slate-600 dark:text-slate-400">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pendingMessages.slice(0, 10).map((msg, idx) => (
                      <tr key={idx} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800">
                        <td className="py-2 px-3 text-slate-900 dark:text-slate-100 font-mono text-xs">{msg.id}</td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400">{msg.buoy_id}</td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400 text-xs">{msg.message_type}</td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400 text-xs">
                          {msg.timestamp ? new Date(msg.timestamp).toLocaleString() : 'N/A'}
                        </td>
                        <td className="py-2 px-3">
                          <span className="px-2 py-1 text-xs font-semibold bg-orange-100 dark:bg-orange-900 text-orange-800 dark:text-orange-200 rounded">
                            PENDING
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {pendingMessages.length > 10 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                    Showing 10 of {pendingMessages.length} pending messages
                  </p>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-center p-8 bg-slate-50 dark:bg-slate-800 rounded-lg border border-dashed border-slate-300 dark:border-slate-600">
                <p className="text-slate-500 dark:text-slate-400">No messages waiting to send</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Recently Sent Messages */}
      {!messagesLoading && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Send className="w-5 h-5" />
              Recently Sent Messages
            </CardTitle>
            <CardDescription>Messages successfully transmitted ({sentMessages.length})</CardDescription>
          </CardHeader>
          <CardContent>
            {sentMessages.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-700">
                      <th className="text-left py-2 px-3 text-slate-600 dark:text-slate-400">ID</th>
                      <th className="text-left py-2 px-3 text-slate-600 dark:text-slate-400">Buoy</th>
                      <th className="text-left py-2 px-3 text-slate-600 dark:text-slate-400">Type</th>
                      <th className="text-left py-2 px-3 text-slate-600 dark:text-slate-400">Timestamp</th>
                      <th className="text-left py-2 px-3 text-slate-600 dark:text-slate-400">Sent At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sentMessages.slice(0, 10).map((msg, idx) => (
                      <tr key={idx} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800">
                        <td className="py-2 px-3 text-slate-900 dark:text-slate-100 font-mono text-xs">{msg.id}</td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400">{msg.buoy_id}</td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400 text-xs">{msg.message_type}</td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400 text-xs">
                          {msg.timestamp ? new Date(msg.timestamp).toLocaleString() : 'N/A'}
                        </td>
                        <td className="py-2 px-3 text-slate-600 dark:text-slate-400 text-xs">
                          {msg.transmitted_at ? new Date(msg.transmitted_at).toLocaleString() : 'N/A'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {sentMessages.length > 10 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                    Showing 10 of {sentMessages.length} sent messages
                  </p>
                )}
              </div>
            ) : (
              <div className="flex items-center justify-center p-8 bg-slate-50 dark:bg-slate-800 rounded-lg border border-dashed border-slate-300 dark:border-slate-600">
                <p className="text-slate-500 dark:text-slate-400">No recently sent messages</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Loading State */}
      {loading && (
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center justify-center space-x-2">
              <RefreshCw className="w-5 h-5 animate-spin text-slate-500" />
              <p className="text-slate-500">Loading Buffer configuration...</p>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Config Form */}
      {!loading && (
        <Card>
          <CardHeader>
            <CardTitle>Buffer Configuration</CardTitle>
            <CardDescription>Configure buffer storage and cleanup settings</CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Enabled Toggle */}
            <div className="space-y-3">
              <div className="flex items-center space-x-2">
                <input
                  id="enabled"
                  type="checkbox"
                  checked={config.enabled}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      enabled: e.target.checked,
                    })
                  }
                  disabled={saving}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <Label htmlFor="enabled" className="text-base font-medium">
                  Enable Buffering
                </Label>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enable message buffering to store messages locally
              </p>
            </div>

            {/* Max Age Hours */}
            <div className="space-y-3">
              <Label htmlFor="max_age_hours" className="text-base font-medium">
                Max Age (hours)
              </Label>
              <input
                id="max_age_hours"
                type="number"
                min="1"
                step="1"
                value={config.max_age_hours}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    max_age_hours: parseInt(e.target.value) || 24,
                  })
                }
                disabled={saving}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Maximum age of buffered messages before deletion (in hours)
              </p>
            </div>

            {/* Max Size MB */}
            <div className="space-y-3">
              <Label htmlFor="max_size_mb" className="text-base font-medium">
                Max Size (MB)
              </Label>
              <input
                id="max_size_mb"
                type="number"
                min="1"
                step="10"
                value={config.max_size_mb}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    max_size_mb: parseInt(e.target.value) || 1000,
                  })
                }
                disabled={saving}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Maximum total size of buffered messages (in MB)
              </p>
            </div>

            {/* Cleanup Interval Seconds */}
            <div className="space-y-3">
              <Label htmlFor="cleanup_interval_seconds" className="text-base font-medium">
                Cleanup Interval (seconds)
              </Label>
              <input
                id="cleanup_interval_seconds"
                type="number"
                min="10"
                step="10"
                value={config.cleanup_interval_seconds}
                onChange={(e) =>
                  setConfig({
                    ...config,
                    cleanup_interval_seconds: parseInt(e.target.value) || 3600,
                  })
                }
                disabled={saving}
                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <p className="text-xs text-slate-500 dark:text-slate-400">
                How often to run cleanup to remove old messages (in seconds)
              </p>
            </div>

            {/* Backfill Rate Limit Section */}
            <div className="space-y-3 pt-4 border-t border-slate-200 dark:border-slate-700">
              <div className="flex items-center space-x-2">
                <input
                  id="backfill_enabled"
                  type="checkbox"
                  checked={config.backfill_rate_limit?.enabled || false}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      backfill_rate_limit: {
                        ...config.backfill_rate_limit,
                        enabled: e.target.checked,
                      },
                    })
                  }
                  disabled={saving}
                  className="w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <Label htmlFor="backfill_enabled" className="text-base font-medium">
                  Backfill Rate Limiting
                </Label>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Enable rate limiting for message backfill operations
              </p>

              {/* Messages Per Second */}
              <div className="space-y-2">
                <Label htmlFor="messages_per_second" className="text-sm font-medium">
                  Messages Per Second
                </Label>
                <input
                  id="messages_per_second"
                  type="number"
                  min="1"
                  step="1"
                  value={config.backfill_rate_limit?.messages_per_second || 100}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      backfill_rate_limit: {
                        ...config.backfill_rate_limit,
                        messages_per_second: parseInt(e.target.value) || 100,
                      },
                    })
                  }
                  disabled={saving}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Maximum messages to send per second during backfill
                </p>
              </div>

              {/* Batch Size */}
              <div className="space-y-2">
                <Label htmlFor="batch_size" className="text-sm font-medium">
                  Batch Size
                </Label>
                <input
                  id="batch_size"
                  type="number"
                  min="1"
                  step="1"
                  value={config.backfill_rate_limit?.batch_size || 50}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      backfill_rate_limit: {
                        ...config.backfill_rate_limit,
                        batch_size: parseInt(e.target.value) || 50,
                      },
                    })
                  }
                  disabled={saving}
                  className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Number of messages to send in each batch during backfill
                </p>
              </div>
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
                onClick={handleRefreshAll}
                disabled={loading || saving || statusLoading || messagesLoading}
                variant="outline"
              >
                <RefreshCw className="w-4 h-4 mr-2" />
                Refresh All
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
