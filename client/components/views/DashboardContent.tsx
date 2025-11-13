import React, { useState, useEffect } from 'react';
import { AlertCircle, Battery, RefreshCw, MapPinOff, MapPin, Shield, Radar, Clock, Thermometer, Droplets, Wind, Gauge, Waves } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DashboardConfig, getUnitGroup, interpolateColor, calculateBatteryPercentage } from '@/types/dashboard-config';
import { getUnitNickname, isUnitOutsideGeofence, getUnitGeofence, getUnitIcon } from '@/components/unit/UnitSystemSettings';
import { authenticatedGet } from '@/lib/api';
import { useTimeSince } from '@/hooks/useTimeSince';
import { useMessageAlert } from '@/hooks/useMessageAlert';
import { useExternalSettingsHealth } from '@/hooks/useExternalSettingsHealth';

interface UnitStatus {
  id: string;
  lastMessageTime: string; // Original device time
  lastServerTime: string;  // InfluxDB server received time
  messageCount: number;
  lastMessageType: string;
  type: 'drifter' | 'buoy' | 'shore-station';
}

interface DashboardContentProps {
  error: string | null;
  reportedUnits: Map<string, UnitStatus>;
  logs: any[];
  dashboardConfig: DashboardConfig;
  isCompressedView?: boolean;
  mobileGridCols?: number; // controls columns on small screens (mobile zoom)
  onUnitClick?: (unitId: string) => void;
  onRetry?: () => void;
  pingRefreshSignal?: number;
}


// Get latest battery voltage for a unit from logs
const getLatestVoltage = (unitId: string, logs: any[]): number | null => {
  const unitVoltageMessages = logs
    .filter(log =>
      log.origin?.id === unitId &&
      log.msg?.type_ === 'VoltageMessage' &&
      log.msg?.battery !== undefined
    )
    .sort((a, b) => new Date(b.server_received_at || b.time).getTime() - new Date(a.server_received_at || a.time).getTime());

  if (unitVoltageMessages.length > 0) {
    return parseFloat(unitVoltageMessages[0].msg.battery);
  }

  return null;
};

// Get latest GPS status for a unit from logs
const getGPSStatus = (unitId: string, logs: any[]): 'good' | 'no-signal' | 'none' => {
  const unitGPSMessages = logs
    .filter(log =>
      log.origin?.id === unitId &&
      log.msg?.type_ === 'GpsMessage' &&
      log.msg?.latitude !== undefined &&
      log.msg?.longitude !== undefined
    )
    .sort((a, b) => new Date(b.server_received_at || b.time).getTime() - new Date(a.server_received_at || a.time).getTime());

  if (unitGPSMessages.length === 0) {
    return 'none'; // No GPS messages at all
  }

  const latestGPS = unitGPSMessages[0].msg;
  const lat = parseFloat(latestGPS.latitude);
  const lng = parseFloat(latestGPS.longitude);
  const alt = parseFloat(latestGPS.altitude || '0');

  // Check if coordinates are 0,0,0 (indicating no GPS signal)
  if (lat === 0 && lng === 0 && alt === 0) {
    return 'no-signal';
  }

  return 'good'; // Valid GPS coordinates
};

// Get latest GPS coordinates for a unit from logs
const getLatestGPS = (unitId: string, logs: any[]): { latitude: number; longitude: number } | null => {
  const unitGPSMessages = logs
    .filter(log =>
      log.origin?.id === unitId &&
      log.msg?.type_ === 'GpsMessage' &&
      log.msg?.latitude !== undefined &&
      log.msg?.longitude !== undefined
    )
    .sort((a, b) => new Date(b.server_received_at || b.time).getTime() - new Date(a.server_received_at || a.time).getTime());

  if (unitGPSMessages.length === 0) {
    return null;
  }

  const latestGPS = unitGPSMessages[0].msg;
  const lat = parseFloat(latestGPS.latitude);
  const lng = parseFloat(latestGPS.longitude);

  // Check if coordinates are valid (not 0,0)
  if (lat === 0 && lng === 0) {
    return null;
  }

  return { latitude: lat, longitude: lng };
};

// Get latest sensor data for a unit from logs
const getLatestSensorData = (unitId: string, logs: any[]): { detectionCount: number; pingCount: number; lineVoltage: number } | null => {
  const unitSensorMessages = logs
    .filter(log =>
      log.origin?.id === unitId &&
      log.msg?.type_ === 'RxLiveStatusMessage' &&
      log.msg?.detection_count !== undefined
    )
    .sort((a, b) => new Date(b.server_received_at || b.time).getTime() - new Date(a.server_received_at || a.time).getTime());

  if (unitSensorMessages.length === 0) {
    return null;
  }

  const latestSensor = unitSensorMessages[0].msg;

  return {
    detectionCount: parseInt(latestSensor.detection_count || '0'),
    pingCount: parseInt(latestSensor.ping_count || '0'),
    lineVoltage: parseFloat(latestSensor.line_voltage || '0')
  };
};

// Determine SCARI (hydrophone) live status based on recent SCARIPsplMessage
const getSCARILiveStatus = (unitId: string, logs: any[]): { isLive: boolean; lastTime: string | null } => {
  const messages = logs
    .filter(log => log.origin?.id === unitId && log.msg?.type_ === 'SCARIPsplMessage')
    .sort((a, b) => new Date(b.server_received_at || b.time).getTime() - new Date(a.server_received_at || a.time).getTime());

  if (messages.length === 0) return { isLive: false, lastTime: null };

  const latest = messages[0];
  const ts = new Date(latest.server_received_at || latest.time).getTime();
  const THIRTY_MINUTES_MS = 30 * 60 * 1000;
  const isLive = Number.isFinite(ts) && (Date.now() - ts) < THIRTY_MINUTES_MS;
  return { isLive, lastTime: latest.server_received_at || latest.time };
};

