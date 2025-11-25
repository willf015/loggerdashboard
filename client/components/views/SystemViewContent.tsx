import { useMemo, useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertCircle, Package, X, Lightbulb, Droplets, Thermometer, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { KitPinsDialog } from '@/components/unit/KitPinsDialog';
import { MessageTimeline } from '@/components/dashboard/MessageTimeline';
import { UnitIPConfig } from '@/components/unit/UnitSystemSettings';

interface KitInfo {
  kit_type: string;
  pico_mac?: string;
  pico_ip?: string;
  firmware_version?: string;
  capabilities?: any;
}

interface Kit {
  id?: string;
  name?: string;
  kit_type: string;
  status: string;
  last_heartbeat?: number;
  alive: boolean;
  info?: KitInfo;
  lastUpdate?: string;
  [key: string]: any;
}

interface SystemViewContentProps {
  unitType: string;
  unitId: string;
  unitColor: string;
  kits?: Kit[];
  loading?: boolean;
  hasFetchedKits?: boolean;
  unitIPConfig?: UnitIPConfig | null;
}

export function SystemViewContent({
  unitType,
  unitId,
  unitColor,
  kits = [],
  loading = false,
  hasFetchedKits = false,
  unitIPConfig = null,
}: SystemViewContentProps) {
  const [selectedKit, setSelectedKit] = useState<Kit | null>(null);
  const [pinsDialogOpen, setPinsDialogOpen] = useState(false);
  const [ledStatus, setLedStatus] = useState<'on' | 'off'>('off');
  const [sensorData, setSensorData] = useState({
    pressure: 1013.25,
    temperature: 22.5
  });
  const [recentMessages, setRecentMessages] = useState<any[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);

  // Only use actual fetched kits, no mock fallbacks
  const displayKits = kits;

  const fetchRecentMessages = useCallback(async () => {
    try {
      setLoadingMessages(true);
      const response = await fetch(`/api/influxdb/all-messages?timeRange=-24h&limit=1000`);

      if (!response.ok) {
        console.debug(`API response status: ${response.status} ${response.statusText}`);
        setRecentMessages([]);
        return;
      }

      const data = await response.json();
      if (data.success && data.results && data.results.length > 0) {
        const result = data.results[0];
        const columns = result.columns || [];

        // Convert array format to objects
        let messages = (result.values || []).map((row: any) => {
          const obj: any = {};
          columns.forEach((col: string, idx: number) => {
            obj[col] = row[idx];
          });
          return obj;
        });

        // Filter by unitId if viewing a specific unit
        if (unitId && unitId !== 'all') {
          messages = messages.filter((msg: any) => msg.buoy_id === unitId);
        }

        setRecentMessages(messages);
      } else {
        setRecentMessages([]);
      }
    } catch (error) {
      console.debug('Failed to fetch recent messages:', error instanceof Error ? error.message : String(error));
      setRecentMessages([]);
    } finally {
      setLoadingMessages(false);
    }
  }, [unitId]);

  useEffect(() => {
    fetchRecentMessages();
    const interval = setInterval(() => {
      fetchRecentMessages();
    }, 5000); // Refresh every 5 seconds
    return () => clearInterval(interval);
  }, [fetchRecentMessages]);

  const handleKitClick = (kit: Kit) => {
    setSelectedKit(kit);
  };

  const handleLedToggle = () => {
    setLedStatus(prev => prev === 'on' ? 'off' : 'on');
  };

  const handleRefreshSensors = () => {
    setSensorData({
      pressure: (Math.random() * 20 + 1003.25),
      temperature: (Math.random() * 10 + 17.5)
    });
  };

  const normalizeStatus = (status: any, alive?: boolean): 'healthy' | 'warning' | 'error' => {
    if (alive === false) return 'error';
    if (!status) return 'healthy';
    const statusStr = String(status).toLowerCase();
    if (statusStr === 'offline') return 'error';
    if (statusStr === 'warning') return 'warning';
    if (statusStr === 'error') return 'error';
    return 'healthy';
  };

  const getStatusColor = (status: 'healthy' | 'warning' | 'error') => {
    switch (status) {
      case 'healthy':
        return { bg: 'bg-green-50 dark:bg-green-950', border: 'border-green-200 dark:border-green-800', text: 'text-green-700 dark:text-green-300', badge: 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200' };
      case 'warning':
        return { bg: 'bg-yellow-50 dark:bg-yellow-950', border: 'border-yellow-200 dark:border-yellow-800', text: 'text-yellow-700 dark:text-yellow-300', badge: 'bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-200' };
      case 'error':
        return { bg: 'bg-red-50 dark:bg-red-950', border: 'border-red-200 dark:border-red-800', text: 'text-red-700 dark:text-red-300', badge: 'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200' };
      default:
        return { bg: 'bg-green-50 dark:bg-green-950', border: 'border-green-200 dark:border-green-800', text: 'text-green-700 dark:text-green-300', badge: 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200' };
    }
  };

  const statusDisplayText: Record<'healthy' | 'warning' | 'error', string> = {
    healthy: 'Healthy',
    warning: 'Warning',
    error: 'Error'
  };

  const formatTime = (timestamp: string | number) => {
    if (!timestamp) return 'N/A';
    try {
      let dateStr = String(timestamp);

      // Truncate nanoseconds if present: "2025-11-17T20:37:39.118629888" -> "2025-11-17T20:37:39"
      if (dateStr.includes('T') && dateStr.includes('.')) {
        const parts = dateStr.split('.');
        dateStr = parts[0];
      }

      // Parse as UTC by adding 'Z' if not present
      if (!dateStr.includes('Z') && dateStr.includes('T')) {
        dateStr = dateStr + 'Z';
      }

      const utcDate = new Date(dateStr);

      if (isNaN(utcDate.getTime())) {
        return 'Invalid time';
      }

      // Manually convert UTC to EST (UTC-5)
      const estDate = new Date(utcDate.getTime() - (5 * 60 * 60 * 1000));

      let hours = estDate.getUTCHours();
      const minutes = String(estDate.getUTCMinutes()).padStart(2, '0');
      const seconds = String(estDate.getUTCSeconds()).padStart(2, '0');

      const isPM = hours >= 12;
      const hours12 = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
      const hoursStr = String(hours12).padStart(2, '0');
      const ampm = isPM ? 'PM' : 'AM';

      return `${hoursStr}:${minutes}:${seconds} ${ampm}`;
    } catch {
      return String(timestamp);
    }
  };

  const formatDate = (timestamp: string | number) => {
    if (!timestamp) return 'N/A';
    try {
      let dateStr = String(timestamp);

      // Truncate nanoseconds if present
      if (dateStr.includes('T') && dateStr.includes('.')) {
        const parts = dateStr.split('.');
        dateStr = parts[0];
      }

      // Parse as UTC by adding 'Z' if not present
      if (!dateStr.includes('Z') && dateStr.includes('T')) {
        dateStr = dateStr + 'Z';
      }

      const utcDate = new Date(dateStr);

      if (isNaN(utcDate.getTime())) {
        return 'Invalid date';
      }

      // Manually convert UTC to EST (UTC-5)
      const estDate = new Date(utcDate.getTime() - (5 * 60 * 60 * 1000));

      const month = String(estDate.getUTCMonth() + 1).padStart(2, '0');
      const day = String(estDate.getUTCDate()).padStart(2, '0');
      const year = estDate.getUTCFullYear();

      return `${month}/${day}/${year}`;
    } catch {
      return String(timestamp);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* System Image - Left Side */}
        <Card>
          <CardHeader>
            <CardTitle>System Overview</CardTitle>
            <CardDescription>{unitType === 'drifter' ? 'Drifter Unit' : unitType === 'buoy' ? 'Buoy Unit' : 'Shore Station'}</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-center p-8">
            <div className={`w-32 h-32 rounded-2xl flex items-center justify-center flex-shrink-0 ${unitColor === 'green' ? 'bg-green-600' : unitColor === 'blue' ? 'bg-blue-600' : 'bg-purple-600'}`}>
              <span className="text-white font-bold text-6xl">{unitType === 'drifter' ? 'D' : unitType === 'buoy' ? 'B' : 'S'}</span>
            </div>
          </CardContent>
        </Card>

        {/* Kits Status - Right Side */}
        <Card>
          <CardHeader>
            <CardTitle>Kit Status</CardTitle>
            <CardDescription>{displayKits.length} kits installed</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-8">
                <div className="text-muted-foreground">Loading kit status...</div>
              </div>
            ) : !hasFetchedKits ? (
              <div className="text-center py-8">
                <div className="text-muted-foreground">Configure REST API connection in unit settings</div>
              </div>
            ) : displayKits.length === 0 ? (
              <div className="text-center py-8">
                <AlertCircle className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                <div className="text-muted-foreground">No kits data available</div>
              </div>
            ) : (
              <div className="space-y-3">
                {displayKits.map((kit, index) => {
                  const normalizedStatus = normalizeStatus(kit.status, kit.alive);
                  const statusColor = getStatusColor(normalizedStatus);
                  const kitKey = kit.id || kit.kit_type || `kit-${index}`;
                  const kitLabel = kit.name || `${kit.kit_type || 'Kit'} ${index + 1}`;
                  const pico_ip = kit.info?.pico_ip;
                  const firmware = kit.info?.firmware_version;

                  return (
                    <button
                      key={kitKey}
                      onClick={() => handleKitClick(kit)}
                      className={`w-full p-3 rounded-lg border ${statusColor.bg} ${statusColor.border} transition-all hover:shadow-md cursor-pointer`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3 text-left min-w-0 flex-1">
                          <Package className={`w-5 h-5 ${statusColor.text} flex-shrink-0`} />
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-slate-900 dark:text-slate-100">
                              {kitLabel}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-400 space-y-1 mt-1">
                              {kit.status && (
                                <div>Status: <span className="font-medium">{kit.status}</span></div>
                              )}
                              {kit.last_heartbeat !== undefined && (
                                <div>Heartbeat: <span className="font-medium">{kit.last_heartbeat}s ago</span></div>
                              )}
                              {pico_ip && (
                                <div>IP: <code className="bg-slate-200 dark:bg-slate-700 px-1 rounded text-xs">{pico_ip}</code></div>
                              )}
                              {firmware && (
                                <div>FW: <span className="font-medium">{firmware}</span></div>
                              )}
                            </div>
                          </div>
                        </div>
                        <span className={`text-xs font-semibold px-2 py-1 rounded-full flex-shrink-0 ${statusColor.badge}`}>
                          {statusDisplayText[normalizedStatus]}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Message Timeline Card */}
      <MessageTimeline messages={recentMessages} unitId={unitId} />

      {/* Recent Messages Card */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent Messages</CardTitle>
            <CardDescription>Last 25 messages received from all units</CardDescription>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={fetchRecentMessages}
            disabled={loadingMessages}
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${loadingMessages ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </CardHeader>
        <CardContent>
          {loadingMessages ? (
            <div className="text-center py-8">
              <div className="text-muted-foreground">Loading messages...</div>
            </div>
          ) : recentMessages.length === 0 ? (
            <div className="text-center py-8">
              <AlertCircle className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
              <div className="text-muted-foreground">No messages available</div>
            </div>
          ) : (
            <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-lg">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
                    <th className="px-4 py-3 text-left font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      Time
                    </th>
                    <th className="px-4 py-3 text-left font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      Unit ID
                    </th>
                    <th className="px-4 py-3 text-left font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      Message ID
                    </th>
                    <th className="px-4 py-3 text-left font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                      Type
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                  {recentMessages.slice(0, 25).map((msg, idx) => (
                    <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors">
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 text-xs whitespace-nowrap">
                        <div className="font-medium">{formatTime(msg.time)}</div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">{formatDate(msg.time)}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 font-medium">
                        {msg.buoy_id || 'Unknown'}
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300 font-mono text-xs">
                        <code className="bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded">
                          {msg.id ? String(msg.id).substring(0, 12) : '—'}
                        </code>
                      </td>
                      <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                        <span className="inline-block px-2 py-1 bg-slate-100 dark:bg-slate-800 rounded text-xs font-medium">
                          {msg.type_ || msg.type || '—'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {recentMessages.length > 25 && (
                <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800 text-center text-sm text-slate-600 dark:text-slate-400">
                  Showing 25 of {recentMessages.length} messages (see timeline for all)
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Kit Detail Modal */}
      <Dialog open={!!selectedKit} onOpenChange={(open) => !open && setSelectedKit(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center space-x-2">
              <Package className="w-5 h-5" />
              <span>{selectedKit?.name}</span>
            </DialogTitle>
            <DialogDescription>
              Configure and monitor {selectedKit?.name} features
            </DialogDescription>
          </DialogHeader>

          {selectedKit && (
            <div className="space-y-6">
              {/* Pin Control - if REST API is configured */}
              {unitIPConfig?.ipAddress && (
                <Card className="border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950">
                  <CardHeader>
                    <CardTitle className="text-base flex items-center space-x-2">
                      <Lightbulb className="w-4 h-4" />
                      <span>Pin Control</span>
                    </CardTitle>
                    <CardDescription>
                      Control pins on {selectedKit.name}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button
                      onClick={() => setPinsDialogOpen(true)}
                      className="w-full"
                    >
                      Manage Pins
                    </Button>
                  </CardContent>
                </Card>
              )}

              {/* LED Control */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center space-x-2">
                    <Lightbulb className="w-4 h-4" />
                    <span>LED Control</span>
                  </CardTitle>
                  <CardDescription>
                    Control the indicator LED on the {selectedKit.name}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-medium">
                      LED Status: <span className={ledStatus === 'on' ? 'text-yellow-600 dark:text-yellow-400' : 'text-slate-600 dark:text-slate-400'}>
                        {ledStatus === 'on' ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <Button
                      onClick={handleLedToggle}
                      variant={ledStatus === 'on' ? 'default' : 'outline'}
                    >
                      {ledStatus === 'on' ? 'Turn Off' : 'Turn On'}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Pressure Sensor */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center space-x-2">
                    <Droplets className="w-4 h-4" />
                    <span>Pressure Sensor</span>
                  </CardTitle>
                  <CardDescription>
                    Current atmospheric pressure reading
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                        {sensorData.pressure.toFixed(2)} mb
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Standard: 1013.25 mb
                      </div>
                    </div>
                    <Button
                      onClick={handleRefreshSensors}
                      variant="outline"
                      size="sm"
                    >
                      Refresh
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Temperature Sensor */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center space-x-2">
                    <Thermometer className="w-4 h-4" />
                    <span>Temperature Sensor</span>
                  </CardTitle>
                  <CardDescription>
                    Current temperature reading
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                        {sensorData.temperature.toFixed(1)}°C
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Room temperature
                      </div>
                    </div>
                    <Button
                      onClick={handleRefreshSensors}
                      variant="outline"
                      size="sm"
                    >
                      Refresh
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Kit Pins Control Dialog */}
      {selectedKit && unitIPConfig?.ipAddress && (
        <KitPinsDialog
          open={pinsDialogOpen}
          onOpenChange={setPinsDialogOpen}
          kitId={selectedKit.id || selectedKit.name}
          kitName={selectedKit.name}
          unitIP={unitIPConfig.ipAddress}
          unitPort={unitIPConfig.port || 8000}
        />
      )}
    </div>
  );
}
