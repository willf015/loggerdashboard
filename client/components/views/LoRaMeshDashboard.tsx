import { useEffect, useState, useMemo } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertCircle, TrendingUp, Signal, Zap, Radio, MapPin, AlertTriangle } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';

interface Node {
  id: string;
  num: number;
  longName: string;
  shortName: string;
  hwModel: string;
  lastHeard: number;
  snr: number;
  rssi: number;
  channel?: number;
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

// Helper to check if a node is sharing its data (has full decrypted info)
const isNodeSharingData = (node: Node): boolean => {
  // Nodes on your channel have full longName and shortName
  // Generic names like "Meshtastic !xxxx" or "Unknown" indicate encrypted/unavailable data
  if (!node.longName || !node.shortName) return false;

  // Check if it's a generic name pattern (node ID in name = encrypted)
  const isGenericName = node.longName.includes('Meshtastic ') ||
                       node.longName === 'Unknown' ||
                       node.longName.startsWith('!');

  return !isGenericName;
};

interface HealthMetrics {
  healthScore: number;
  totalNodes: number;
  averageSNR: number;
  averageRSSI: number;
  channelUtilization: number;
  airUtilTx: number;
  nodesWithLowBattery: number;
  nodesWithMetrics: number;
  nodesWithPosition: number;
  alerts: Alert[];
}

interface Alert {
  severity: 'critical' | 'warning' | 'info';
  message: string;
  metric: string;
}

export function LoRaMeshDashboard() {
  const [nodes, setNodes] = useState<Node[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);

  const fetchData = async () => {
    setLoading(true);
    try {
      const response = await fetch('/api/meshtastic/nodes');
      if (response.ok) {
        const data = await response.json();
        const allNodesData = data.nodes || [];

        // Filter to only show nodes sharing their data (on your channel)
        const nodesWithData = allNodesData.filter(isNodeSharingData);
        setNodes(nodesWithData);

        setLastUpdate(new Date());
      }
    } catch (error) {
      console.error('Failed to fetch Meshtastic nodes:', error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  const metrics = useMemo(() => {
    const calculateHealthMetrics = (): HealthMetrics => {
      if (nodes.length === 0) {
        return {
          healthScore: 0,
          totalNodes: 0,
          averageSNR: 0,
          averageRSSI: 0,
          channelUtilization: 0,
          airUtilTx: 0,
          nodesWithLowBattery: 0,
          nodesWithMetrics: 0,
          nodesWithPosition: 0,
          alerts: []
        };
      }

      const snrValues = nodes.map(n => n.snr);
      const rssiValues = nodes.map(n => n.rssi);
      const channelValues = nodes
        .filter(n => n.deviceMetrics?.channelUtilization !== undefined)
        .map(n => n.deviceMetrics!.channelUtilization);
      const airTxValues = nodes
        .filter(n => n.deviceMetrics?.airUtilTx !== undefined)
        .map(n => n.deviceMetrics!.airUtilTx);

      const avg = (arr: number[]) => arr.length ? arr.reduce((a, b) => a + b) / arr.length : 0;

      const averageSNR = avg(snrValues);
      const averageRSSI = avg(rssiValues);
      const channelUtilization = avg(channelValues);
      const airUtilTx = avg(airTxValues);


      const nodesWithLowBattery = nodes.filter(
        n => n.deviceMetrics && n.deviceMetrics.batteryLevel < 20
      ).length;

      const nodesWithMetrics = nodes.filter(n => n.deviceMetrics).length;
      const nodesWithPosition = nodes.filter(n => n.position).length;

      // Calculate health score (0-100)
      let score = 50; // Base score

      // Signal quality (max +25)
      if (averageSNR > 5) score += 20;
      else if (averageSNR > 0) score += 10;

      // RSSI quality (max +15)
      if (averageRSSI > -100) score += 15;
      else if (averageRSSI > -110) score += 10;
      else if (averageRSSI > -120) score += 5;

      // Channel utilization (max +20)
      if (channelUtilization < 25) score += 20;
      else if (channelUtilization < 40) score += 10;


      // Reduce score for alerts
      const alerts: Alert[] = [];

      if (averageSNR < 0) {
        alerts.push({ severity: 'critical', message: 'Critical SNR below 0 dB', metric: 'SNR' });
        score -= 15;
      }

      if (nodesWithLowBattery > 0) {
        alerts.push({ severity: 'warning', message: `${nodesWithLowBattery} node(s) with low battery`, metric: 'Battery' });
        score -= 10;
      }

      if (channelUtilization > 40) {
        alerts.push({ severity: 'warning', message: `High channel utilization: ${channelUtilization.toFixed(1)}%`, metric: 'Channel' });
        score -= 10;
      }

      if (airUtilTx > 15) {
        alerts.push({ severity: 'warning', message: `High TX utilization: ${airUtilTx.toFixed(1)}%`, metric: 'TX' });
        score -= 5;
      }

      if (nodes.length < 2) {
        alerts.push({ severity: 'info', message: 'Network has very few nodes', metric: 'Nodes' });
      }

      score = Math.max(0, Math.min(100, score));

      return {
        healthScore: score,
        totalNodes: nodes.length,
        averageSNR,
        averageRSSI,
        channelUtilization,
        airUtilTx,
        nodesWithLowBattery,
        nodesWithMetrics,
        nodesWithPosition,
        alerts
      };
    };

    return calculateHealthMetrics();
  }, [nodes]);

  const getHealthColor = (score: number) => {
    if (score >= 75) return { bg: 'bg-green-50 dark:bg-green-950', text: 'text-green-700 dark:text-green-300', badge: 'bg-green-100 dark:bg-green-900', dot: 'bg-green-500' };
    if (score >= 50) return { bg: 'bg-yellow-50 dark:bg-yellow-950', text: 'text-yellow-700 dark:text-yellow-300', badge: 'bg-yellow-100 dark:bg-yellow-900', dot: 'bg-yellow-500' };
    return { bg: 'bg-red-50 dark:bg-red-950', text: 'text-red-700 dark:text-red-300', badge: 'bg-red-100 dark:bg-red-900', dot: 'bg-red-500' };
  };

  const getSignalQuality = (snr: number) => {
    if (snr > 5) return { label: 'Excellent', color: 'text-green-600 dark:text-green-400' };
    if (snr > 0) return { label: 'Good', color: 'text-green-500 dark:text-green-400' };
    if (snr >= -5) return { label: 'Fair', color: 'text-yellow-600 dark:text-yellow-400' };
    return { label: 'Poor', color: 'text-red-600 dark:text-red-400' };
  };

  const getRSSIQuality = (rssi: number) => {
    if (rssi > -100) return { label: 'Excellent', color: 'text-green-600 dark:text-green-400' };
    if (rssi > -110) return { label: 'Good', color: 'text-green-500 dark:text-green-400' };
    if (rssi > -120) return { label: 'Fair', color: 'text-yellow-600 dark:text-yellow-400' };
    return { label: 'Poor', color: 'text-red-600 dark:text-red-400' };
  };

  const healthColor = getHealthColor(metrics.healthScore);

  const formatLastHeard = (timestamp: number): string => {
    if (!timestamp || timestamp === 0) return '--';

    const now = Date.now() / 1000; // Convert to seconds
    const secondsAgo = Math.floor(now - timestamp);

    if (secondsAgo < 0) return 'now';
    if (secondsAgo < 60) return `${secondsAgo}s ago`;

    const minutesAgo = Math.floor(secondsAgo / 60);
    if (minutesAgo < 60) return `${minutesAgo}m ago`;

    const hoursAgo = Math.floor(minutesAgo / 60);
    if (hoursAgo < 24) return `${hoursAgo}h ago`;

    const daysAgo = Math.floor(hoursAgo / 24);
    return `${daysAgo}d ago`;
  };

  return (
    <div className="p-6 space-y-6 max-w-7xl mx-auto">

      {/* Alerts */}
      {metrics.alerts.length > 0 && (
        <Card className="border-red-200 dark:border-red-900">
          <CardHeader>
            <CardTitle className="flex items-center space-x-2 text-red-700 dark:text-red-400">
              <AlertTriangle className="w-5 h-5" />
              <span>Active Alerts</span>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {metrics.alerts.map((alert, i) => (
                <div key={i} className={`p-3 rounded-lg border-l-4 ${
                  alert.severity === 'critical' ? 'border-red-500 bg-red-50 dark:bg-red-950' :
                  alert.severity === 'warning' ? 'border-yellow-500 bg-yellow-50 dark:bg-yellow-950' :
                  'border-blue-500 bg-blue-50 dark:bg-blue-950'
                }`}>
                  <p className={`text-sm font-medium ${
                    alert.severity === 'critical' ? 'text-red-700 dark:text-red-300' :
                    alert.severity === 'warning' ? 'text-yellow-700 dark:text-yellow-300' :
                    'text-blue-700 dark:text-blue-300'
                  }`}>{alert.message}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Network Health Score */}
        <Card className={`${healthColor.bg} border-2 ${healthColor.badge}`}>
          <CardHeader>
            <CardTitle className="text-base flex items-center justify-between">
              <span>Network Health Score</span>
              <div className="text-3xl font-bold">{metrics.healthScore}</div>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div>
                <p className="text-sm text-slate-600 dark:text-slate-400">Active Nodes</p>
                <p className="text-2xl font-bold">{metrics?.totalNodes ?? 0}</p>
              </div>
              <div>
                <p className="text-sm text-slate-600 dark:text-slate-400">Avg Signal (SNR)</p>
                <p className="text-2xl font-bold">{(metrics?.averageSNR ?? 0).toFixed(1)} dB</p>
              </div>
              <div>
                <p className="text-sm text-slate-600 dark:text-slate-400">Avg RSSI</p>
                <p className="text-2xl font-bold">{(metrics?.averageRSSI ?? 0).toFixed(0)} dBm</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Signal Quality */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center space-x-2">
              <Signal className="w-5 h-5" />
              <span>Signal Quality</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-sm text-slate-600 dark:text-slate-400">SNR (Signal-to-Noise)</p>
              <div className="flex items-baseline space-x-2 mt-1">
                <p className="text-2xl font-bold">{(metrics?.averageSNR ?? 0).toFixed(1)}</p>
                <p className="text-sm text-slate-600 dark:text-slate-400">dB</p>
              </div>
              <p className={`text-xs mt-1 ${getSignalQuality(metrics?.averageSNR ?? 0).color}`}>
                {getSignalQuality(metrics?.averageSNR ?? 0).label}
              </p>
            </div>
            <div>
              <p className="text-sm text-slate-600 dark:text-slate-400">RSSI (Signal Strength)</p>
              <div className="flex items-baseline space-x-2 mt-1">
                <p className="text-2xl font-bold">{(metrics?.averageRSSI ?? 0).toFixed(0)}</p>
                <p className="text-sm text-slate-600 dark:text-slate-400">dBm</p>
              </div>
              <p className={`text-xs mt-1 ${getRSSIQuality(metrics?.averageRSSI ?? 0).color}`}>
                {getRSSIQuality(metrics?.averageRSSI ?? 0).label}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Network Load */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center space-x-2">
              <Zap className="w-5 h-5" />
              <span>Network Load</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1">
                <p className="text-sm text-slate-600 dark:text-slate-400">Channel Utilization</p>
                <p className="text-sm font-bold">{(metrics?.channelUtilization ?? 0).toFixed(1)}%</p>
              </div>
              <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    (metrics?.channelUtilization ?? 0) < 25 ? 'bg-green-500' :
                    (metrics?.channelUtilization ?? 0) < 40 ? 'bg-yellow-500' :
                    'bg-red-500'
                  }`}
                  style={{ width: `${Math.min(100, metrics?.channelUtilization ?? 0)}%` }}
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">Target: &lt; 25%</p>
            </div>
            <div>
              <div className="flex items-center justify-between mb-1">
                <p className="text-sm text-slate-600 dark:text-slate-400">Air Utilization TX</p>
                <p className="text-sm font-bold">{(metrics?.airUtilTx ?? 0).toFixed(1)}%</p>
              </div>
              <div className="w-full h-2 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all ${
                    (metrics?.airUtilTx ?? 0) < 10 ? 'bg-green-500' :
                    (metrics?.airUtilTx ?? 0) < 15 ? 'bg-yellow-500' :
                    'bg-red-500'
                  }`}
                  style={{ width: `${Math.min(100, metrics?.airUtilTx ?? 0)}%` }}
                />
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-500 mt-1">Target: &lt; 10%</p>
            </div>
          </CardContent>
        </Card>
      </div>


      {/* Nodes List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Radio className="w-5 h-5" />
            <span>Network Nodes</span>
          </CardTitle>
          <CardDescription>
            {lastUpdate && `Last updated: ${lastUpdate.toLocaleTimeString()}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center py-8">
              <p className="text-muted-foreground">Loading nodes...</p>
            </div>
          ) : nodes.length === 0 ? (
            <div className="text-center py-8">
              <AlertCircle className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
              <p className="text-muted-foreground">No nodes available</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700">
                    <th className="text-left p-2">Name</th>
                    <th className="text-left p-2">Signal (SNR)</th>
                    <th className="text-left p-2">RSSI</th>
                    <th className="text-left p-2">Battery</th>
                    <th className="text-left p-2">Channel Util</th>
                    <th className="text-left p-2">Last Heard</th>
                    <th className="text-left p-2">Position</th>
                  </tr>
                </thead>
                <tbody>
                  {nodes
                    .sort((a, b) => (b.snr ?? 0) - (a.snr ?? 0))
                    .slice(0, 20)
                    .map((node) => (
                      <tr key={node.id} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                        <td className="p-2">
                          <div>
                            <p className="font-medium">{node.longName || 'Unknown'}</p>
                            <p className="text-xs text-slate-500">{node.shortName || '--'}</p>
                          </div>
                        </td>
                        <td className="p-2">
                          <span className={`font-bold ${getSignalQuality(node.snr ?? 0).color}`}>
                            {(node.snr ?? 0).toFixed(1)} dB
                          </span>
                        </td>
                        <td className="p-2">
                          <span className={`font-bold ${getRSSIQuality(node.rssi ?? 0).color}`}>
                            {(node.rssi ?? 0).toFixed(0)} dBm
                          </span>
                        </td>
                        <td className="p-2">
                          {node.deviceMetrics ? (
                            <span className="font-bold">{node.deviceMetrics.batteryLevel ?? '--'}%</span>
                          ) : (
                            <span className="text-slate-400">--</span>
                          )}
                        </td>
                        <td className="p-2">
                          {node.deviceMetrics ? (
                            <span className="text-sm">{(node.deviceMetrics.channelUtilization ?? 0).toFixed(1)}%</span>
                          ) : (
                            <span className="text-slate-400">--</span>
                          )}
                        </td>
                        <td className="p-2">
                          <span className="text-sm text-slate-600 dark:text-slate-400">
                            {formatLastHeard(node.lastHeard)}
                          </span>
                        </td>
                        <td className="p-2">
                          {node.position ? (
                            <span className="flex items-center space-x-1 text-xs">
                              <MapPin className="w-3 h-3" />
                              <span>{(node.position.latitude ?? 0).toFixed(3)}°, {(node.position.longitude ?? 0).toFixed(3)}°</span>
                            </span>
                          ) : (
                            <span className="text-slate-400">--</span>
                          )}
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