// Get latest weather data for a unit from logs
const getLatestWeatherData = (unitId: string, logs: any[]): {
  temperature?: number;
  humidity?: number;
  pressure?: number;
  wind_speed?: number;
  wind_direction?: number;
  wind_gust?: number;
  rainfall?: number;
  solar_radiation?: number;
  uv_index?: number;
  dewpoint?: number;
  heat_index?: number;
  wind_chill?: number;
  timestamp: string;
} | null => {
  const unitWeatherMessages = logs
    .filter(log =>
      log.origin?.id === unitId &&
      log.msg?.type_ === 'MaximetMessage'
    )
    .sort((a, b) => new Date(b.server_received_at || b.time).getTime() - new Date(a.server_received_at || a.time).getTime());

  if (unitWeatherMessages.length === 0) {
    return null;
  }

  const latestWeather = unitWeatherMessages[0];
  const msg = latestWeather.msg;

  return {
    temperature: msg.temperature !== undefined ? parseFloat(msg.temperature) : undefined,
    humidity: msg.humidity !== undefined ? parseFloat(msg.humidity) : undefined,
    pressure: msg.pressure !== undefined ? parseFloat(msg.pressure) : undefined,
    wind_speed: msg.wind_speed !== undefined ? parseFloat(msg.wind_speed) : undefined,
    wind_direction: msg.wind_direction !== undefined ? parseFloat(msg.wind_direction) : undefined,
    wind_gust: msg.wind_gust !== undefined ? parseFloat(msg.wind_gust) : undefined,
    rainfall: msg.rainfall !== undefined ? parseFloat(msg.rainfall) : undefined,
    solar_radiation: msg.solar_radiation !== undefined ? parseFloat(msg.solar_radiation) : undefined,
    uv_index: msg.uv_index !== undefined ? parseFloat(msg.uv_index) : undefined,
    dewpoint: msg.dewpoint !== undefined ? parseFloat(msg.dewpoint) : undefined,
    heat_index: msg.heat_index !== undefined ? parseFloat(msg.heat_index) : undefined,
    wind_chill: msg.wind_chill !== undefined ? parseFloat(msg.wind_chill) : undefined,
    timestamp: latestWeather.server_received_at || latestWeather.time
  };
};

// Format GPS coordinates for display
const formatGPSCoordinates = (gps: { latitude: number; longitude: number } | null): string => {
  if (!gps) return 'No GPS';

  // Format to 4 decimal places for reasonable precision
  const lat = gps.latitude.toFixed(4);
  const lng = gps.longitude.toFixed(4);

  return `${lat}, ${lng}`;
};

// Check if unit is outside its geofence
const checkGeofenceStatus = (unitId: string, logs: any[]): 'inside' | 'outside' | 'no-geofence' | 'no-gps' => {
  const geofence = getUnitGeofence(unitId);
  if (!geofence || !geofence.enabled) {
    return 'no-geofence';
  }

  const latestGPS = getLatestGPS(unitId, logs);
  if (!latestGPS) {
    return 'no-gps';
  }

  const isOutside = isUnitOutsideGeofence(unitId, latestGPS.latitude, latestGPS.longitude);
  return isOutside ? 'outside' : 'inside';
};

// Individual Unit Card Component with live timer
interface UnitCardProps {
  unit: UnitStatus;
  group: any;
  dashboardConfig: DashboardConfig;
  logs: any[];
  isCompressedView?: boolean;
  onUnitClick?: (unitId: string) => void;
  hasActiveAlert?: boolean;
  alertAge?: number | null;
  pingStatuses?: Record<string, { status: 'online' | 'offline' | 'unknown'; lastChecked: string | null; latencyMs?: number | null }>;
  nickname?: string | null;
}

