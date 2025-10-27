import React, { useState, useEffect } from 'react';
import { RefreshCw, AlertCircle, CheckCircle, Radio, Signal, Satellite, TrendingUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

interface NetworkStats {
  total_nodes: number;
  nodes_with_position: number;
  nodes_with_metrics: number;
  average_snr: number;
  average_rssi: number;
  channel_utilization?: number;
  air_util_tx?: number;
  error?: string;
}

const NetworkDiagnosticsContent: React.FC = () => {
  const [stats, setStats] = useState<NetworkStats | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'disconnected' | 'error'>('disconnected');
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  const fetchNetworkHealth = async () => {
    setIsLoading(true);
    setError(null);
    try {
      // Check connection status
      const statusResponse = await fetch('/api/meshtastic/status');
      if (statusResponse.ok) {
        const statusData = await statusResponse.json();
        setConnectionStatus(statusData.connected ? 'connected' : 'disconnected');
      }

      // Fetch network statistics
      const response = await fetch('/api/meshtastic/network/stats');
      if (!response.ok) {
        throw new Error('Failed to fetch network statistics');
      }
      
      const data: NetworkStats = await response.json();
      setStats(data);
      setLastUpdate(new Date());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred while fetching network data');
      setConnectionStatus('error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchNetworkHealth();
    // Poll every 30 seconds
    const interval = setInterval(fetchNetworkHealth, 30000);
    return () => clearInterval(interval);
  }, []);

  // Calculate network health score (0-100)
  const calculateHealthScore = (): number => {
    if (!stats) return 0;
    
    let score = 100;
    
    // Deduct for low node count
    if (stats.total_nodes === 0) score -= 50;
    else if (stats.total_nodes < 3) score -= 20;
    
    // Deduct for low average SNR
    if (stats.average_snr < 0) score -= 30;
    else if (stats.average_snr < 5) score -= 15;
    
    // Deduct for high RSSI (worse signal)
    if (stats.average_rssi > -80) score -= 10;
    else if (stats.average_rssi > -100) score -= 5;
    
    // Bonus for high position coverage
    if (stats.nodes_with_position > 0) {
      const positionCoverage = (stats.nodes_with_position / stats.total_nodes) * 100;
      if (positionCoverage > 80) score += 5;
    }
    
    return Math.max(0, Math.min(100, score));
  };

  const getHealthStatusColor = (score: number): { bg: string; text: string; label: string } => {
    if (score >= 80) return { bg: 'bg-green-50 dark:bg-green-900/20', text: 'text-green-600 dark:text-green-400', label: 'Healthy' };
    if (score >= 60) return { bg: 'bg-yellow-50 dark:bg-yellow-900/20', text: 'text-yellow-600 dark:text-yellow-400', label: 'Fair' };
    return { bg: 'bg-red-50 dark:bg-red-900/20', text: 'text-red-600 dark:text-red-400', label: 'Poor' };
  };

  const getSignalQuality = (snr: number): { label: string; color: string } => {
    if (snr >= 10) return { label: 'Excellent', color: 'text-green-600 dark:text-green-400' };
    if (snr >= 5) return { label: 'Good', color: 'text-green-500 dark:text-green-400' };
    if (snr >= 0) return { label: 'Fair', color: 'text-yellow-600 dark:text-yellow-400' };
    return { label: 'Poor', color: 'text-red-600 dark:text-red-400' };
  };

  const healthScore = calculateHealthScore();
  const healthStatus = getHealthStatusColor(healthScore);
  const signalQuality = getSignalQuality(stats?.average_snr || 0);

  return (
    <div className="space-y-6">
      {/* Controls */}
      <div className="flex justify-end">
        <Button
          onClick={fetchNetworkHealth}
          variant="outline"
          size="sm"
          disabled={isLoading}
          className="gap-2"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Error Message */}
      {error && (
        <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-red-900 dark:text-red-200">Connection Error</p>
            <p className="text-sm text-red-800 dark:text-red-300 mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* Network Health Score - Main Card */}
      {stats && (
        <Card className={`border-2 ${healthStatus.bg}`}>
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-lg">Network Health</CardTitle>
                <CardDescription>Overall mesh network status and performance</CardDescription>
              </div>
              {connectionStatus === 'connected' ? (
                <CheckCircle className="w-8 h-8 text-green-600 dark:text-green-400" />
              ) : (
                <AlertCircle className="w-8 h-8 text-red-600 dark:text-red-400" />
              )}
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="flex items-end gap-6">
              <div>
                <div className={`text-5xl font-bold ${healthStatus.text}`}>
                  {healthScore}
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 mt-2">Health Score</p>
              </div>
              <div>
                <p className={`text-xl font-semibold ${healthStatus.text}`}>
                  {healthStatus.label}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                  {connectionStatus === 'connected' ? 'Connected to mesh network' : 'Disconnected from mesh network'}
                </p>
              </div>
            </div>
            {lastUpdate && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-4">
                Last updated: {lastUpdate.toLocaleTimeString()}
              </p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Key Metrics Grid */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-600 dark:text-slate-400 flex items-center gap-2">
                <Satellite className="w-4 h-4" />
                Active Nodes
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                {stats.total_nodes}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">nodes in network</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-600 dark:text-slate-400 flex items-center gap-2">
                <Signal className="w-4 h-4" />
                Avg Signal (SNR)
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-3xl font-bold ${signalQuality.color}`}>
                {stats.average_snr.toFixed(1)}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">{signalQuality.label}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-600 dark:text-slate-400">
                Avg Signal Strength
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                {stats.average_rssi.toFixed(0)}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">dBm</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-600 dark:text-slate-400 flex items-center gap-2">
                <TrendingUp className="w-4 h-4" />
                Positioned Nodes
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                {stats.nodes_with_position}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                {stats.total_nodes > 0 
                  ? `${((stats.nodes_with_position / stats.total_nodes) * 100).toFixed(0)}% coverage`
                  : 'no nodes'
                }
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Secondary Metrics */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-600 dark:text-slate-400">
                Nodes with Metrics
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                {stats.nodes_with_metrics}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                {stats.total_nodes > 0 
                  ? `${((stats.nodes_with_metrics / stats.total_nodes) * 100).toFixed(0)}% reporting metrics`
                  : 'no nodes'
                }
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium text-slate-600 dark:text-slate-400">
                Mesh Network Status
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex items-center gap-2 mt-1">
                <div className={`w-3 h-3 rounded-full ${connectionStatus === 'connected' ? 'bg-green-500' : 'bg-red-500'}`} />
                <span className="text-slate-900 dark:text-slate-100 font-semibold">
                  {connectionStatus === 'connected' ? 'Connected' : connectionStatus === 'error' ? 'Error' : 'Disconnected'}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
                {connectionStatus === 'connected' 
                  ? 'Network is operational'
                  : 'Unable to connect to network'
                }
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Information Card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Network Diagnostics Overview</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-slate-600 dark:text-slate-400 space-y-3">
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">Network Health Score</p>
            <p>
              A composite metric (0-100) indicating overall mesh network health based on active nodes, signal quality, and coverage.
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">Active Nodes</p>
            <p>
              The total count of devices currently connected to and participating in the mesh network.
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">Signal Quality (SNR)</p>
            <p>
              Average Signal-to-Noise Ratio across all nodes. Higher values indicate better signal quality. 0dB+ is good, 5dB+ is excellent.
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100 mb-1">Geographic Coverage</p>
            <p>
              The percentage of active nodes that have reported position data, indicating geographic distribution of the network.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default NetworkDiagnosticsContent;
