import { useState, useEffect, useCallback, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { AlertCircle, RefreshCw, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { messageSchedulerAPI, handleApiResponse } from '@/lib/api';
import { BuffersResponse } from '@/system-view/types';
import { ChannelGatewaySection } from './BufferSections/ChannelGatewaySection';

interface BufferConfigTabProps {
  unitIPConfig: any;
}

// The 5 channels we display
const GATEWAY_CHANNELS = [
  'tx_ready:status_minimal',
  'tx_ready:status_full',
  'tx_ready:sensor_summary',
  'tx_ready:alert',
  'tx_ready:detection',
];

export function BufferConfigTab({ unitIPConfig }: BufferConfigTabProps) {
  // Main data state
  const [buffers, setBuffers] = useState<BuffersResponse | null>(null);

  // UI state
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Refs
  const autoRefreshRef = useRef<NodeJS.Timeout | null>(null);
  const errorShownRef = useRef(false);

  if (!unitIPConfig?.ipAddress) {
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

  const { ipAddress, port } = unitIPConfig;

  const loadBuffers = useCallback(async () => {
    try {
      const buffersResponse = await messageSchedulerAPI.getGatewayBuffers(ipAddress, port);
      const buffersData = await handleApiResponse<BuffersResponse>(buffersResponse);

      setBuffers(buffersData);
      setError(null);
      errorShownRef.current = false;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load buffers';
      if (!errorShownRef.current) {
        setError(message);
        errorShownRef.current = true;
      }
      toast.error('Error', { description: message });
    }
  }, [ipAddress, port]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await loadBuffers();
      toast.success('Success', { description: 'Buffers refreshed' });
    } finally {
      setRefreshing(false);
    }
  }, [loadBuffers]);

  // Initial load and auto-refresh setup
  useEffect(() => {
    const initialize = async () => {
      setLoading(true);
      await loadBuffers();
      setLoading(false);
    };

    initialize();

    autoRefreshRef.current = setInterval(loadBuffers, 5000);
    return () => {
      if (autoRefreshRef.current) clearInterval(autoRefreshRef.current);
    };
  }, [loadBuffers]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-semibold text-slate-900 dark:text-slate-100">
          Gateway Configuration
        </h2>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          Monitor and manage gateway rules and buffers by channel
        </p>
      </div>

      {/* Error Display */}
      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-lg flex items-start space-x-3">
          <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-red-800 dark:text-red-300">Error</p>
            <p className="text-sm text-red-700 dark:text-red-400 mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* Loading State */}
      {loading ? (
        <div className="flex items-center justify-center space-x-2 py-12">
          <RefreshCw className="w-5 h-5 animate-spin text-slate-500" />
          <p className="text-slate-500">Loading gateway configuration...</p>
        </div>
      ) : (
        <>
          {/* Channel Sections */}
          <div className="space-y-3">
            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
              Channels
            </h3>
            <div className="space-y-2">
              {GATEWAY_CHANNELS.map(channelName => (
                <ChannelGatewaySection
                  key={channelName}
                  channelName={channelName}
                  unitIPConfig={unitIPConfig}
                  channelBuffers={buffers?.channel_buffers || []}
                  aggregateBuffers={buffers?.aggregate_buffers || []}
                />
              ))}
            </div>
          </div>

          {/* Refresh Controls */}
          <div className="flex justify-end gap-2">
            <Button onClick={handleRefresh} disabled={refreshing} variant="outline" size="sm">
              <RefreshCw className={`w-4 h-4 mr-2 ${refreshing ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
