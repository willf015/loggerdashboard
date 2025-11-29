import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { AlertCircle, Wifi, Zap, Cpu, Settings } from 'lucide-react';
import { authenticatedGet, handleApiResponse } from '@/lib/api';

interface KitInfo {
  kit_type: string;
  pico_mac: string;
  pico_ip: string;
  firmware_version: string;
  capabilities: string[] | null;
}

interface HardwareComponent {
  component_id: string;
  name: string;
  model: string;
  firmware_version: string;
  kit_type: string;
  health: {
    status: string;
    uptime_seconds: number;
    error_count: number;
    last_error: string | null;
    last_error_time: string | null;
    readings_count: number;
    failed_readings_count: number;
    last_reading_time: string | null;
    last_reading_value: any;
  };
  registered_at: number;
  last_updated: number;
}

interface Kit {
  kit_type: string;
  status: string;
  last_heartbeat: number;
  alive: boolean;
  info: KitInfo;
  components?: HardwareComponent[];
}

interface KitsTabProps {
  unitId: string;
  unitIPConfig: {
    ipAddress: string;
    port: string;
  } | null;
}

export function KitsTab({ unitId, unitIPConfig }: KitsTabProps) {
  const [kits, setKits] = useState<Kit[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchHardwareComponents = async (kit_type: string): Promise<HardwareComponent[]> => {
    try {
      const response = await authenticatedGet(
        `/api/hardware/kit/${encodeURIComponent(kit_type)}/components?ip=${encodeURIComponent(unitIPConfig!.ipAddress)}&port=${encodeURIComponent(unitIPConfig!.port)}`
      );

      if (response.ok) {
        try {
          const data = await handleApiResponse<HardwareComponent[]>(response);
          return Array.isArray(data) ? data : [];
        } catch (parseErr) {
          console.error(`Failed to parse hardware components response for ${kit_type}:`, parseErr);
          return [];
        }
      } else if (response.status === 404) {
        // Endpoint doesn't exist or not implemented yet, silently fail
        return [];
      }
      return [];
    } catch (err) {
      console.error(`Failed to fetch hardware components for ${kit_type}:`, err);
      return [];
    }
  };

  useEffect(() => {
    if (!unitIPConfig?.ipAddress || !unitIPConfig?.port) {
      setLoading(false);
      setError('IP address and port required');
      return;
    }

    const fetchKits = async () => {
      setLoading(true);
      setError(null);
      try {
        const response = await authenticatedGet(
          `/api/unit-kits-list?ip=${encodeURIComponent(unitIPConfig.ipAddress)}&port=${encodeURIComponent(unitIPConfig.port)}`
        );

        if (response.ok) {
          const data = await handleApiResponse<any>(response);
          let kitsList = Array.isArray(data) ? data : data.kits || [];

          // Fetch hardware components for each kit
          kitsList = await Promise.all(
            kitsList.map(async (kit) => ({
              ...kit,
              components: await fetchHardwareComponents(kit.info.kit_type),
            }))
          );

          setKits(kitsList);
        } else {
          setError(`Failed to fetch kits (HTTP ${response.status})`);
          setKits([]);
        }
      } catch (err) {
        console.error('Failed to fetch kits:', err);
        setError(err instanceof Error ? err.message : 'Failed to fetch kits');
        setKits([]);
      } finally {
        setLoading(false);
      }
    };

    fetchKits();
  }, [unitIPConfig]);

  // Update elapsed time display every minute
  useEffect(() => {
    const timer = setInterval(() => {
      setKits([...kits]); // Force re-render to update elapsed time
    }, 60000); // Update every 60 seconds

    return () => clearInterval(timer);
  }, [kits]);

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case 'online':
        return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
      case 'offline':
        return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
      default:
        return 'bg-gray-100 text-gray-800 dark:bg-gray-700 dark:text-gray-200';
    }
  };

  const formatTimestamp = (timestamp: number) => {
    const date = new Date(timestamp * 1000);
    return date.toLocaleString();
  };

  const formatElapsedTime = (timestamp: number) => {
    const now = Date.now() / 1000;
    const secondsElapsed = now - timestamp;

    if (secondsElapsed < 60) {
      return `${Math.round(secondsElapsed)} seconds ago`;
    }

    const minutesElapsed = secondsElapsed / 60;
    if (minutesElapsed < 60) {
      return `${Math.round(minutesElapsed)} minute${Math.round(minutesElapsed) !== 1 ? 's' : ''} ago`;
    }

    const hoursElapsed = minutesElapsed / 60;
    if (hoursElapsed < 24) {
      return `${Math.round(hoursElapsed)} hour${Math.round(hoursElapsed) !== 1 ? 's' : ''} ago`;
    }

    const daysElapsed = hoursElapsed / 24;
    return `${Math.round(daysElapsed)} day${Math.round(daysElapsed) !== 1 ? 's' : ''} ago`;
  };

  const formatUptime = (seconds: number) => {
    if (seconds === 0) return 'N/A';

    const days = Math.floor(seconds / 86400);
    const hours = Math.floor((seconds % 86400) / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);

    const parts = [];
    if (days > 0) parts.push(`${days}d`);
    if (hours > 0) parts.push(`${hours}h`);
    if (minutes > 0) parts.push(`${minutes}m`);

    return parts.length > 0 ? parts.join(' ') : '< 1m';
  };

  if (!unitIPConfig?.ipAddress) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>REST API configuration required. Please configure IP address and port in Unit Settings.</AlertDescription>
      </Alert>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center p-8">
        <div className="space-y-3 text-center">
          <div className="animate-spin w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full mx-auto"></div>
          <p className="text-sm text-muted-foreground">Loading kits...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  if (!kits || kits.length === 0) {
    return (
      <Alert>
        <AlertCircle className="h-4 w-4" />
        <AlertDescription>No kits found or data not available.</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {kits.map((kit, idx) => (
          <div
            key={kit.info?.pico_mac || idx}
            className="relative"
            style={{ perspective: '1000px' }}
          >
            <Card className="overflow-hidden h-full rounded-l-3xl rounded-r-3xl border-l-8 border-r-8 relative shadow-lg transition-all duration-300 hover:shadow-xl"
              style={{
                backgroundImage: `linear-gradient(to right,
                  hsl(var(--card)) 0%,
                  hsl(var(--card)) 45%,
                  hsl(var(--card)) 50%,
                  hsl(var(--card)) 55%,
                  hsl(var(--card)) 100%)`,
                borderLeftColor: 'hsl(var(--border))',
                borderRightColor: 'hsl(var(--border))',
              }}
            >
              {/* Cylindrical highlight effect */}
              <div className="absolute inset-0 rounded-l-3xl rounded-r-3xl pointer-events-none opacity-20"
                style={{
                  background: 'linear-gradient(90deg, rgba(255,255,255,0.3) 0%, transparent 20%, transparent 80%, rgba(0,0,0,0.1) 100%)'
                }}
              />
              <CardHeader className="pb-3 relative z-10">
              <div className="flex items-start justify-between">
                <div className="space-y-2">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Cpu className="w-4 h-4" />
                    {kit.kit_type || 'Unknown Kit'}
                  </CardTitle>
                  <CardDescription>Kit #{idx + 1}</CardDescription>
                </div>
                <Badge className={getStatusColor(kit.status)}>
                  {kit.alive ? '🟢 Online' : '🔴 Offline'}
                </Badge>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 relative z-10">
              {/* Kit Status Section */}
              <div className="border-l-4 border-blue-500 pl-3 py-2 space-y-1">
                <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100">Status</h4>
                <div className="text-xs space-y-1 text-slate-600 dark:text-slate-400">
                  <div>
                    <span className="font-medium">State:</span> <span className={`font-mono ${kit.alive ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>{kit.status}</span>
                  </div>
                  <div>
                    <span className="font-medium">Last Heartbeat:</span> <span className="font-mono">{formatElapsedTime(kit.last_heartbeat)}</span>
                  </div>
                </div>
              </div>

              {/* Configuration Section */}
              <div className="border-l-4 border-teal-500 pl-3 py-2 space-y-1">
                <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Settings className="w-3 h-3" />
                  Configuration
                </h4>
                <div className="text-xs space-y-1 text-slate-600 dark:text-slate-400">
                  <div>
                    <span className="font-medium">MAC:</span> <span className="font-mono text-xs">{kit.info?.pico_mac || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="font-medium">IP:</span> <span className="font-mono">{kit.info?.pico_ip || 'N/A'}</span>
                  </div>
                  <div>
                    <span className="font-medium">Firmware:</span> <span className="font-mono">{kit.info?.firmware_version || 'N/A'}</span>
                  </div>
                </div>
              </div>

              {/* Hardware Section */}
              <div className="border-l-4 border-purple-500 pl-3 py-2 space-y-2">
                <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Zap className="w-3 h-3" />
                  Hardware
                </h4>
                <div className="text-xs space-y-2 text-slate-600 dark:text-slate-400">
                  <div>
                    <span className="font-medium">Type:</span> <span className="font-mono">{kit.info?.kit_type || 'N/A'}</span>
                  </div>

                  {kit.components && kit.components.length > 0 ? (
                    <div className="mt-2 pt-2 border-t border-slate-300 dark:border-slate-600 space-y-2">
                      {kit.components.map((component) => (
                        <div key={component.component_id} className="bg-slate-50 dark:bg-slate-800/50 p-2 rounded">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                                {component.name}
                              </p>
                            </div>
                            <span className={`flex-shrink-0 px-2 py-0.5 rounded text-xs font-semibold whitespace-nowrap ${
                              component.health.status === 'healthy'
                                ? 'bg-green-100 dark:bg-green-900/30 text-green-800 dark:text-green-300'
                                : component.health.status === 'degraded'
                                  ? 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-800 dark:text-yellow-300'
                                  : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                            }`}>
                              {component.health.status}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            Uptime: {formatUptime(component.health.uptime_seconds)}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500 dark:text-slate-400 italic">No components available</p>
                  )}
                </div>
              </div>

              {/* Capabilities Section */}
              {kit.info?.capabilities && kit.info.capabilities.length > 0 && (
                <div className="border-l-4 border-amber-500 pl-3 py-2 space-y-2">
                  <h4 className="font-semibold text-sm text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Wifi className="w-3 h-3" />
                    Capabilities
                  </h4>
                  <div className="flex flex-wrap gap-1">
                    {kit.info.capabilities.map((capability, capIdx) => (
                      <Badge key={capIdx} variant="outline" className="text-xs">
                        {capability}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
            </Card>
          </div>
        ))}
      </div>
    </div>
  );
}
