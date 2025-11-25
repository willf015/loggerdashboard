import { useEffect, useState, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { AlertCircle, Database, RefreshCw, TrendingUp, MapPin, Clock, Satellite, Battery, Navigation, Settings, Activity, ChevronDown, ChevronRight, Cpu, Radio, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { IntelligentSearch } from "@/components/ui/intelligent-search";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceArea } from 'recharts';
import { MapContainer, TileLayer, Marker, Popup, Polyline, Circle, Tooltip as LeafletTooltip } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useDarkModeContext } from '@/contexts/DarkModeContext';
import { UnitSystemSettings, UnitIPConfig, getUnitGeofence } from '@/components/unit/UnitSystemSettings';
import { DashboardConfig, DEFAULT_DASHBOARD_CONFIG, calculateBatteryPercentage } from '@/types/dashboard-config';
import { LogEntry as ImportedLogEntry, SearchQuery } from '@/lib/log-search';
import { authenticatedGet, handleApiResponse } from '@/lib/api';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { SystemViewContent } from '@/components/views/SystemViewContent';
import { PicoConfigTab } from '@/components/views/PicoConfigTab';
import { BufferConfigTab } from '@/components/views/BufferConfigTab';
import { CommsTab } from '@/components/views/CommsTab';
import { PairingConfigTab } from '@/components/views/PairingConfigTab';
import { AggregatorTab } from '@/components/views/AggregatorTab';
import { AppHeader } from '@/components/AppHeader';
import { AppLayout } from '@/components/AppLayout';

// GPS Override interface (local to this file for timezone purposes)
interface UnitGPSOverride {
  unitId: string;
  enabled: boolean;
  latitude: number;
  longitude: number;
  timezone?: string; // Optional timezone override
  description?: string;
  lastUpdated: string;
}

// Timezone utility functions
const getTimezoneFromGPS = (latitude: number, longitude: number): string => {
  // Simple timezone detection based on longitude for US regions
  // This is a simplified approach - for production, consider using a proper timezone API

  // US East Coast (roughly -75 to -67 longitude) -> EST
  if (longitude >= -84 && longitude <= -67 && latitude >= 24 && latitude <= 47) {
    return 'America/New_York'; // EST/EDT
  }

  // US Central (roughly -106 to -84 longitude) -> CST
  if (longitude >= -106 && longitude <= -84 && latitude >= 25 && latitude <= 49) {
    return 'America/Chicago'; // CST/CDT
  }

  // US Mountain (roughly -119 to -106 longitude) -> MST
  if (longitude >= -119 && longitude <= -106 && latitude >= 31 && latitude <= 49) {
    return 'America/Denver'; // MST/MDT
  }

  // US West Coast (roughly -125 to -119 longitude) -> PST
  if (longitude >= -125 && longitude <= -119 && latitude >= 32 && latitude <= 49) {
    return 'America/Los_Angeles'; // PST/PDT
  }

  // Default to EST for most units as mentioned
  return 'America/New_York';
};

const getUnitTimezone = (unitId: string, logs?: any[]): string => {
  try {
    // Check for GPS override with timezone
    const savedOverrides = localStorage.getItem('unitGPSOverrides');
    if (savedOverrides) {
      const overrides: UnitGPSOverride[] = JSON.parse(savedOverrides);
      const unitOverride = overrides.find(override => override.unitId === unitId && override.enabled);

      if (unitOverride) {
        // Use explicitly set timezone or derive from override GPS coordinates
        if (unitOverride.timezone) {
          return unitOverride.timezone;
        }
        return getTimezoneFromGPS(unitOverride.latitude, unitOverride.longitude);
      }
    }

    // If no override, try to get timezone from latest GPS data
    if (logs) {
      const gpsMessages = logs.filter(log =>
        log.origin?.id === unitId &&
        log.msg?.type_ === 'GpsMessage' &&
        log.msg?.latitude !== undefined &&
        log.msg?.longitude !== undefined
      );

      if (gpsMessages.length > 0) {
        // Get the latest GPS message
        const latestGPS = gpsMessages
          .sort((a, b) => new Date(b.server_received_at || b.time).getTime() - new Date(a.server_received_at || a.time).getTime())[0];

        const lat = parseFloat(latestGPS.msg.latitude);
        const lng = parseFloat(latestGPS.msg.longitude);

        // Only use GPS timezone if coordinates are valid (not 0,0)
        if (lat !== 0 && lng !== 0) {
          return getTimezoneFromGPS(lat, lng);
        }
      }
    }

    return 'America/New_York'; // EST as default
  } catch (error) {
    console.error('Error determining unit timezone:', error);
    return 'America/New_York'; // EST fallback
  }
};

const formatTimeInTimezone = (date: Date | string | number, unitId: string, options?: Intl.DateTimeFormatOptions, logs?: any[]): string => {
  const timezone = getUnitTimezone(unitId, logs);
  const dateObj = new Date(date);

  const defaultOptions: Intl.DateTimeFormatOptions = {
    timeZone: timezone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    ...options
  };

  return dateObj.toLocaleString('en-US', defaultOptions);
};

const formatTimeShortInTimezone = (date: Date | string | number, unitId: string, logs?: any[]): string => {
  const timezone = getUnitTimezone(unitId, logs);
  const dateObj = new Date(date);

  return dateObj.toLocaleTimeString('en-US', {
    timeZone: timezone,
    hour: '2-digit',
    minute: '2-digit'
  });
};

// Fix for default markers in react-leaflet
if (typeof window !== 'undefined') {
  delete (L.Icon.Default.prototype as any)._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  });
}

// Using LogEntry from log-search utilities
type LogEntry = ImportedLogEntry;

// Helper function to get color classes for message types
const getMessageTypeColors = (messageType: string): string => {
  switch (messageType) {
    case 'GpsMessage':
      return 'bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200';
    case 'VoltageMessage':
      return 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200';
    case 'RxLiveStatusMessage':
      return 'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-200';
    case 'SystemMessage':
      return 'bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200';
    case 'EnvironmentalMessage':
      return 'bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-200';
    case 'AlertMessage':
      return 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200';
    case 'ConfigMessage':
      return 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200';
    case 'StatusMessage':
      return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-900 dark:text-indigo-200';
    case 'MaximetMessage':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200';
    default:
      return 'bg-slate-100 text-slate-800 dark:bg-slate-900 dark:text-slate-200';
  }
};

// Helper function to get summary info for message types
const getMessageSummary = (msg: any): string => {
  if (!msg || !msg.type_) return 'No message data';

  switch (msg.type_) {
    case 'GpsMessage':
      if (msg.latitude && msg.longitude) {
        return `GPS: ${parseFloat(msg.latitude).toFixed(4)}, ${parseFloat(msg.longitude).toFixed(4)}`;
      }
      return 'GPS coordinates';
    case 'VoltageMessage':
      if (msg.battery) {
        return `Battery: ${msg.battery}V`;
      }
      return 'Battery voltage';
    case 'RxLiveStatusMessage':
      const parts = [];
      if (msg.detection_count) parts.push(`${msg.detection_count} detections`);
      if (msg.ping_count) parts.push(`${msg.ping_count} pings`);
      if (msg.line_voltage) parts.push(`${msg.line_voltage}V`);
      return parts.length > 0 ? parts.join(', ') : 'Live status';
    case 'SystemMessage':
      return msg.message || 'System message';
    case 'EnvironmentalMessage':
      const envParts = [];
      if (msg.temperature) envParts.push(`${msg.temperature}°C`);
      if (msg.humidity) envParts.push(`${msg.humidity}% humidity`);
      if (msg.pressure) envParts.push(`${msg.pressure} Pa`);
      return envParts.length > 0 ? envParts.join(', ') : 'Environmental data';
    case 'AlertMessage':
      return msg.alert || msg.message || 'Alert';
    case 'ConfigMessage':
      return msg.config || msg.setting || 'Configuration';
    case 'StatusMessage':
      return msg.status || msg.state || 'Status update';
    case 'MaximetMessage':
      const weatherParts = [];
      if (msg.temperature !== undefined) weatherParts.push(`${msg.temperature}°C`);
      if (msg.humidity !== undefined) weatherParts.push(`${msg.humidity}% humidity`);
      if (msg.wind_speed !== undefined) weatherParts.push(`${msg.wind_speed} m/s wind`);
      if (msg.pressure !== undefined) weatherParts.push(`${msg.pressure} hPa`);
      return weatherParts.length > 0 ? weatherParts.join(', ') : 'Weather data';
    default:
      return `${msg.type_} message`;
  }
};