function UnitCard({ unit, group, dashboardConfig, logs, isCompressedView, onUnitClick, hasActiveAlert = false, alertAge, pingStatuses, nickname }: UnitCardProps) {
  // Calculate time difference for status colors only
  const timeDiffMs = Date.now() - new Date(unit.lastServerTime).getTime();

  // Use the time since hook for live updating display (using lastMessageTime which is updated via WebSocket)
  const timeSinceLastReport = useTimeSince(unit.lastMessageTime);

  // Weather cycling state
  const [currentWeatherIndex, setCurrentWeatherIndex] = useState(0);

  // Get battery information
  const latestVoltage = getLatestVoltage(unit.id, logs);
  const batteryPercentage = latestVoltage ? calculateBatteryPercentage(latestVoltage, dashboardConfig.batteryConfig) : null;

  // Nickname is provided from server-authoritative state

  // Get GPS status
  const gpsStatus = getGPSStatus(unit.id, logs);

  // Get geofence status
  const geofenceStatus = checkGeofenceStatus(unit.id, logs);

  // Get GPS coordinates
  const gpsCoordinates = getLatestGPS(unit.id, logs);

  // Get sensor data
  const sensorData = getLatestSensorData(unit.id, logs);

  // Get weather data
  const weatherData = getLatestWeatherData(unit.id, logs);

  // SCARI hydrophone live status
  const scariStatus = getSCARILiveStatus(unit.id, logs);

  // Weather attributes for cycling
  const weatherAttributes = weatherData ? [
    { key: 'temperature', label: 'Temp', unit: '°C', icon: Thermometer, color: 'text-orange-600 dark:text-orange-400' },
    { key: 'humidity', label: 'Humidity', unit: '%', icon: Droplets, color: 'text-blue-600 dark:text-blue-400' },
    { key: 'wind_speed', label: 'Wind', unit: 'm/s', icon: Wind, color: 'text-emerald-600 dark:text-emerald-400' },
    { key: 'pressure', label: 'Pressure', unit: 'hPa', icon: Gauge, color: 'text-purple-600 dark:text-purple-400' }
  ].filter(attr => {
    const value = weatherData[attr.key as keyof typeof weatherData];
    return value !== undefined && value !== null && value !== 0;
  }) : [];

  // Cycling effect for weather data
  useEffect(() => {
    if (weatherAttributes.length <= 1) return;

    const interval = setInterval(() => {
      setCurrentWeatherIndex((prev) => (prev + 1) % weatherAttributes.length);
    }, 15000); // 15 seconds

    return () => clearInterval(interval);
  }, [weatherAttributes.length]);

  // Reset index if available attributes change
  useEffect(() => {
    if (currentWeatherIndex >= weatherAttributes.length) {
      setCurrentWeatherIndex(0);
    }
  }, [weatherAttributes.length, currentWeatherIndex]);

  // Get custom icon for unit
  const customIcon = getUnitIcon(unit.id);

  // Get timeout thresholds from config
  // Green: < 30 min, Yellow: 30-90 min, Red: > 90 min
  const yellowThresholdMs = (dashboardConfig.activityTimeoutConfig?.yellowThresholdMinutes || 30) * 60 * 1000;
  const redThresholdMs = (dashboardConfig.activityTimeoutConfig?.redThresholdMinutes || 90) * 60 * 1000;

  // Determine status color based on configurable time thresholds, orange if geofence breached
  let statusColor = 'text-green-600 dark:text-green-400'; // Recent
  if (geofenceStatus === 'outside') {
    statusColor = 'text-orange-600 dark:text-orange-400';
  } else if (timeDiffMs >= yellowThresholdMs && timeDiffMs < redThresholdMs) {
    statusColor = 'text-amber-600 dark:text-amber-400'; // Warning
  } else if (timeDiffMs >= redThresholdMs) {
    statusColor = 'text-red-600 dark:text-red-400'; // Inactive
  }

  // Battery status color with modern palette
  const getBatteryColor = (percentage: number | null) => {
    if (percentage === null) return 'text-slate-500 dark:text-slate-400';
    if (percentage >= 75) return 'text-emerald-600 dark:text-emerald-400';
    if (percentage >= 50) return 'text-amber-600 dark:text-amber-400';
    if (percentage >= 25) return 'text-orange-600 dark:text-orange-400';
    return 'text-rose-600 dark:text-rose-400';
  };

  // Render compressed or detailed view based on toggle
  if (isCompressedView) {
    return (
      <div
        onClick={() => onUnitClick?.(unit.id)}
        className="relative group cursor-pointer hover:scale-105 transition-transform duration-200 min-w-0"
        title={`${unit.id}${nickname ? ` (${nickname})` : ''} - Last Report: ${timeSinceLastReport} ago - GPS: ${formatGPSCoordinates(gpsCoordinates)} - ${batteryPercentage ? `${Math.round(batteryPercentage)}%` : 'No battery data'}${sensorData ? ` - ${sensorData.detectionCount} detections` : ''}`}
      >
        <div
          className={`relative min-w-0 overflow-hidden rounded-lg shadow-sm hover:shadow-md border-2 transition-all duration-200 h-[80px] flex flex-col ${hasActiveAlert ? 'message-alert' : ''}`}
          style={{
            backgroundColor: (group.colors.background.startsWith('#') ? group.colors.background : group.icon.backgroundColor) + '20',
            borderColor: timeDiffMs < yellowThresholdMs ? '#10b981' : timeDiffMs < redThresholdMs ? '#f59e0b' : '#ef4444'
          }}
        >
          {/* Message alert ring effect */}
          {hasActiveAlert && <div className="message-alert-ring" />}
          {/* Status indicator at top */}
          <div
            className="absolute top-0 left-0 right-0 h-0.5"
            style={{
              backgroundColor: timeDiffMs < yellowThresholdMs ? '#10b981' : timeDiffMs < redThresholdMs ? '#f59e0b' : '#ef4444'
            }}
          />

          <div className="p-2 flex flex-col h-full">
            {/* Unit ID and Icon */}
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center space-x-1">
                {customIcon ? (
                  <div className="w-4 h-4 rounded-sm overflow-hidden flex-shrink-0">
                    <img
                      src={customIcon}
                      alt={`${unit.id} icon`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : group.id === 'buoys' ? (
                  <div className="w-4 h-4 rounded-sm overflow-hidden flex-shrink-0">
                    <img
                      src="https://cdn.builder.io/api/v1/image/assets%2Fbe3fca700613434a8d4f3b2920dcd7a4%2Fcdaeb2cea0e04b2d934b51e9e7338e2d?format=webp&width=800"
                      alt={`${unit.id} buoy`}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ) : (
                  <div
                    className="w-4 h-4 rounded-sm flex items-center justify-center flex-shrink-0"
                    style={{ backgroundColor: group.icon.backgroundColor }}
                  >
                    <span className="text-white font-bold text-xs">{group.icon.letter}</span>
                  </div>
                )}
                <span className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {unit.id}
                </span>
              </div>

              {/* Status dot (IP connectivity if available, else geofence/activity) */}
              {(() => {
                const ps = pingStatuses?.[unit.id];
                let cls = 'bg-red-500';
                let title = 'IP unreachable';
                if (ps?.status === 'online') {
                  cls = 'bg-green-500';
                  title = `IP reachable${ps.latencyMs ? ` (${ps.latencyMs}ms)` : ''}`;
                } else if (geofenceStatus === 'outside') {
                  cls = 'bg-orange-500';
                  title = 'Outside Geofence';
                }
                return <div className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${cls}`} title={title} />;
              })()}
            </div>

            {/* Combined GPS Status and Coordinates */}
            <div className="flex items-center justify-center mb-1 space-x-1">
              {gpsStatus === 'good' ? (
                <MapPin className="w-2.5 h-2.5 text-blue-600 dark:text-blue-400 flex-shrink-0" />
              ) : (
                <MapPinOff className="w-2.5 h-2.5 text-red-600 dark:text-red-400 flex-shrink-0" />
              )}
              <span className={`text-xs font-mono truncate ${
                gpsStatus === 'good'
                  ? 'text-slate-600 dark:text-slate-300'
                  : 'text-red-600 dark:text-red-400'
              }`}>
                {formatGPSCoordinates(gpsCoordinates)}
              </span>
            </div>

            {/* Battery and alerts indicator */}
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-1 min-w-0">
                {/* Battery indicator */}
                {dashboardConfig.batteryConfig.enabled && batteryPercentage !== null && (
                  <div className="flex items-center space-x-0.5 flex-shrink-0">
                    <Battery
                      className={`w-2.5 h-2.5 ${getBatteryColor(batteryPercentage)}`}
                      fill="currentColor"
                    />
                    <span className={`text-xs font-medium ${getBatteryColor(batteryPercentage)}`}>
                      {Math.round(batteryPercentage)}
                    </span>
                  </div>
                )}

                {/* Sensor indicator */}
                {sensorData && sensorData.detectionCount > 0 && (
                  <div className="flex items-center space-x-0.5 flex-shrink-0">
                    <Radar className="w-2.5 h-2.5 text-purple-600 dark:text-purple-400" />
                    <span className="text-xs font-medium text-purple-600 dark:text-purple-400">
                      {sensorData.detectionCount}
                    </span>
                  </div>
                )}

                {/* SCARI live indicator */}
                {scariStatus.isLive && (
                  <div className="flex items-center space-x-0.5 flex-shrink-0" title="SCARI hydrophone is live">
                    <Waves className="w-2.5 h-2.5 text-teal-600 dark:text-teal-400" />
                    <span className="text-xs font-medium text-teal-600 dark:text-teal-400">
                      Live
                    </span>
                  </div>
                )}

                {/* Weather indicator */}
                {weatherAttributes.length > 0 && (() => {
                  const currentAttr = weatherAttributes[currentWeatherIndex];
                  const value = weatherData![currentAttr.key as keyof typeof weatherData] as number;
                  const Icon = currentAttr.icon;
                  return (
                    <div className="flex items-center space-x-0.5 flex-shrink-0">
                      <Icon className={`w-2.5 h-2.5 ${currentAttr.color}`} />
                      <span className={`text-xs font-medium ${currentAttr.color}`}>
                        {value.toFixed(currentAttr.key === 'humidity' ? 0 : 1)}{currentAttr.unit}
                      </span>
                    </div>
                  );
                })()}

                {/* Geofence alert indicator */}
                {geofenceStatus === 'outside' && (
                  <div className="w-2 h-2 rounded-full bg-orange-500 flex-shrink-0" title="Outside Geofence" />
                )}
              </div>

            </div>
          </div>
        </div>
      </div>
    );
  }

  // Detailed view
  return (
    <div
      onClick={() => onUnitClick?.(unit.id)}
      className="relative group cursor-pointer transform transition-all duration-300 hover:scale-[1.02] hover:-translate-y-1"
    >
      {/* Main Card with strong vibrant gradient background */}
      <div
        className={`relative overflow-hidden rounded-2xl shadow-lg hover:shadow-xl border backdrop-blur-sm transition-all duration-300 h-[250px] flex flex-col ${hasActiveAlert ? 'message-alert' : ''}`}
        style={{
          background: `linear-gradient(135deg, ${
            typeof group.colors.background === 'string' && group.colors.background.startsWith('#')
              ? group.colors.background + '35'
              : group.icon.backgroundColor + '35'
          } 0%, ${
            typeof group.colors.background === 'string' && group.colors.background.startsWith('#')
              ? group.colors.background + '20'
              : group.icon.backgroundColor + '20'
          } 50%, ${
            typeof group.colors.background === 'string' && group.colors.background.startsWith('#')
              ? group.colors.background + '10'
              : group.icon.backgroundColor + '10'
          } 100%)`,
          borderColor: (group.colors.border.startsWith('#') ? group.colors.border : group.icon.backgroundColor) + '60'
        }}
      >
        {/* Message alert ring effect */}
        {hasActiveAlert && <div className="message-alert-ring" />}

        {/* Status indicator line at top */}
        <div
          className="absolute top-0 left-0 right-0 h-1"
          style={{
            background: geofenceStatus === 'outside' ?
              'linear-gradient(90deg, #f59e0b 0%, #fbbf24 100%)' : (
                timeDiffMs < yellowThresholdMs ?
                'linear-gradient(90deg, #10b981 0%, #34d399 100%)' :
                timeDiffMs < redThresholdMs ?
                'linear-gradient(90deg, #f59e0b 0%, #fbbf24 100%)' :
                'linear-gradient(90deg, #ef4444 0%, #f87171 100%)'
              )
          }}
        />

        {/* Strong gradient overlay */}
        <div
          className="absolute inset-0 opacity-15"
          style={{
            background: `radial-gradient(circle at top right, ${
              typeof group.colors.background === 'string' && group.colors.background.startsWith('#')
                ? group.colors.background + '40'
                : group.icon.backgroundColor + '40'
            } 0%, transparent 70%)`
          }}
        />

        <div className="relative p-4 flex flex-col h-full">
          {/* Header with Unit ID, Icon and Status */}
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center space-x-3">
              {/* Custom Icon or Default Group Icon */}
              {customIcon ? (
                <div className="w-10 h-10 rounded-lg border-2 border-white/50 overflow-hidden flex items-center justify-center bg-white/10 backdrop-blur-sm shadow-sm">
                  <img
                    src={customIcon}
                    alt={`${unit.id} icon`}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : group.id === 'buoys' ? (
                <div className="w-10 h-10 rounded-lg border-2 border-white/50 overflow-hidden flex items-center justify-center bg-white/10 backdrop-blur-sm shadow-sm">
                  <img
                    src="https://cdn.builder.io/api/v1/image/assets%2Fbe3fca700613434a8d4f3b2920dcd7a4%2Fcdaeb2cea0e04b2d934b51e9e7338e2d?format=webp&width=800"
                    alt={`${unit.id} buoy`}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div
                  className="w-10 h-10 rounded-lg flex items-center justify-center border-2 border-white/30 shadow-sm"
                  style={{ backgroundColor: group.icon.backgroundColor }}
                >
                  <span className="text-white font-bold text-sm">{group.icon.letter}</span>
                </div>
              )}

              <div>
                <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {unit.id}
                </div>
                {nickname && (
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                    {nickname}
                  </div>
                )}
              </div>
            </div>

            {/* Smaller status dot (orange if geofence breached) */}
            <div className="flex items-center space-x-1">
              {(() => {
                const ps = pingStatuses?.[unit.id];
                let cls = 'bg-red-500';
                let title = 'IP unreachable';
                if (ps?.status === 'online') {
                  cls = 'bg-green-500';
                  title = `IP reachable${ps.latencyMs ? ` (${ps.latencyMs}ms)` : ''}`;
                } else if (geofenceStatus === 'outside') {
                  cls = 'bg-orange-500';
                  title = 'Outside Geofence';
                }
                return <div className={`w-2 h-2 rounded-full ${cls}`} title={title} />;
              })()}
            </div>
          </div>

          {/* Status Grid - Dynamic stacking */}
          <div className="flex flex-col space-y-2 flex-1">
            {/* Time Since Last Report - Always shown */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-700/50">
              <div className="flex items-center space-x-2">
                <Clock className={`w-4 h-4 ${statusColor}`} />
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {geofenceStatus === 'outside' ? 'Geofence Alert' : 'Last Report'}
                </span>
              </div>
              <span className={`text-xs font-bold ${statusColor}`}>
                {timeSinceLastReport}
              </span>
            </div>

            {/* Weather Data - High priority, only if available */}
            {weatherAttributes.length > 0 && (() => {
              const currentAttr = weatherAttributes[currentWeatherIndex];
              const value = weatherData![currentAttr.key as keyof typeof weatherData] as number;
              const Icon = currentAttr.icon;
              return (
                <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-700/50">
                  <div className="flex items-center space-x-2">
                    <Icon className={`w-4 h-4 ${currentAttr.color}`} />
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                      {currentAttr.label}
                    </span>
                  </div>
                  <span className={`text-xs font-mono ${currentAttr.color}`}>
                    {value.toFixed(currentAttr.key === 'humidity' ? 0 : 1)}{currentAttr.unit}
                  </span>
                </div>
              );
            })()}

            {/* Battery Status - Only if enabled and available */}
            {dashboardConfig.batteryConfig.enabled && batteryPercentage !== null && (
              <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-700/50">
                <div className="flex items-center space-x-2">
                  <Battery
                    className={`w-4 h-4 ${getBatteryColor(batteryPercentage)}`}
                    fill="currentColor"
                  />
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Battery
                  </span>
                </div>
                <span className={`text-sm font-bold ${getBatteryColor(batteryPercentage)}`}>
                  {Math.round(batteryPercentage)}%
                </span>
              </div>
            )}

            {/* GPS Status - Always shown */}
            <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-700/50">
              <div className="flex items-center space-x-2">
                {gpsStatus === 'good' ? (
                  <MapPin className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                ) : (
                  <MapPinOff className="w-4 h-4 text-red-600 dark:text-red-400" />
                )}
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  GPS
                </span>
              </div>
              <span className={`text-xs font-mono ${
                gpsStatus === 'good'
                  ? 'text-slate-700 dark:text-slate-300'
                  : 'text-red-600 dark:text-red-400'
              }`}>
                {formatGPSCoordinates(gpsCoordinates)}
              </span>
            </div>

            {/* Sensor Data - Only if available */}
            {sensorData && (
              <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-700/50">
                <div className="flex items-center space-x-2">
                  <Radar className="w-4 h-4 text-purple-600 dark:text-purple-400" />
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    Rx-LIVE
                  </span>
                </div>
                <span className="text-xs font-mono text-slate-700 dark:text-slate-300">
                  {sensorData.detectionCount} detections
                </span>
              </div>
            )}

            {/* SCARI Hydrophone - Live indicator */}
            {scariStatus.isLive && (
              <div className="flex items-center justify-between p-2 rounded-lg bg-slate-50 dark:bg-slate-700/50">
                <div className="flex items-center space-x-2">
                  <Waves className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    SCARI
                  </span>
                </div>
                <span className="text-xs font-bold text-teal-700 dark:text-teal-300">
                  Live
                </span>
              </div>
            )}

            {/* Geofence Alert - Only if outside */}
            {geofenceStatus === 'outside' && (
              <div className="flex items-center space-x-2">
                <div className="flex items-center space-x-1 px-2 py-1 rounded-full bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-300">
                  <Shield className="w-3 h-3" />
                  <span className="text-xs font-medium">Outside Geofence</span>
                </div>
              </div>
            )}

            {/* Spacer to push content to bottom */}
            <div className="flex-1" />

          </div>
        </div>

        {/* Hover effect overlay */}
        <div className="absolute inset-0 bg-gradient-to-br from-white/10 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
      </div>
    </div>
  );
}

interface UnitSectionProps {
  group: any; // UnitGroupConfig from dashboard-config
  units: UnitStatus[];
  dashboardConfig: DashboardConfig;
  logs: any[];
  isCompressedView?: boolean;
  mobileGridCols?: number;
  onUnitClick?: (unitId: string) => void;
  messageAlerts: {
    hasActiveAlert: (unitId: string) => boolean;
    getAlertAge: (unitId: string) => number | null;
  };
  pingStatuses?: Record<string, { status: 'online' | 'offline' | 'unknown'; lastChecked: string | null; latencyMs?: number | null }>;
  nicknamesMap?: Record<string, string>;
}

const UnitSection = React.memo(function UnitSection({ group, units, dashboardConfig, logs, isCompressedView, mobileGridCols, onUnitClick, messageAlerts, pingStatuses, nicknamesMap }: UnitSectionProps) {
  if (units.length === 0 || !group.enabled) return null;

  // Grid classes for different views
  const mobileCols = mobileGridCols && [1,2,3].includes(mobileGridCols) ? mobileGridCols : 1;
  const mobileColsClass = mobileCols === 1 ? 'grid-cols-1' : mobileCols === 2 ? 'grid-cols-2' : 'grid-cols-3';

  const gridClasses = isCompressedView
    ? `grid ${mobileColsClass} sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-2`
    : `grid ${mobileColsClass} sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4`;

  return (
    <div className="mb-6 bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200/60 dark:border-slate-700/60 overflow-hidden">
      <div className={`px-4 md:px-6 ${isCompressedView ? 'py-2' : 'py-4'} border-b border-slate-200/60 dark:border-slate-700/60`}>
        <div className="flex items-center space-x-3">
          <div
            className={`${isCompressedView ? 'w-6 h-6' : 'w-8 h-8'} rounded-lg flex items-center justify-center flex-shrink-0 overflow-hidden`}
            style={{ backgroundColor: group.icon.backgroundColor }}
          >
            {group.id === 'buoys' ? (
              <img
                src="https://cdn.builder.io/api/v1/image/assets%2Fbe3fca700613434a8d4f3b2920dcd7a4%2Fcdaeb2cea0e04b2d934b51e9e7338e2d?format=webp&width=800"
                alt="Buoy"
                className={`${isCompressedView ? 'w-5 h-5' : 'w-7 h-7'} object-cover`}
              />
            ) : (
              <span className={`text-white font-bold ${isCompressedView ? 'text-xs' : 'text-sm'}`}>{group.icon.letter}</span>
            )}
          </div>
          <div>
            <h3 className={`${isCompressedView ? 'text-base' : 'text-lg'} font-medium text-slate-900 dark:text-slate-100`}>
              {group.name}
            </h3>
            {!isCompressedView && (
              <div className="flex items-center gap-2 mt-1"><div className="w-3 h-3 rounded-full" style={{ backgroundColor: group.icon.backgroundColor }} /><span className="text-sm text-slate-600 dark:text-slate-300">{units.length} {units.length === 1 ? 'unit' : 'units'} active</span></div>
            )}
            {isCompressedView && (
              <span className="text-xs text-slate-600 dark:text-slate-300">
                {units.length} units
              </span>
            )}
          </div>
        </div>
      </div>

      <div className={`${isCompressedView ? 'p-3' : 'p-6'} min-w-0 overflow-x-hidden`}>
        <div className={`min-w-0 ${gridClasses}`}>
          {units
            .sort((a, b) => a.id.localeCompare(b.id))
            .map((unit) => (
              <UnitCard
                key={unit.id}
                unit={unit}
                group={group}
                dashboardConfig={dashboardConfig}
                logs={logs}
                isCompressedView={isCompressedView}
                onUnitClick={onUnitClick}
                hasActiveAlert={messageAlerts.hasActiveAlert(unit.id)}
                alertAge={messageAlerts.getAlertAge(unit.id)}
                pingStatuses={pingStatuses}
                nickname={nicknamesMap ? (nicknamesMap[unit.id] ?? null) : null}
              />
            ))}
        </div>
      </div>
    </div>
  );
});

export default function DashboardContent({
  error,
  reportedUnits,
  logs,
  dashboardConfig,
  isCompressedView,
  mobileGridCols,
  onUnitClick,
  onRetry,
  pingRefreshSignal
}: DashboardContentProps) {
  // Use message alert hook to track new messages
  const messageAlerts = useMessageAlert(reportedUnits);
  const { isConnected } = useExternalSettingsHealth();
  const [nicknamesMap, setNicknamesMap] = useState<Record<string, string>>({});

  // Poll IP ping statuses
  const [pingStatuses, setPingStatuses] = useState<Record<string, { status: 'online' | 'offline' | 'unknown'; lastChecked: string | null; latencyMs?: number | null }>>({});
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const resp = await authenticatedGet('/api/unit-ping/status', { headers: { 'X-Silent': '1' } });
        if (!resp.ok) return;
        const data = await resp.json();
        if (!cancelled && data && typeof data === 'object') {
          const simplified: Record<string, { status: 'online' | 'offline' | 'unknown'; lastChecked: string | null; latencyMs?: number | null }> = {};
          Object.entries<any>(data).forEach(([id, v]) => {
            simplified[id] = { status: v.status, lastChecked: v.lastChecked || null, latencyMs: v.latencyMs ?? null };
          });
          setPingStatuses(simplified);
        }
      } catch {}
    };
    load();
    const interval = setInterval(load, 60000);
    return () => { cancelled = true; clearInterval(interval); };
  }, []);

  // Immediate refresh when signal changes (e.g., user clicks IP Check)
  useEffect(() => {
    if (pingRefreshSignal == null) return;
    (async () => {
      try {
        const resp = await authenticatedGet('/api/unit-ping/status', { headers: { 'X-Silent': '1' } });
        if (!resp.ok) return;
        const data = await resp.json();
        const simplified: Record<string, { status: 'online' | 'offline' | 'unknown'; lastChecked: string | null; latencyMs?: number | null }> = {};
        Object.entries<any>(data).forEach(([id, v]) => {
          simplified[id] = { status: v.status, lastChecked: v.lastChecked || null, latencyMs: v.latencyMs ?? null };
        });
        setPingStatuses(simplified);
      } catch {}
    })();
  }, [pingRefreshSignal]);

  // On mount, sync shared settings (icons) from server into local cache so getUnitIcon works without async
  useEffect(() => {
    if (!isConnected) return;
    (async () => {
      try {
        const resp = await authenticatedGet('/api/external-settings');
        if (!resp.ok) return;
        const all = await resp.json();
        if (!all || typeof all !== 'object') return;
        const savedIcons = localStorage.getItem('unitIcons');
        let icons: any[] = savedIcons ? JSON.parse(savedIcons) : [];
        const byId: Record<string, any> = Object.fromEntries(icons.map(i => [i.unitId, i]));

        // Prepare nicknames map
        const savedNicknames = localStorage.getItem('unitNicknames');
        let nicknames: Array<{ unitId: string; nickname: string; lastUpdated: string }>
          = savedNicknames ? JSON.parse(savedNicknames) : [];
        const nById: Record<string, any> = Object.fromEntries(nicknames.map(n => [n.unitId, n]));

        for (const [unitId, settings] of Object.entries(all)) {
          const s: any = settings as any;
          if (s && s.unitIcon && s.unitIcon.iconDataUrl) {
            byId[unitId] = {
              unitId,
              iconDataUrl: s.unitIcon.iconDataUrl,
              fileName: s.unitIcon.fileName || `icon-${unitId}`,
              lastUpdated: s.unitIcon.lastUpdated || new Date().toISOString()
            };
          }
          if (s && Object.prototype.hasOwnProperty.call(s, 'nickname')) {
            if (s.nickname) {
              nById[unitId] = {
                unitId,
                nickname: String(s.nickname),
                lastUpdated: new Date(s.updated_at || Date.now()).toISOString()
              };
            } else {
              delete nById[unitId];
            }
          }

          // Sync geofence
          if (s && s.geofence) {
            try {
              const savedGeofences = localStorage.getItem('unitGeofences');
              let geofences: any[] = savedGeofences ? JSON.parse(savedGeofences) : [];
              geofences = geofences.filter(f => f.unitId !== unitId);
              geofences.push({ unitId, ...s.geofence, lastUpdated: s.geofence.lastUpdated || new Date().toISOString() });
              localStorage.setItem('unitGeofences', JSON.stringify(geofences));
            } catch {}
          }

          // Sync GPS override
          if (s && s.gpsOverride) {
            try {
              const savedOverrides = localStorage.getItem('unitGPSOverrides');
              let overrides: any[] = savedOverrides ? JSON.parse(savedOverrides) : [];
              overrides = overrides.filter((o: any) => o.unitId !== unitId);
              overrides.push({ unitId, ...s.gpsOverride, lastUpdated: s.gpsOverride.lastUpdated || new Date().toISOString() });
              localStorage.setItem('unitGPSOverrides', JSON.stringify(overrides));
            } catch {}
          }

          // Sync IP config
          if (s && s.ipConfig) {
            try {
              const savedIP = localStorage.getItem('unitIPConfigs');
              let ips: any[] = savedIP ? JSON.parse(savedIP) : [];
              ips = ips.filter((c: any) => c.unitId !== unitId);
              ips.push({ unitId, ...s.ipConfig, lastUpdated: s.ipConfig.lastUpdated || new Date().toISOString() });
              localStorage.setItem('unitIPConfigs', JSON.stringify(ips));
            } catch {}
          }
        }
        localStorage.setItem('unitIcons', JSON.stringify(Object.values(byId)));
        localStorage.setItem('unitNicknames', JSON.stringify(Object.values(nById)));
        setNicknamesMap(Object.fromEntries(Object.values(nById).map((n: any) => [n.unitId, n.nickname])));
      } catch (e) {
        console.warn('Failed to sync external settings:', e);
      }
    })();
  }, [isConnected]);

  // Group units dynamically based on configuration
  const allUnits = Array.from(reportedUnits.values());

  // Create unit groups based on configuration
  const unitGroups = dashboardConfig.unitGroups.map(groupConfig => {
    const unitsInGroup = allUnits.filter(unit =>
      getUnitGroup(unit.id, [groupConfig]) !== null
    );

    return {
      config: groupConfig,
      units: unitsInGroup
    };
  });

  // Reorder groups to show Buoys first, then Shore Stations, then Drifters at the bottom
  const preferredOrder: Record<string, number> = { 'buoys': 0, 'shore-stations': 1, 'drifters': 2 };
  unitGroups.sort((a, b) => {
    const aOrder = preferredOrder[a.config.id] ?? 99;
    const bOrder = preferredOrder[b.config.id] ?? 99;
    return aOrder - bOrder;
  });

  // Find ungrouped units (units that don't match any group pattern)
  const groupedUnitIds = new Set();
  unitGroups.forEach(group => {
    group.units.forEach(unit => groupedUnitIds.add(unit.id));
  });
  const ungroupedUnits = allUnits.filter(unit => !groupedUnitIds.has(unit.id));

  // Get units that are outside their geofence
  const unitsOutsideGeofence = allUnits.filter(unit => {
    return checkGeofenceStatus(unit.id, logs) === 'outside';
  });

  return (
    <>
      {error && !error.includes('cancelled') && !error.includes('Component unmounted') && (
        <div className={`mb-4 rounded-lg p-4 border flex items-center justify-between ${
          error.includes('REST API') || error.includes('Unable to connect')
            ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800'
            : 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800'
        }`}>
          <div className="flex items-center">
            <AlertCircle className={`w-5 h-5 mr-3 flex-shrink-0 ${
              error.includes('REST API') || error.includes('Unable to connect')
                ? 'text-red-600 dark:text-red-400'
                : 'text-amber-600 dark:text-amber-400'
            }`} />
            <div className={`text-sm ${
              error.includes('REST API') || error.includes('Unable to connect')
                ? 'text-red-800 dark:text-red-300'
                : 'text-amber-800 dark:text-amber-300'
            }`}>
              <div className="font-medium">{error}</div>
              {error.includes('REST API') && (
                <div className="text-xs mt-1 opacity-75">
                  Try running: <code className="bg-black/20 px-1 rounded">docker-compose up restapi</code>
                </div>
              )}
            </div>
          </div>
          {onRetry && (
            <Button
              onClick={onRetry}
              variant="outline"
              size="sm"
              className={`ml-3 flex-shrink-0 ${
                error.includes('REST API') || error.includes('Unable to connect')
                  ? 'text-red-700 dark:text-red-300 border-red-300 hover:bg-red-100 dark:hover:bg-red-900/40'
                  : 'text-amber-700 dark:text-amber-300 border-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/40'
              }`}
            >
              <RefreshCw className="w-3 h-3 mr-1" />
              Retry Now
            </Button>
          )}
        </div>
      )}

      {/* Geofence Warning Banner */}
      {unitsOutsideGeofence.length > 0 && (
        <div className="mb-4 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
          <div className="flex items-start">
            <Shield className="w-5 h-5 text-red-600 dark:text-red-400 mr-3 mt-0.5" />
            <div>
              <h3 className="text-sm font-medium text-red-800 dark:text-red-300">
                Geofence Alert: {unitsOutsideGeofence.length} Unit{unitsOutsideGeofence.length > 1 ? 's' : ''} Outside Safe Zone
              </h3>
              <div className="text-sm text-red-700 dark:text-red-400 mt-1">
                The following units have moved outside their designated safe zones:
                <div className="mt-2 flex flex-wrap gap-2">
                  {unitsOutsideGeofence.map(unit => {
                    const geofence = getUnitGeofence(unit.id);
                    const nickname = nicknamesMap[unit.id] ?? null;
                    return (
                      <span
                        key={unit.id}
                        onClick={() => onUnitClick?.(unit.id)}
                        className="inline-flex items-center px-2 py-1 bg-red-100 dark:bg-red-900/40 text-red-800 dark:text-red-300 text-xs font-medium rounded-full cursor-pointer hover:bg-red-200 dark:hover:bg-red-900/60"
                      >
                        {unit.id}
                        {nickname && ` (${nickname})`}
                        {geofence && (
                          <span className="ml-1 text-xs opacity-75">
                            {geofence.radiusYards}yd zone
                          </span>
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Dynamic Equipment Status Sections */}
      {reportedUnits.size > 0 && (
        <div className="space-y-6">
          {unitGroups
            .filter(group => group.config.enabled && group.units.length > 0)
            .map(group => (
              <UnitSection
                key={group.config.id}
                group={group.config}
                units={group.units}
                dashboardConfig={dashboardConfig}
                logs={logs}
                isCompressedView={isCompressedView}
                mobileGridCols={mobileGridCols}
                onUnitClick={onUnitClick}
                messageAlerts={messageAlerts}
                pingStatuses={pingStatuses}
                nicknamesMap={nicknamesMap}
              />
            ))}

          {/* Ungrouped Units Section */}
          {ungroupedUnits.length > 0 && (
            <UnitSection
              group={{
                id: 'ungrouped',
                name: 'Other Units',
                enabled: true,
                unitPatterns: ['*'],
                colors: {
                  background: 'bg-gray-50/50 dark:bg-gray-900/20',
                  border: '#6b7280',
                  indicator: 'bg-gray-500',
                  text: 'text-slate-600 dark:text-slate-300',
                },
                icon: {
                  letter: '?',
                  backgroundColor: '#6b7280',
                },
                fadeColors: {
                  startColor: '#6b7280',
                  endColor: '#9ca3af',
                },
              }}
              units={ungroupedUnits}
              dashboardConfig={dashboardConfig}
              logs={logs}
              isCompressedView={isCompressedView}
              mobileGridCols={mobileGridCols}
              onUnitClick={onUnitClick}
              messageAlerts={messageAlerts}
              pingStatuses={pingStatuses}
              nicknamesMap={nicknamesMap}
            />
          )}
        </div>
      )}

      {/* Summary when no equipment units */}

    </>
  );
}
