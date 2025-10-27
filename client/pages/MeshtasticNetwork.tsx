import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, RefreshCw, Radio, AlertCircle, Satellite, Signal, Battery, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface Node {
  id: string;
  num: number;
  longName: string;
  shortName: string;
  hwModel: string;
  lastHeard: number;
  snr: number;
  rssi: number;
  position?: {
    latitude: number;
    longitude: number;
    altitude: number;
  };
  deviceMetrics?: {
    batteryLevel: number;
    voltage: number;
    channelUtilization: number;
    airUtilTx: number;
  };
}

interface NetworkStats {
  total_nodes: number;
  nodes_with_position: number;
  nodes_with_metrics: number;
  average_snr: number;
  average_rssi: number;
  error?: string;
}

const MeshtasticNetwork: React.FC = () => {
  const navigate = useNavigate();
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'disconnected' | 'error'>('disconnected');
  const [nodes, setNodes] = useState<Node[]>([]);
  const [stats, setStats] = useState<NetworkStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Fetch connection status
      const statusResponse = await fetch('/api/meshtastic/status');
      if (statusResponse.ok) {
        const statusData = await statusResponse.json();
        setConnectionStatus(statusData.connected ? 'connected' : 'disconnected');
      }

      // Fetch nodes
      const nodesResponse = await fetch('/api/meshtastic/nodes');
      if (nodesResponse.ok) {
        const nodesData = await nodesResponse.json();
        setNodes(nodesData.nodes || []);
      }

      // Fetch network stats
      const statsResponse = await fetch('/api/meshtastic/network/stats');
      if (statsResponse.ok) {
        const statsData = await statsResponse.json();
        setStats(statsData);
      }

      setLastUpdate(new Date());
    } catch (error) {
      console.error('Failed to fetch Meshtastic data:', error);
      setConnectionStatus('error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    // Poll every 30 seconds
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  const getSignalQuality = (snr: number): { label: string; color: string } => {
    if (snr >= 10) return { label: 'Excellent', color: 'text-green-600 dark:text-green-400' };
    if (snr >= 5) return { label: 'Good', color: 'text-green-500 dark:text-green-400' };
    if (snr >= 0) return { label: 'Fair', color: 'text-yellow-600 dark:text-yellow-400' };
    return { label: 'Poor', color: 'text-red-600 dark:text-red-400' };
  };

  const getBatteryStatus = (level: number): { label: string; color: string } => {
    if (level >= 75) return { label: 'Good', color: 'text-green-600 dark:text-green-400' };
    if (level >= 50) return { label: 'Fair', color: 'text-yellow-600 dark:text-yellow-400' };
    if (level >= 25) return { label: 'Low', color: 'text-orange-600 dark:text-orange-400' };
    return { label: 'Critical', color: 'text-red-600 dark:text-red-400' };
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/30 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 flex flex-col">
      {/* Header */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm border-b border-slate-200/60 dark:border-slate-700/60 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Button
              onClick={() => navigate('/')}
              variant="ghost"
              size="sm"
              className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center space-x-2">
                <Radio className="w-6 h-6" />
                <span>Meshtastic Network</span>
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                {connectionStatus === 'connected' ? '🟢 Connected' : connectionStatus === 'error' ? '🔴 Connection Error' : '🟡 Disconnected'}
              </p>
            </div>
          </div>
          <Button
            onClick={fetchData}
            variant="outline"
            size="sm"
            disabled={loading}
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 p-6 overflow-y-auto">
        <div className="space-y-6 max-w-6xl mx-auto">
          {/* Network Stats */}
          {stats && (
            <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600 dark:text-slate-400">Total Nodes</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">{stats.total_nodes}</div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600 dark:text-slate-400">With Position</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">{stats.nodes_with_position}</div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600 dark:text-slate-400">With Metrics</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">{stats.nodes_with_metrics}</div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600 dark:text-slate-400">Avg SNR</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">{stats.average_snr.toFixed(1)}dB</div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium text-slate-600 dark:text-slate-400">Avg RSSI</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">{stats.average_rssi.toFixed(0)}dBm</div>
                </CardContent>
              </Card>
            </div>
          )}

          {/* Nodes List */}
          <Card>
            <CardHeader>
              <CardTitle>Network Nodes</CardTitle>
              <CardDescription>
                {lastUpdate && `Last updated: ${lastUpdate.toLocaleTimeString()}`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {nodes.length === 0 ? (
                <div className="text-center py-8">
                  <AlertCircle className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                  <p className="text-muted-foreground">No nodes available</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {nodes.map((node) => {
                    const signal = getSignalQuality(node.snr);
                    const battery = node.deviceMetrics ? getBatteryStatus(node.deviceMetrics.batteryLevel) : null;

                    return (
                      <div
                        key={node.id}
                        className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {/* Node Info */}
                          <div>
                            <div className="flex items-start space-x-3">
                              <div className="flex-shrink-0 p-2 bg-blue-100 dark:bg-blue-900 rounded-lg">
                                <Satellite className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                              </div>
                              <div className="flex-1">
                                <h3 className="font-semibold text-slate-900 dark:text-slate-100">{node.longName}</h3>
                                <p className="text-sm text-slate-600 dark:text-slate-400">{node.shortName}</p>
                                <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">{node.hwModel}</p>
                              </div>
                            </div>

                            {node.position && (
                              <div className="mt-3 text-sm">
                                <p className="text-slate-600 dark:text-slate-400">
                                  📍 {node.position.latitude.toFixed(4)}°, {node.position.longitude.toFixed(4)}°
                                </p>
                              </div>
                            )}
                          </div>

                          {/* Signal & Metrics */}
                          <div className="grid grid-cols-2 gap-3">
                            <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700">
                              <div className="flex items-center space-x-2 mb-2">
                                <Signal className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                                <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Signal</span>
                              </div>
                              <p className={`font-semibold ${signal.color}`}>{node.snr}dB</p>
                              <p className="text-xs text-slate-500 dark:text-slate-500">{signal.label}</p>
                              <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">RSSI: {node.rssi}dBm</p>
                            </div>

                            {battery && (
                              <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700">
                                <div className="flex items-center space-x-2 mb-2">
                                  <Battery className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Battery</span>
                                </div>
                                <p className={`font-semibold ${battery.color}`}>{node.deviceMetrics?.batteryLevel}%</p>
                                <p className="text-xs text-slate-500 dark:text-slate-500">{battery.label}</p>
                                {node.deviceMetrics?.voltage && (
                                  <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">{node.deviceMetrics.voltage.toFixed(2)}V</p>
                                )}
                              </div>
                            )}

                            {node.deviceMetrics && (
                              <>
                                <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700">
                                  <div className="flex items-center space-x-2 mb-2">
                                    <Zap className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Channel</span>
                                  </div>
                                  <p className="font-semibold text-slate-900 dark:text-slate-100">{node.deviceMetrics.channelUtilization?.toFixed(1)}%</p>
                                  <p className="text-xs text-slate-500 dark:text-slate-500">Utilization</p>
                                </div>

                                <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700">
                                  <div className="flex items-center space-x-2 mb-2">
                                    <Radio className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">Air TX</span>
                                  </div>
                                  <p className="font-semibold text-slate-900 dark:text-slate-100">{node.deviceMetrics.airUtilTx?.toFixed(1)}%</p>
                                  <p className="text-xs text-slate-500 dark:text-slate-500">TX Util</p>
                                </div>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default MeshtasticNetwork;