// Map message types to small icons for compact display
const getMessageTypeIcon = (messageType: string) => {
  switch (messageType) {
    case 'GpsMessage':
      return <MapPin className="w-4 h-4 text-slate-700 dark:text-slate-200" />;
    case 'VoltageMessage':
      return <Battery className="w-4 h-4 text-slate-700 dark:text-slate-200" />;
    case 'RxLiveStatusMessage':
      return <Activity className="w-4 h-4 text-purple-700 dark:text-purple-300" />;
    case 'MaximetMessage':
      return <Navigation className="w-4 h-4 text-emerald-700 dark:text-emerald-300" />;
    case 'AlertMessage':
      return <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-300" />;
    case 'SystemMessage':
      return <Database className="w-4 h-4 text-indigo-700 dark:text-indigo-300" />;
    case 'ConfigMessage':
      return <Settings className="w-4 h-4 text-yellow-700 dark:text-yellow-300" />;
    case 'StatusMessage':
      return <TrendingUp className="w-4 h-4 text-slate-700 dark:text-slate-200" />;
    default:
      return <Database className="w-4 h-4 text-slate-700 dark:text-slate-200" />;
  }
};

interface UnitStatus {
  id: string;
  lastMessageTime: string;
  lastServerTime: string;
  messageCount: number;
  lastMessageType: string;
  type: 'drifter' | 'buoy' | 'shore-station';
}

interface UnitGPSOverride {
  unitId: string;
  enabled: boolean;
  latitude: number;
  longitude: number;
  description?: string;
  lastUpdated: string;
}

// Helper functions
const getUnitType = (unitId: string): 'drifter' | 'buoy' | 'shore-station' | null => {
  if (unitId.startsWith('1-')) return 'drifter';
  if (unitId.startsWith('2-')) return 'buoy';
  if (unitId.startsWith('3-')) return 'shore-station';
  return null;
};

const formatTimeSince = (timestamp: string): string => {
  const now = new Date();
  const lastTime = new Date(timestamp);
  const diffMs = now.getTime() - lastTime.getTime();

  if (diffMs < 0) return 'just now';

  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffDays > 0) return `${diffDays}d ago`;
  if (diffHours > 0) return `${diffHours}h ago`;
  if (diffMinutes > 0) return `${diffMinutes}m ago`;
  if (diffSeconds > 30) return `${diffSeconds}s ago`;
  return 'just now';
};

// Helper function to calculate day/night cycles in EST
const getDayNightCycles = (startTimestamp: number, endTimestamp: number, unitId: string) => {
  const cycles = [];
  const EST_OFFSET = -5; // EST is UTC-5 (ignoring DST for simplicity)

  // Approximate sunrise and sunset times (EST)
  const SUNRISE_HOUR = 6.5; // 6:30 AM EST
  const SUNSET_HOUR = 18.5;  // 6:30 PM EST

  // Start from the beginning of the day for the start timestamp
  const startDate = new Date(startTimestamp);
  const startDayEST = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate());
  startDayEST.setHours(startDayEST.getHours() - EST_OFFSET); // Convert to UTC

  let currentDay = startDayEST.getTime();

  while (currentDay <= endTimestamp + 24 * 60 * 60 * 1000) { // Add one extra day buffer
    const dayStart = currentDay;
    const sunrise = dayStart + (SUNRISE_HOUR * 60 * 60 * 1000);
    const sunset = dayStart + (SUNSET_HOUR * 60 * 60 * 1000);
    const nextDayStart = dayStart + (24 * 60 * 60 * 1000);

    // Night period: from start of day until sunrise
    if (sunrise > startTimestamp && dayStart < endTimestamp) {
      cycles.push({
        type: 'night',
        start: Math.max(dayStart, startTimestamp),
        end: Math.min(sunrise, endTimestamp),
        startLabel: formatTimeInTimezone(Math.max(dayStart, startTimestamp), unitId, {}, []),
        endLabel: formatTimeInTimezone(Math.min(sunrise, endTimestamp), unitId, {}, [])
      });
    }

    // Day period: from sunrise to sunset
    if (sunset > startTimestamp && sunrise < endTimestamp) {
      cycles.push({
        type: 'day',
        start: Math.max(sunrise, startTimestamp),
        end: Math.min(sunset, endTimestamp),
        startLabel: formatTimeInTimezone(Math.max(sunrise, startTimestamp), unitId, {}, []),
        endLabel: formatTimeInTimezone(Math.min(sunset, endTimestamp), unitId, {}, [])
      });
    }

    // Night period: from sunset until end of day
    if (nextDayStart > startTimestamp && sunset < endTimestamp) {
      cycles.push({
        type: 'night',
        start: Math.max(sunset, startTimestamp),
        end: Math.min(nextDayStart, endTimestamp),
        startLabel: formatTimeInTimezone(Math.max(sunset, startTimestamp), unitId, {}, []),
        endLabel: formatTimeInTimezone(Math.min(nextDayStart, endTimestamp), unitId, {}, [])
      });
    }

    currentDay = nextDayStart;
  }

  return cycles;
};

export default function UnitDetail() {
  const { unitId } = useParams<{ unitId: string }>();
  const navigate = useNavigate();
  const { isDarkMode } = useDarkModeContext();
  
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [unitStatus, setUnitStatus] = useState<UnitStatus | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [gpsOverride, setGpsOverride] = useState<UnitGPSOverride | null>(null);
  const [unitIPConfig, setUnitIPConfig] = useState<UnitIPConfig | null>(null);
  const [kits, setKits] = useState<any[]>([]);
  const [kitsLoading, setKitsLoading] = useState(false);
  const [hasFetchedKits, setHasFetchedKits] = useState(false);

  // Voltage chart filters
  const [voltageYMin, setVoltageYMin] = useState(10);
  const [voltageYMax, setVoltageYMax] = useState(15);
  const [voltageDaysBack, setVoltageDaysBack] = useState(7);

  // Dashboard configuration for battery calculations
  const [dashboardConfig, setDashboardConfig] = useState<DashboardConfig>(DEFAULT_DASHBOARD_CONFIG);

  // Search functionality for logs
  const [filteredLogs, setFilteredLogs] = useState<LogEntry[]>([]);
  const [activeSearchQuery, setActiveSearchQuery] = useState<SearchQuery>({});

  // Expandable rows for detailed view
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());

  // Dialog state for viewing full sensor (RxLive) messages
  const [sensorDialogOpen, setSensorDialogOpen] = useState(false);
  const [sensorDialogData, setSensorDialogData] = useState<any | null>(null);

  if (!unitId) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800 flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">Unit Not Found</h1>
          <Button onClick={() => navigate('/')}>Return to Dashboard</Button>
        </div>
      </div>
    );
  }

  const unitType = getUnitType(unitId);
  const unitTypeName = unitType === 'drifter' ? 'Drifter' : 
                       unitType === 'buoy' ? 'Buoy' : 
                       unitType === 'shore-station' ? 'Shore Station' : 'Unknown';

  // Fetch logs and process unit data
  const fetchData = useCallback(async () => {
    setRefreshing(true);
    setError(null);

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort('Request timeout'), 10000);

      try {
        // Fetch all messages from InfluxDB
        const response = await fetch(`/api/influxdb/units/${unitId}/messages?timeRange=-24h`, {
          signal: controller.signal,
          cache: 'no-cache',
          headers: { 'Accept': 'application/json' },
          credentials: 'same-origin'
        });
        clearTimeout(timeout);

        let allLogs: any[] = [];
        if (response.ok) {
          try {
            const data = await response.json();
            // Convert InfluxDB format to LogEntry format
            allLogs = (data.messages || []).map((msg: any) => ({
              time: msg.time || msg._time || new Date().toISOString(),
              server_received_at: msg.time || msg._time || new Date().toISOString(),
              origin: {
                id: msg.buoy_id || msg.unit_id || 'unknown'
              },
              msg: {
                type_: msg.type_ || msg._measurement || 'Unknown',
                ...msg
              }
            }));
          } catch {
            allLogs = [];
          }
        }

        allLogs = Array.isArray(allLogs) ? allLogs : [];
        setLogs(allLogs);

        // Find unit-specific logs and status
        const unitLogs = allLogs.filter((log: LogEntry) => log.origin?.id === unitId);

        if (unitLogs.length > 0) {
          // Sort by server time and get latest
          const sortedLogs = unitLogs.sort((a: LogEntry, b: LogEntry) => {
            const timeA = new Date(a.server_received_at || a.time).getTime();
            const timeB = new Date(b.server_received_at || b.time).getTime();
            return timeB - timeA;
          });

          const latestLog = sortedLogs[0];
          setUnitStatus({
            id: unitId,
            lastMessageTime: latestLog.time,
            lastServerTime: latestLog.server_received_at || latestLog.time,
            messageCount: unitLogs.length,
            lastMessageType: latestLog.msg?.type_ || 'Unknown',
            type: unitType!
          });
        }

        setLastUpdate(new Date());
      } catch (e) {
        console.warn('UnitDetail: fetch failed', e);
        setError('Failed to load logs');
      }
    } catch (err) {
      console.warn("UnitDetail: Error fetching data:", err instanceof Error ? err.message : String(err));
      setError(err instanceof Error ? err.message : "Unknown error occurred");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [unitId, unitType]);

  // Get logs for this unit
  const getUnitLogs = () => {
    return logs
      .filter(log => log.origin?.id === unitId)
      .sort((a, b) => {
        const timeA = new Date(a.server_received_at || a.time).getTime();
        const timeB = new Date(b.server_received_at || b.time).getTime();
        return timeB - timeA;
      })
      .slice(0, 500); // Show up to 500 messages
  };

  // Get message types for this unit
  const getMessageTypes = () => {
    const unitLogs = getUnitLogs();
    const types = [...new Set(unitLogs.map(log => log.msg?.type_).filter(Boolean))];
    return types.sort();
  };

  // Get messages by type
  const getMessagesByType = (messageType: string) => {
    return getUnitLogs().filter(log => log.msg?.type_ === messageType);
  };

  // Handle search results from intelligent search component
  const handleSearchResults = (searchResults: LogEntry[], query: SearchQuery) => {
    setFilteredLogs(searchResults);
    setActiveSearchQuery(query);
  };

  // Toggle expanded row
  const toggleRowExpanded = (index: number) => {
    const newExpanded = new Set(expandedRows);
    if (newExpanded.has(index)) {
      newExpanded.delete(index);
    } else {
      newExpanded.add(index);
    }
    setExpandedRows(newExpanded);
  };

  // Process voltage data for charting with time filtering
  const getVoltageData = () => {
    const voltageMessages = getMessagesByType('VoltageMessage');
    const cutoffTime = new Date().getTime() - (voltageDaysBack * 24 * 60 * 60 * 1000);

    return voltageMessages
      .map(log => ({
        time: formatTimeInTimezone(log.server_received_at || log.time, unitId || '', {}, voltageMessages),
        timestamp: new Date(log.server_received_at || log.time).getTime(),
        battery: parseFloat(log.msg?.battery || '0'),
        solar: parseFloat(log.msg?.solar || '0'),
        system: parseFloat(log.msg?.system || '0'),
        // Legacy field support (in case some messages use different field names)
        voltage: parseFloat(log.msg?.voltage || log.msg?.system || '0'),
        battery_voltage: parseFloat(log.msg?.battery_voltage || log.msg?.battery || '0'),
        raw: log.msg
      }))
      .filter(data => data.timestamp >= cutoffTime) // Filter by time range
      .sort((a, b) => a.timestamp - b.timestamp);
  };

  // Process GPS data for mapping
  const getGPSData = () => {
    const gpsMessages = getMessagesByType('GpsMessage');
    const processedData = gpsMessages.map(log => ({
      time: formatTimeInTimezone(log.server_received_at || log.time, unitId || '', {}, gpsMessages),
      timestamp: new Date(log.server_received_at || log.time).getTime(),
      latitude: parseFloat(log.msg?.latitude || '0'),
      longitude: parseFloat(log.msg?.longitude || '0'),
      altitude: parseFloat(log.msg?.altitude || '0'),
      satellites: parseInt(log.msg?.satellites || '0'),
      accuracy: parseFloat(log.msg?.accuracy || '0'),
      raw: log.msg
    }));

    return processedData
      .filter(point => point.latitude !== 0 && point.longitude !== 0)
      .sort((a, b) => a.timestamp - b.timestamp);
  };

  // Process sensor data for RxLiveStatusMessage
  const getSensorData = () => {
    const sensorMessages = getMessagesByType('RxLiveStatusMessage');

    return sensorMessages.map(log => ({
      time: formatTimeInTimezone(log.server_received_at || log.time, unitId || '', {}, sensorMessages),
      timestamp: new Date(log.server_received_at || log.time).getTime(),
      detectionCount: parseInt(log.msg?.detection_count || '0'),
      pingCount: parseInt(log.msg?.ping_count || '0'),
      lineVoltage: parseFloat(log.msg?.line_voltage || '0'),
      raw: log.msg
    }))
    .sort((a, b) => b.timestamp - a.timestamp); // Most recent first
  };

  // Process weather data for MaximetMessage
  const getWeatherData = () => {
    const weatherMessages = getMessagesByType('MaximetMessage');

    return weatherMessages.map(log => ({
      time: formatTimeInTimezone(log.server_received_at || log.time, unitId || '', {}, weatherMessages),
      timestamp: new Date(log.server_received_at || log.time).getTime(),
      temperature: parseFloat(log.msg?.temperature || '0'),
      humidity: parseFloat(log.msg?.humidity || '0'),
      pressure: parseFloat(log.msg?.pressure || '0'),
      windSpeed: parseFloat(log.msg?.wind_speed || '0'),
      windDirection: parseFloat(log.msg?.wind_direction || '0'),
      windGust: parseFloat(log.msg?.wind_gust || '0'),
      rainfall: parseFloat(log.msg?.rainfall || '0'),
      solarRadiation: parseFloat(log.msg?.solar_radiation || '0'),
      uvIndex: parseFloat(log.msg?.uv_index || '0'),
      dewpoint: parseFloat(log.msg?.dewpoint || '0'),
      heatIndex: parseFloat(log.msg?.heat_index || '0'),
      windChill: parseFloat(log.msg?.wind_chill || '0'),
      raw: log.msg
    }))
    .sort((a, b) => b.timestamp - a.timestamp); // Most recent first
  };

  // Get effective GPS position (override or latest real GPS)
  const getEffectiveGPS = () => {
    if (gpsOverride?.enabled) {
      return {
        latitude: gpsOverride.latitude,
        longitude: gpsOverride.longitude,
        isOverride: true,
        source: 'override',
        lastUpdate: gpsOverride.lastUpdated
      };
    }

    const gpsData = getGPSData();
    if (gpsData.length > 0) {
      const latest = gpsData[gpsData.length - 1];
      return {
        latitude: latest.latitude,
        longitude: latest.longitude,
        isOverride: false,
        source: 'gps',
        lastUpdate: latest.time
      };
    }

    return null;
  };

  // Handle GPS override changes
  const handleGPSOverrideChange = (override: UnitGPSOverride | null) => {
    setGpsOverride(override);
  };

  // Handle IP configuration changes
  const handleIPConfigChange = (ipConfig: UnitIPConfig | null) => {
    setUnitIPConfig(ipConfig);
  };

  // Fetch kits from REST API through server proxy
  const fetchKits = useCallback(async () => {
    if (!unitIPConfig) {
      setKits([]);
      setHasFetchedKits(false);
      return;
    }

    setKitsLoading(true);
    setHasFetchedKits(true);
    try {
      const port = unitIPConfig.port || 8000;
      const response = await fetch(
        `/api/unit-kits?ip=${encodeURIComponent(unitIPConfig.ipAddress)}&port=${encodeURIComponent(port)}`
      );

      if (response.ok) {
        const data = await handleApiResponse<any>(response);
        const kitsList = Array.isArray(data) ? data : data.kits || [];

        // Transform kit strings into Kit objects
        const kitObjects = kitsList.map((kit: string | any, index: number) => {
          if (typeof kit === 'string') {
            return {
              id: kit,
              name: kit,
              status: 'healthy' as const,
              lastUpdate: new Date().toLocaleTimeString(),
            };
          }
          // If already an object, ensure it has required properties
          return {
            id: kit.id || kit.name || `kit-${index}`,
            name: kit.name || kit.id || `Kit ${index + 1}`,
            status: kit.status || 'healthy',
            lastUpdate: kit.lastUpdate || new Date().toLocaleTimeString(),
            ...kit,
          };
        });

        setKits(kitObjects);
      } else {
        console.warn(`Failed to fetch kits: ${response.status}`);
        setKits([]);
      }
    } catch (error) {
      console.warn('Failed to fetch kits from unit:', error);
      setKits([]);
    } finally {
      setKitsLoading(false);
    }
  }, [unitIPConfig]);

  // Direct navigation to system config with saved IP
  const handleChangeSettings = () => {
    if (unitIPConfig) {
      // Save the IP config to the global unit connection settings
      localStorage.setItem('tempUnitConnection', JSON.stringify({
        ip: unitIPConfig.ipAddress,
        port: unitIPConfig.port,
        unitId: unitId,
        directConnect: true
      }));

      // Navigate to system config
      navigate('/system-config');
    }
  };

  // Navigation function for system settings component
  const handleNavigateToSystemConfig = () => {
    navigate('/system-config');
  };

  // Load GPS override and IP configuration settings
  useEffect(() => {
    const loadSettings = () => {
      try {
        // Load GPS overrides
        const savedOverrides = localStorage.getItem('unitGPSOverrides');
        if (savedOverrides && unitId) {
          const overrides: UnitGPSOverride[] = JSON.parse(savedOverrides);
          const unitOverride = overrides.find(override => override.unitId === unitId);
          setGpsOverride(unitOverride?.enabled ? unitOverride : null);
        }

        // Load IP configurations
        const savedIPConfigs = localStorage.getItem('unitIPConfigs');
        if (savedIPConfigs && unitId) {
          const ipConfigs: UnitIPConfig[] = JSON.parse(savedIPConfigs);
          const unitIPConfig = ipConfigs.find(config => config.unitId === unitId);
          setUnitIPConfig(unitIPConfig || null);
        }

        // Load dashboard configuration for battery calculations
        const savedDashboardConfig = localStorage.getItem('dashboardConfig');
        if (savedDashboardConfig) {
          const config: DashboardConfig = JSON.parse(savedDashboardConfig);
          setDashboardConfig(config);
        }
      } catch (error) {
        console.error('Failed to load unit settings:', error);
      }
    };

    loadSettings();
  }, [unitId]);

  // Fetch kits when IP config is available
  useEffect(() => {
    fetchKits();
  }, [fetchKits]);

  // Auto-refresh setup
  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 10000); // Refresh every 10 seconds
    return () => clearInterval(interval);
  }, [fetchData]);

  if (loading && !logs.length) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800 flex items-center justify-center">
        <div className="text-center">
          <RefreshCw className="w-8 h-8 animate-spin text-blue-500 mx-auto mb-4" />
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Loading {unitTypeName} {unitId}</h2>
        </div>
      </div>
    );
  }

  const unitLogs = getUnitLogs();
  const messageTypes = getMessageTypes();
  const voltageData = getVoltageData();
  const gpsData = getGPSData();
  const sensorData = getSensorData();

  const unitColor = unitType === 'drifter' ? 'green' :
                    unitType === 'buoy' ? 'blue' : 'purple';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800">
      <AppHeader
        title={`${unitTypeName} ${unitId}`}
        subtitle={unitStatus ? `Last: ${formatTimeSince(unitStatus.lastServerTime)} • ${unitStatus.messageCount} messages` : 'Loading...'}
        backTo="/"
        showBack={true}
        rightContent={
          <div className="flex items-center space-x-2">
            {lastUpdate && (
              <div className="text-xs text-slate-600 dark:text-slate-400 hidden md:block">
                Updated: {formatTimeShortInTimezone(lastUpdate, unitId || '', logs)}
              </div>
            )}

            {unitIPConfig && (
              <Button onClick={handleChangeSettings} variant="default" size="sm" className="hidden md:inline-flex items-center space-x-2 bg-blue-600 hover:bg-blue-700">
                <Settings className="w-4 h-4" />
                <span>Change</span>
              </Button>
            )}

            <Button onClick={fetchData} variant="outline" size="sm" disabled={refreshing} className="p-2">
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </Button>
          </div>
        }
      />

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-6 py-6 pt-32 md:pt-20">
        {error && (
          <div className="mb-6 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 text-red-500 mr-3" />
              <div>
                <h3 className="text-sm font-medium text-red-800 dark:text-red-300">Error Loading Data</h3>
                <p className="text-sm text-red-700 dark:text-red-400 mt-1">{error}</p>
              </div>
            </div>
          </div>
        )}

        {/* Status Cards - only show if we have data */}
        {unitLogs.length > 0 && (
          <>
            {/* Status Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Status</CardTitle>
                  <Database className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent className="p-3">
                  <div className="text-lg md:text-2xl font-bold text-green-600">Active</div>
                  <p className="text-xs text-muted-foreground">
                    {formatTimeSince(unitStatus?.lastServerTime || '')}
                  </p>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm font-medium">Messages</CardTitle>
                  <Clock className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent className="p-3">
                  <div className="text-lg md:text-2xl font-bold">{unitLogs.length}</div>
                  <p className="text-xs text-muted-foreground">
                    {messageTypes.length} message types
                  </p>
                </CardContent>
              </Card>

              {voltageData.length > 0 && (
                <Card>
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-sm font-medium">Latest Voltage</CardTitle>
                    <Battery className="h-4 w-4 text-muted-foreground" />
                  </CardHeader>
                  <CardContent className="p-3">
                    <div className="text-lg md:text-2xl font-bold">{voltageData[voltageData.length - 1]?.battery.toFixed(2)}V</div>
                    <p className="text-xs text-muted-foreground">
                      Solar: {voltageData[voltageData.length - 1]?.solar.toFixed(2)}V • System: {voltageData[voltageData.length - 1]?.system.toFixed(2)}V
                    </p>
                  </CardContent>
                </Card>
              )}

              {(gpsData.length > 0 || gpsOverride?.enabled) && (() => {
                const effectiveGPS = getEffectiveGPS();
                return effectiveGPS ? (
                  <Card>
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium flex items-center space-x-2">
                        <span>GPS Position</span>
                        {effectiveGPS.isOverride && (
                          <span className="text-xs bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 px-2 py-1 rounded-full">
                            Override
                          </span>
                        )}
                      </CardTitle>
                      <Satellite className="h-4 w-4 text-muted-foreground" />
                    </CardHeader>
                    <CardContent className="p-3">
                      <div className="text-sm md:text-lg font-bold">
                        {effectiveGPS.latitude.toFixed(4)}°N
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {effectiveGPS.longitude.toFixed(4)}°W ��� {effectiveGPS.isOverride ? 'Hardcoded' : 'Live GPS'}
                      </p>
                    </CardContent>
                  </Card>
                ) : null;
              })()}
            </div>
          </>
        )}

        {/* Tabbed Content - Always shown */}
        <Tabs defaultValue="system" className="space-y-6">
              <TabsList className="flex w-full space-x-2 overflow-x-auto">
                <TabsTrigger key="system" value="system" className="flex items-center space-x-2">
                  <span>Overview</span>
                </TabsTrigger>
                {messageTypes.includes('VoltageMessage') && (
                  <TabsTrigger key="voltage" value="voltage" className="flex items-center space-x-2">
                    <TrendingUp className="w-4 h-4" />
                    <span>Voltage</span>
                    <span className="text-xs bg-slate-200 dark:bg-slate-600 px-1.5 py-0.5 rounded-full">
                      {voltageData.length}
                    </span>
                  </TabsTrigger>
                )}
                {messageTypes.includes('GpsMessage') && (
                  <TabsTrigger key="gps" value="gps" className="flex items-center space-x-2">
                    <MapPin className="w-4 h-4" />
                    <span>GPS Track</span>
                    <span className="text-xs bg-slate-200 dark:bg-slate-600 px-1.5 py-0.5 rounded-full">
                      {gpsData.length}
                    </span>
                  </TabsTrigger>
                )}
                {messageTypes.includes('RxLiveStatusMessage') && (
                  <TabsTrigger key="sensors" value="sensors" className="flex items-center space-x-2">
                    <Activity className="w-4 h-4" />
                    <span>Sensors</span>
                    <span className="text-xs bg-slate-200 dark:bg-slate-600 px-1.5 py-0.5 rounded-full">
                      {sensorData.length}
                    </span>
                  </TabsTrigger>
                )}
                {messageTypes.includes('MaximetMessage') && (
                  <TabsTrigger key="weather" value="weather" className="flex items-center space-x-2">
                    <Navigation className="w-4 h-4" />
                    <span>Weather</span>
                    <span className="text-xs bg-slate-200 dark:bg-slate-600 px-1.5 py-0.5 rounded-full">
                      {getWeatherData().length}
                    </span>
                  </TabsTrigger>
                )}
                <TabsTrigger key="pico" value="pico" className="flex items-center space-x-2">
                  <Cpu className="w-4 h-4" />
                  <span>Pico</span>
                </TabsTrigger>
                <TabsTrigger key="aggregator" value="aggregator" className="flex items-center space-x-2">
                  <TrendingUp className="w-4 h-4" />
                  <span>Aggregator</span>
                </TabsTrigger>
                <TabsTrigger key="buffer" value="buffer" className="flex items-center space-x-2">
                  <Database className="w-4 h-4" />
                  <span>Buffer</span>
                </TabsTrigger>
                <TabsTrigger key="pairing" value="pairing" className="flex items-center space-x-2">
                  <Zap className="w-4 h-4" />
                  <span>Gateway Rules</span>
                </TabsTrigger>
                <TabsTrigger key="comms" value="comms" className="flex items-center space-x-2">
                  <Radio className="w-4 h-4" />
                  <span>Comms</span>
                </TabsTrigger>
                <TabsTrigger key="logs" value="logs" className="flex items-center space-x-2">
                  <Database className="w-4 h-4" />
                  <span>All Logs</span>
                  <span className="text-xs bg-slate-200 dark:bg-slate-600 px-1.5 py-0.5 rounded-full">
                    {unitLogs.length}
                  </span>
                </TabsTrigger>
                <TabsTrigger key="settings" value="settings" className="flex items-center space-x-2">
                  <Settings className="w-4 h-4" />
                  <span>Settings</span>
                  {gpsOverride?.enabled && (
                    <span className="text-xs bg-blue-200 dark:bg-blue-600 px-1.5 py-0.5 rounded-full">
                      GPS
                    </span>
                  )}
                </TabsTrigger>
              </TabsList>

              {/* System View Tab */}
              <TabsContent value="system" className="space-y-6">
                <SystemViewContent
                  unitType={unitType}
                  unitId={unitId || ''}
                  unitColor={unitColor}
                  kits={kits}
                  loading={kitsLoading}
                  hasFetchedKits={hasFetchedKits}
                  unitIPConfig={unitIPConfig}
                />
              </TabsContent>

              {/* Voltage Chart Tab */}
              {messageTypes.includes('VoltageMessage') && (
                <TabsContent value="voltage" className="space-y-6">
                  <Card>
                    <CardHeader>
                      <CardTitle>Battery Voltage History</CardTitle>
                      <CardDescription>
                        Battery voltage readings over time ({voltageData.length} readings)
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      {/* Battery Status */}
                      {voltageData.length > 0 && (() => {
                        const latestVoltage = voltageData[voltageData.length - 1];
                        const batteryPercentage = calculateBatteryPercentage(latestVoltage.battery, dashboardConfig.batteryConfig);

                        const getBatteryColor = (percentage: number | null) => {
                          if (percentage === null) return 'text-slate-500';
                          if (percentage >= 75) return 'text-green-600 dark:text-green-400';
                          if (percentage >= 50) return 'text-yellow-600 dark:text-yellow-400';
                          if (percentage >= 25) return 'text-orange-600 dark:text-orange-400';
                          return 'text-red-600 dark:text-red-400';
                        };

                        const getBatteryStatus = (percentage: number | null) => {
                          if (percentage === null) return 'Unknown';
                          const chargeThreshold = dashboardConfig.batteryConfig.chargeThreshold ?? dashboardConfig.batteryConfig.voltageRanges.full.max;
                          if (latestVoltage.battery > chargeThreshold) return 'Charging';
                          if (percentage >= 75) return 'Good';
                          if (percentage >= 50) return 'Fair';
                          if (percentage >= 25) return 'Low';
                          return 'Critical';
                        };

                        return (
                          <div className="mb-6 p-4 bg-gradient-to-r from-slate-50 to-blue-50 dark:from-slate-800 dark:to-slate-700 rounded-lg border border-slate-200 dark:border-slate-700">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center space-x-4">
                                <div className="flex items-center space-x-2">
                                  <Battery className="w-5 h-5 text-slate-600 dark:text-slate-400" />
                                  <span className="font-medium text-slate-900 dark:text-slate-100">Current Battery Status</span>
                                </div>
                                <div className="flex items-center space-x-6">
                                  <div>
                                    <span className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                                      {latestVoltage.battery.toFixed(2)}V
                                    </span>
                                  </div>
                                  {dashboardConfig.batteryConfig.enabled && batteryPercentage !== null && (
                                    <div className="text-center">
                                      <div className={`text-2xl font-bold ${getBatteryColor(batteryPercentage)}`}>
                                        {Math.round(batteryPercentage)}%
                                      </div>
                                      <div className={`text-sm font-medium ${getBatteryColor(batteryPercentage)}`}>
                                        {getBatteryStatus(batteryPercentage)}
                                      </div>
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                Last reading: {latestVoltage.time}
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Chart Filters */}
                      <div className="mb-6 p-4 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                          <div className="space-y-2">
                            <Label className="text-sm font-medium">Time Range</Label>
                            <select
                              value={voltageDaysBack}
                              onChange={(e) => setVoltageDaysBack(parseInt(e.target.value))}
                              className="w-full px-3 py-2 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-md text-sm"
                            >
                              <option value={1}>Last 24 hours</option>
                              <option value={3}>Last 3 days</option>
                              <option value={7}>Last week</option>
                              <option value={14}>Last 2 weeks</option>
                              <option value={30}>Last month</option>
                              <option value={90}>Last 3 months</option>
                            </select>
                          </div>

                          <div className="space-y-2">
                            <Label className="text-sm font-medium">Y-Axis Min (V)</Label>
                            <input
                              type="number"
                              min="0"
                              max="20"
                              step="0.5"
                              value={voltageYMin}
                              onChange={(e) => {
                                const value = parseFloat(e.target.value);
                                if (!isNaN(value) && value >= 0 && value <= 20) {
                                  setVoltageYMin(value);
                                }
                              }}
                              className="w-full px-3 py-2 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-md text-sm"
                            />
                          </div>

                          <div className="space-y-2">
                            <Label className="text-sm font-medium">Y-Axis Max (V)</Label>
                            <input
                              type="number"
                              min="0"
                              max="20"
                              step="0.5"
                              value={voltageYMax}
                              onChange={(e) => {
                                const value = parseFloat(e.target.value);
                                if (!isNaN(value) && value >= 0 && value <= 20) {
                                  setVoltageYMax(value);
                                }
                              }}
                              className="w-full px-3 py-2 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-md text-sm"
                            />
                          </div>
                        </div>

                        <div className="mt-3 text-xs text-slate-600 dark:text-slate-400">
                          Showing {voltageData.length} voltage readings from the last {voltageDaysBack} day{voltageDaysBack !== 1 ? 's' : ''}
                        </div>
                      </div>

                      <div className="w-full h-72 sm:h-96">
                        <ResponsiveContainer width="100%" height="100%">
                          <LineChart data={voltageData}>
                            {/* Day/Night Cycle Overlays */}
                            {voltageData.length > 0 && (() => {
                              const startTime = voltageData[0]?.timestamp;
                              const endTime = voltageData[voltageData.length - 1]?.timestamp;

                              if (!startTime || !endTime) return null;

                              const cycles = getDayNightCycles(startTime, endTime, unitId || '');

                              return cycles.map((cycle, index) => (
                                <ReferenceArea
                                  key={`${cycle.type}-${index}`}
                                  x1={cycle.start}
                                  x2={cycle.end}
                                  fill={cycle.type === 'day' ? '#fef3c7' : '#e0e7ff'}
                                  fillOpacity={0.2}
                                  stroke="none"
                                />
                              ));
                            })()}

                            <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                            <XAxis
                              dataKey="timestamp"
                              type="number"
                              scale="time"
                              domain={['dataMin', 'dataMax']}
                              stroke="#64748b"
                              fontSize={12}
                              angle={-45}
                              textAnchor="end"
                              height={80}
                              tickFormatter={(timestamp) => formatTimeInTimezone(timestamp, unitId || '', {
                                hour: '2-digit',
                                minute: '2-digit',
                                month: 'short',
                                day: 'numeric'
                              }, logs)}
                            />
                            <YAxis
                              stroke="#64748b"
                              fontSize={12}
                              domain={[voltageYMin, voltageYMax]}
                              label={{ value: 'Voltage (V)', angle: -90, position: 'insideLeft' }}
                            />
                            <Tooltip
                              contentStyle={{
                                backgroundColor: 'rgba(255, 255, 255, 0.95)',
                                border: '1px solid #e2e8f0',
                                borderRadius: '8px'
                              }}
                              labelFormatter={(timestamp) => `Time: ${formatTimeInTimezone(timestamp, unitId || '', {}, logs)}`}
                              formatter={(value, name) => [`${parseFloat(value).toFixed(2)}V`, name]}
                            />
                            <Line
                              type="monotone"
                              dataKey="battery"
                              stroke="#22c55e"
                              strokeWidth={2}
                              dot={{ fill: '#22c55e', strokeWidth: 2, r: 4 }}
                              name="Battery Voltage (V)"
                            />
                          </LineChart>
                        </ResponsiveContainer>
                      </div>

                      {/* Day/Night Legend */}
                      <div className="mt-4 flex items-center justify-center space-x-6 text-sm text-slate-600 dark:text-slate-400">
                        <div className="flex items-center space-x-2">
                          <div className="w-4 h-4 bg-yellow-200 dark:bg-yellow-200 rounded"></div>
                          <span>Daylight Hours (Solar Charging)</span>
                        </div>
                        <div className="flex items-center space-x-2">
                          <div className="w-4 h-4 bg-blue-200 dark:bg-blue-200 rounded"></div>
                          <span>Night Hours (Battery Only)</span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Times shown in {getUnitTimezone(unitId || '', logs).replace('America/', '').replace('_', ' ')} timezone • Sunrise: ~6:30 AM • Sunset: ~6:30 PM
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                </TabsContent>
              )}

              {/* Weather Data Tab */}
              {messageTypes.includes('MaximetMessage') && (
                <TabsContent value="weather" className="space-y-6">
                  <Card>
                    <CardHeader>
                      <CardTitle>Weather Station Data</CardTitle>
                      <CardDescription>
                        Real-time weather readings from Maximet station ({getWeatherData().length} readings)
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      {/* Latest Weather Status */}
                      {(() => {
                        const weatherData = getWeatherData();
                        if (weatherData.length === 0) return null;

                        const latest = weatherData[0]; // Most recent (already sorted by timestamp desc)

                        return (
                          <div className="mb-6 p-4 bg-gradient-to-r from-slate-50 to-emerald-50 dark:from-slate-800 dark:to-emerald-900/20 rounded-lg border border-slate-200 dark:border-slate-700">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center space-x-4">
                                <div className="flex items-center space-x-2">
                                  <Navigation className="w-5 h-5 text-slate-600 dark:text-slate-400" />
                                  <span className="font-medium text-slate-900 dark:text-slate-100">Latest Weather Status</span>
                                </div>
                                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                                  {latest.temperature !== 0 && (
                                    <div className="text-center">
                                      <div className="text-2xl font-bold text-orange-600 dark:text-orange-400">
                                        {latest.temperature.toFixed(1)}°C
                                      </div>
                                      <div className="text-xs text-slate-500 dark:text-slate-400">Temperature</div>
                                    </div>
                                  )}
                                  {latest.humidity !== 0 && (
                                    <div className="text-center">
                                      <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                                        {latest.humidity.toFixed(0)}%
                                      </div>
                                      <div className="text-xs text-slate-500 dark:text-slate-400">Humidity</div>
                                    </div>
                                  )}
                                  {latest.windSpeed !== 0 && (
                                    <div className="text-center">
                                      <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                        {latest.windSpeed.toFixed(1)} m/s
                                      </div>
                                      <div className="text-xs text-slate-500 dark:text-slate-400">Wind Speed</div>
                                    </div>
                                  )}
                                  {latest.pressure !== 0 && (
                                    <div className="text-center">
                                      <div className="text-2xl font-bold text-purple-600 dark:text-purple-400">
                                        {latest.pressure.toFixed(1)} hPa
                                      </div>
                                      <div className="text-xs text-slate-500 dark:text-slate-400">Pressure</div>
                                    </div>
                                  )}
                                </div>
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                Last reading: {latest.time}
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Weather Data Table */}
                      <div className="space-y-4">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          Recent Weather Readings
                        </div>
                        <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                          <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead className="bg-slate-50 dark:bg-slate-700">
                                <tr>
                                  <th className="px-4 py-3 text-left font-medium text-slate-900 dark:text-slate-100">Time</th>
                                  <th className="px-4 py-3 text-right font-medium text-slate-900 dark:text-slate-100">Temp (°C)</th>
                                  <th className="px-4 py-3 text-right font-medium text-slate-900 dark:text-slate-100">Humidity (%)</th>
                                  <th className="px-4 py-3 text-right font-medium text-slate-900 dark:text-slate-100">Wind (m/s)</th>
                                  <th className="px-4 py-3 text-right font-medium text-slate-900 dark:text-slate-100">Pressure (hPa)</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                                {getWeatherData().slice(0, 50).map((reading, index) => (
                                  <tr key={index} className="hover:bg-slate-50 dark:hover:bg-slate-700/50">
                                    <td className="px-4 py-3 text-slate-900 dark:text-slate-100 font-medium">
                                      {reading.time}
                                    </td>
                                    <td className="px-4 py-3 text-right text-orange-600 dark:text-orange-400 font-mono">
                                      {reading.temperature !== 0 ? reading.temperature.toFixed(1) : '-'}
                                    </td>
                                    <td className="px-4 py-3 text-right text-blue-600 dark:text-blue-400 font-mono">
                                      {reading.humidity !== 0 ? reading.humidity.toFixed(0) : '-'}
                                    </td>
                                    <td className="px-4 py-3 text-right text-emerald-600 dark:text-emerald-400 font-mono">
                                      {reading.windSpeed !== 0 ? reading.windSpeed.toFixed(1) : '-'}
                                    </td>
                                    <td className="px-4 py-3 text-right text-purple-600 dark:text-purple-400 font-mono">
                                      {reading.pressure !== 0 ? reading.pressure.toFixed(1) : '-'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          {getWeatherData().length > 50 && (
                            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800 text-center text-sm text-slate-600 dark:text-slate-400">
                              Showing latest 50 of {getWeatherData().length} weather readings
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Raw Data Preview */}
                      {(() => {
                        const weatherData = getWeatherData();
                        if (weatherData.length === 0) return null;

                        return (
                          <div className="mt-6 space-y-2">
                            <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                              Latest Raw Message
                            </div>
                            <pre className="whitespace-pre-wrap font-mono text-xs bg-slate-50 dark:bg-slate-800 p-3 rounded border overflow-x-auto">
                              {JSON.stringify(weatherData[0].raw, null, 2)}
                            </pre>
                          </div>
                        );
                      })()}
                    </CardContent>
                  </Card>
                </TabsContent>
              )}

              {/* Sensor Data Tab */}
              {messageTypes.includes('RxLiveStatusMessage') && (
                <TabsContent value="sensors" className="space-y-6">
                  <Card>
                    <CardHeader>
                      <CardTitle>Sensor Data</CardTitle>
                      <CardDescription>
                        Real-time sensor readings and status ({sensorData.length} readings)
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      {/* Latest Sensor Status */}
                      {sensorData.length > 0 && (() => {
                        const latest = sensorData[0]; // Most recent (already sorted by timestamp desc)

                        return (
                          <div className="mb-6 p-4 bg-gradient-to-r from-slate-50 to-green-50 dark:from-slate-800 dark:to-green-900/20 rounded-lg border border-slate-200 dark:border-slate-700">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center space-x-4">
                                <div className="flex items-center space-x-2">
                                  <Activity className="w-5 h-5 text-slate-600 dark:text-slate-400" />
                                  <span className="font-medium text-slate-900 dark:text-slate-100">Latest Sensor Status</span>
                                </div>
                                <div className="flex items-center space-x-6">
                                  <div className="text-center">
                                    <div className="text-2xl font-bold text-green-600 dark:text-green-400">
                                      {latest.detectionCount.toLocaleString()}
                                    </div>
                                    <div className="text-xs text-slate-500 dark:text-slate-400">Detections</div>
                                  </div>
                                  <div className="text-center">
                                    <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                                      {latest.pingCount.toLocaleString()}
                                    </div>
                                    <div className="text-xs text-slate-500 dark:text-slate-400">Pings</div>
                                  </div>
                                  <div className="text-center">
                                    <div className="text-2xl font-bold text-orange-600 dark:text-orange-400">
                                      {latest.lineVoltage.toFixed(2)}V
                                    </div>
                                    <div className="text-xs text-slate-500 dark:text-slate-400">Line Voltage</div>
                                  </div>
                                </div>
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                Last reading: {latest.time}
                              </div>
                            </div>
                          </div>
                        );
                      })()}

                      {/* Sensor Data Table */}
                      <div className="space-y-4">
                        <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          Recent Sensor Readings
                        </div>
                        <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                          <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead className="bg-slate-50 dark:bg-slate-700">
                                <tr>
                                  <th className="px-4 py-3 text-left font-medium text-slate-900 dark:text-slate-100">Time</th>
                                  <th className="px-4 py-3 text-right font-medium text-slate-900 dark:text-slate-100">Detections</th>
                                  <th className="px-4 py-3 text-right font-medium text-slate-900 dark:text-slate-100">Pings</th>
                                  <th className="px-4 py-3 text-right font-medium text-slate-900 dark:text-slate-100">Line Voltage</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                                {sensorData.slice(0, 50).map((reading, index) => (
                                  <tr key={index} className="hover:bg-slate-50 dark:hover:bg-slate-700/50">
                                    <td className="px-4 py-3 text-slate-900 dark:text-slate-100 font-medium">
                                      {reading.time}
                                    </td>
                                    <td className="px-4 py-3 text-right text-green-600 dark:text-green-400 font-mono">
                                      {reading.detectionCount.toLocaleString()}
                                    </td>
                                    <td className="px-4 py-3 text-right text-blue-600 dark:text-blue-400 font-mono">
                                      {reading.pingCount.toLocaleString()}
                                    </td>
                                    <td className="px-4 py-3 text-right text-orange-600 dark:text-orange-400 font-mono">
                                      {reading.lineVoltage.toFixed(2)}V
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                      <button
                                        onClick={() => { setSensorDialogData(reading.raw); setSensorDialogOpen(true); }}
                                        className="text-xs text-slate-600 dark:text-slate-300 hover:underline"
                                      >
                                        Full View
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          {sensorData.length > 50 && (
                            <div className="px-4 py-3 bg-slate-50 dark:bg-slate-800 text-center text-sm text-slate-600 dark:text-slate-400">
                              Showing latest 50 of {sensorData.length} sensor readings
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Raw Data Preview */}
                      {sensorData.length > 0 && (
                        <div className="mt-6 space-y-2">
                          <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                            Latest Raw Message
                          </div>
                          <pre className="whitespace-pre-wrap font-mono text-xs bg-slate-50 dark:bg-slate-800 p-3 rounded border overflow-x-auto">
                            {JSON.stringify(sensorData[0].raw, null, 2)}
                          </pre>
                        </div>
                      )}

                      {/* Dialog for Full Sensor Message View */}
                      <Dialog open={sensorDialogOpen} onOpenChange={(v) => setSensorDialogOpen(v)}>
                        <DialogContent>
                          <DialogTitle>Full Rx-LIVE Message</DialogTitle>
                          <div className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                            <pre className="whitespace-pre-wrap font-mono text-xs bg-slate-50 dark:bg-slate-800 p-3 rounded border overflow-x-auto">
                              {sensorDialogData ? JSON.stringify(sensorDialogData, null, 2) : 'No data'}
                            </pre>
                          </div>
                        </DialogContent>
                      </Dialog>
                    </CardContent>
                  </Card>
                </TabsContent>
              )}

              {/* GPS Map Tab */}
              {(messageTypes.includes('GpsMessage') || gpsOverride?.enabled) && (() => {
                const effectiveGPS = getEffectiveGPS();
                const mapCenter = effectiveGPS ? [effectiveGPS.latitude, effectiveGPS.longitude] : [32.7767, -79.9311];

                return (
                  <TabsContent value="gps" className="space-y-6">
                    <Card>
                      <CardHeader>
                        <CardTitle className="flex items-center space-x-2">
                          <span>GPS Track</span>
                          {effectiveGPS?.isOverride && (
                            <span className="text-xs bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200 px-2 py-1 rounded-full">
                              Override Active
                            </span>
                          )}
                        </CardTitle>
                        <CardDescription>
                          {effectiveGPS?.isOverride ? (
                            `Hardcoded position • Last updated: ${formatTimeInTimezone(effectiveGPS.lastUpdate, unitId || '', {}, logs)}`
                          ) : (
                            `Movement track and latest position (${gpsData.length} GPS points)${gpsData.length > 0 ? ` • Latest: ${gpsData[gpsData.length - 1]?.time}` : ''}`
                          )}
                        </CardDescription>
                      </CardHeader>
                      <CardContent>
                        <div className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-600 h-64 sm:h-96 md:h-[500px]">
                          <MapContainer
                            center={mapCenter as [number, number]}
                            zoom={15}
                            className="h-full w-full"
                          >
                          <TileLayer
                            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
                            url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
                          />

                            {/* GPS track line (only show if we have real GPS data) */}
                            {!effectiveGPS?.isOverride && gpsData.length > 1 && (
                              <Polyline
                                positions={gpsData.map(point => [point.latitude, point.longitude])}
                                color="#3b82f6"
                                weight={3}
                                opacity={0.7}
                              />
                            )}

                            {/* Position marker */}
                            {effectiveGPS && (
                              <Marker
                                position={[effectiveGPS.latitude, effectiveGPS.longitude]}
                              >
                                <Popup>
                                  <div className="text-sm">
                                    <div className="font-semibold">{unitId} - {effectiveGPS.isOverride ? 'Override' : 'Latest'} Position</div>
                                    <div>Lat: {effectiveGPS.latitude.toFixed(6)}</div>
                                    <div>Lng: {effectiveGPS.longitude.toFixed(6)}</div>
                                    {effectiveGPS.isOverride ? (
                                      <>
                                        <div>Source: Hardcoded GPS Override</div>
                                        <div>Updated: {formatTimeInTimezone(effectiveGPS.lastUpdate, unitId || '', {}, logs)}</div>
                                      </>
                                    ) : (
                                      <>
                                        <div>Alt: {gpsData[gpsData.length - 1]?.altitude}m</div>
                                        <div>Sats: {gpsData[gpsData.length - 1]?.satellites}</div>
                                        <div>Time: {gpsData[gpsData.length - 1]?.time}</div>
                                      </>
                                    )}
                                  </div>
                                </Popup>
                              </Marker>
                            )}

                            {/* Geofence overlay */}
                            {(() => {
                              try {
                                const gf = getUnitGeofence(unitId);
                                if (!gf || !gf.enabled) return null;
                                const radiusMeters = Number(gf.radiusYards) * 0.9144;
                                return (
                                  <Circle
                                    center={[gf.centerLatitude, gf.centerLongitude]}
                                    radius={radiusMeters}
                                    pathOptions={{ color: '#f59e0b', weight: 2, opacity: 0.9 }}
                                  >
                                    <LeafletTooltip permanent direction="right" offset={[12,0]}>
                                      <div className="text-xs">
                                        Geofence: {Math.round(gf.radiusYards)} yd
                                      </div>
                                    </LeafletTooltip>
                                  </Circle>
                                );
                              } catch { return null; }
                            })()}
                          </MapContainer>
                        </div>
                      </CardContent>
                    </Card>
                  </TabsContent>
                );
              })()}


              {/* System Settings Tab */}
              <TabsContent value="settings" className="space-y-6">
                <UnitSystemSettings
                  unitId={unitId}
                  logs={logs}
                  currentGPS={(() => {
                    const gpsData = getGPSData();
                    if (gpsData.length > 0) {
                      const latest = gpsData[gpsData.length - 1];
                      return {
                        latitude: latest.latitude,
                        longitude: latest.longitude,
                        lastUpdate: latest.time
                      };
                    }
                    return undefined;
                  })()}
                  onGPSOverrideChange={handleGPSOverrideChange}
                  onIPConfigChange={handleIPConfigChange}
                  onNavigateToSystemConfig={handleNavigateToSystemConfig}
                />
              </TabsContent>

              {/* Pico Config Tab */}
              <TabsContent value="pico" className="space-y-6">
                <PicoConfigTab
                  unitId={unitId || ''}
                  unitIPConfig={unitIPConfig}
                />
              </TabsContent>

              {/* Buffer Config Tab */}
              <TabsContent value="buffer" className="space-y-6">
                <BufferConfigTab
                  unitId={unitId || ''}
                  unitIPConfig={unitIPConfig}
                />
              </TabsContent>

              {/* Comms Tab */}
              <TabsContent value="comms" className="space-y-6">
                <CommsTab
                  unitId={unitId || ''}
                  unitIPConfig={unitIPConfig}
                />
              </TabsContent>

              {/* Aggregator Tab */}
              <TabsContent value="aggregator" className="space-y-6">
                <AggregatorTab
                  unitId={unitId || ''}
                  unitIPConfig={unitIPConfig}
                />
              </TabsContent>

              {/* Gateway Rules Tab */}
              <TabsContent value="pairing" className="space-y-6">
                <PairingConfigTab
                  unitId={unitId || ''}
                  unitIPConfig={unitIPConfig}
                />
              </TabsContent>

              {/* All Logs Tab */}
              <TabsContent value="logs" className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>All Messages</CardTitle>
                    <CardDescription>
                      Complete message log for {unitId} ({unitLogs.length} total messages)
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {/* Intelligent Search */}
                    <div className="mb-4">
                      <IntelligentSearch
                        logs={unitLogs}
                        onResultsChange={handleSearchResults}
                        placeholder="Search messages... Try 'type:GpsMessage', 'battery:>3.5', 'unit:3-02', 'since:1h'"
                      />
                    </div>

                    {/* Logs Display */}
                    <div className="space-y-3 max-h-96 overflow-y-auto">
                      {(() => {
                        // Use filtered logs from intelligent search, fallback to recent logs
                        const logsToShow = filteredLogs.length > 0 || Object.keys(activeSearchQuery).length > 0
                          ? filteredLogs
                          : unitLogs.slice(0, 50);

                        if (logsToShow.length === 0 && Object.keys(activeSearchQuery).length > 0) {
                          return (
                            <div className="text-center text-sm text-slate-600 dark:text-slate-400 py-8">
                              <div className="mb-2">No messages found matching your search criteria</div>
                              <div className="text-xs">Try adjusting your search filters or terms</div>
                            </div>
                          );
                        }

                        return (
                          <>
                            {logsToShow.map((log, index) => {
                              const isExpanded = expandedRows.has(index);
                              const messageType = log.msg?.type_ || 'Unknown';

                              return (
                                <div key={index} className="bg-slate-50 dark:bg-slate-700 rounded-lg border border-slate-200 dark:border-slate-600 overflow-hidden">
                                  <div
                                    className="p-4 cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-600 transition-colors"
                                    onClick={() => toggleRowExpanded(index)}
                                  >
                                    <div className="flex items-start justify-between mb-2">
                                      <div className="flex items-center space-x-2">
                                        <span className={`inline-flex items-center justify-center w-6 h-6 rounded-full ${getMessageTypeColors(messageType)}`} title={messageType}>
                                          {getMessageTypeIcon(messageType)}
                                        </span>
                                        <span className="text-xs text-slate-500 dark:text-slate-400">
                                          {formatTimeSince(log.server_received_at || log.time)}
                                        </span>
                                        {isExpanded ? (
                                          <ChevronDown className="w-4 h-4 text-slate-400 ml-1" />
                                        ) : (
                                          <ChevronRight className="w-4 h-4 text-slate-400 ml-1" />
                                        )}
                                      </div>
                                      <div className="text-xs text-slate-500 dark:text-slate-400">
                                        {formatTimeInTimezone(log.server_received_at || log.time, unitId || '', {}, logs)}
                                      </div>
                                    </div>
                                    <div className="text-sm text-slate-600 dark:text-slate-300">
                                      {getMessageSummary(log.msg)}
                                    </div>
                                  </div>

                                  {isExpanded && (
                                    <div className="px-4 pb-4 border-t border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-800">
                                      <div className="pt-3">
                                        <h4 className="text-xs font-medium text-slate-900 dark:text-slate-100 mb-2">
                                          Full Message Details
                                        </h4>
                                        <pre className="whitespace-pre-wrap font-mono text-xs bg-slate-100 dark:bg-slate-900 p-3 rounded border overflow-x-auto text-slate-600 dark:text-slate-300">
                                          {JSON.stringify(log.msg, null, 2)}
                                        </pre>
                                        <div className="mt-3 text-xs text-slate-500 dark:text-slate-400 space-y-1">
                                          <div><strong>Device Time:</strong> {log.time}</div>
                                          {log.server_received_at && (
                                            <div><strong>Server Received:</strong> {log.server_received_at}</div>
                                          )}
                                          {log.dest && (
                                            <div><strong>Destination:</strong> {JSON.stringify(log.dest)}</div>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  )}
                                </div>
                              );
                            })}

                            {/* Status message */}
                            <div className="text-center text-sm text-slate-600 dark:text-slate-400 py-2">
                              {Object.keys(activeSearchQuery).length > 0 ? (
                                <>Showing {logsToShow.length} matching messages of {unitLogs.length} total</>
                              ) : logsToShow.length >= 50 && unitLogs.length > 50 ? (
                                <>Showing latest 50 of {unitLogs.length} messages</>
                              ) : (
                                <>Showing all {logsToShow.length} messages</>
                              )}
                            </div>
                          </>
                        );
                      })()}
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>

        {/* No Data Message - Show when no logs available */}
        {unitLogs.length === 0 && (
          <Card className="p-8 text-center">
            <AlertCircle className="w-12 h-12 mx-auto mb-4 text-slate-400" />
            <h3 className="text-lg font-medium text-slate-900 dark:text-slate-100 mb-2">No Data Found</h3>
            <p className="text-slate-600 dark:text-slate-400">No messages have been received from {unitTypeName} {unitId}</p>
          </Card>
        )}
      </div>
    </div>
  );
}
