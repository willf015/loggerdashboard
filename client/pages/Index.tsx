import { useEffect, useState, useCallback, useRef } from "react";
import { AlertCircle, Database, RefreshCw, Settings, Cog, Map as MapIcon, Moon, Sun, X, TrendingUp, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useDarkModeContext } from '@/contexts/DarkModeContext';
import MapViewContent from '@/components/views/MapViewContent';
import SystemConfigContent from '@/components/views/SystemConfigContent';
import DashboardContent from '@/components/views/DashboardContent';

// Fix for default markers in react-leaflet
if (typeof window !== 'undefined') {
  delete (L.Icon.Default.prototype as any)._getIconUrl;
  L.Icon.Default.mergeOptions({
    iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
  });
}


interface LogEntry {
  time: string;
  server_received_at?: string; // Added by Flask server
  origin?: {
    id: string;
  };
  msg?: {
    type_: string;
    [key: string]: any;
  };
}

interface UnitStatus {
  id: string;
  lastMessageTime: string; // Original device time
  lastServerTime: string;  // Flask server received time (more reliable)
  messageCount: number;
  lastMessageType: string;
  type: 'drifter' | 'buoy' | 'shore-station';
}

// Helper functions for unit classification
const getUnitType = (unitId: string): 'drifter' | 'buoy' | 'shore-station' | null => {
  if (unitId.startsWith('1-')) return 'drifter';
  if (unitId.startsWith('2-')) return 'buoy';
  if (unitId.startsWith('3-')) return 'shore-station';
  return null; // Non-equipment units (cloud_server, server_star, etc.)
};

// Check if a unit should be displayed in the equipment status
const isEquipmentUnit = (unitId: string): boolean => {
  return getUnitType(unitId) !== null;
};

// Format time since last message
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


export default function Index() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [isAutoRefreshActive, setIsAutoRefreshActive] = useState(true);
  const [reportedUnits, setReportedUnits] = useState<Map<string, UnitStatus>>(new Map());
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'reconnecting' | 'error'>('connected');
  const [showSettings, setShowSettings] = useState(false);
  const [activeView, setActiveView] = useState<'dashboard' | 'map' | 'config'>('dashboard');
  const [currentTime, setCurrentTime] = useState(Date.now()); // For live timer updates
  const [selectedUnit, setSelectedUnit] = useState<string | null>(null); // Selected unit for logs
  const { isDarkMode, toggleDarkMode } = useDarkModeContext();

  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Fetch logs and process units
  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/external-logs");

      if (!response.ok) {
        throw new Error(`Error fetching logs: ${response.status} ${response.statusText}`);
      }

      const data = await response.json();
      const allLogs = Array.isArray(data) ? data : [];
      setLogs(allLogs);

      // Process units (only equipment units)
      const unitMap = new Map<string, UnitStatus>();
      const unitMessageCounts = new Map<string, number>();

      // First pass: count all messages per unit
      allLogs.forEach(log => {
        if (log.origin?.id && isEquipmentUnit(log.origin.id)) {
          const unitId = log.origin.id;
          unitMessageCounts.set(unitId, (unitMessageCounts.get(unitId) || 0) + 1);
        }
      });

      // Second pass: find latest message per unit
      allLogs.forEach(log => {
        if (log.origin?.id && isEquipmentUnit(log.origin.id)) {
          const unitId = log.origin.id;
          const unitType = getUnitType(unitId);
          const existing = unitMap.get(unitId);

          // Use server_received_at time if available, fallback to device time
          const serverTime = log.server_received_at || log.time;
          const deviceTime = log.time;

          // Compare using server time for more reliable ordering
          const isNewer = !existing || new Date(serverTime) > new Date(existing.lastServerTime);

          if (unitType && isNewer) {
            unitMap.set(unitId, {
              id: unitId,
              lastMessageTime: deviceTime,
              lastServerTime: serverTime,
              messageCount: unitMessageCounts.get(unitId) || 1,
              lastMessageType: log.msg?.type_ || 'Unknown',
              type: unitType
            });
          }
        }
      });

      setReportedUnits(unitMap);
      setLastUpdate(new Date());
      setConnectionStatus('connected');

    } catch (err) {
      console.error("Error fetching logs:", err);
      setError(err instanceof Error ? err.message : "Unknown error occurred");
      setConnectionStatus('error');
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-refresh functionality
  const toggleAutoRefresh = () => {
    setIsAutoRefreshActive(!isAutoRefreshActive);
  };

  // Handle unit click to show logs
  const handleUnitClick = (unitId: string) => {
    setSelectedUnit(unitId);
  };

  // Get logs for selected unit
  const getUnitLogs = (unitId: string) => {
    const unitLogs = logs.filter(log => log.origin?.id === unitId);
    // Sort by server time (more reliable) or device time, newest first
    return unitLogs.sort((a, b) => {
      const timeA = new Date(a.server_received_at || a.time).getTime();
      const timeB = new Date(b.server_received_at || b.time).getTime();
      return timeB - timeA; // Newest first
    }).slice(0, 200); // Show up to 200 messages
  };

  // Get message types for a unit
  const getUnitMessageTypes = (unitId: string) => {
    const unitLogs = getUnitLogs(unitId);
    const types = [...new Set(unitLogs.map(log => log.msg?.type_).filter(Boolean))];
    return types.sort();
  };

  // Get messages by type for a unit
  const getUnitMessagesByType = (unitId: string, messageType: string) => {
    return getUnitLogs(unitId).filter(log => log.msg?.type_ === messageType);
  };

  // Process voltage data for charting
  const getVoltageData = (unitId: string) => {
    const voltageMessages = getUnitMessagesByType(unitId, 'VoltageMessage');
    return voltageMessages.map(log => ({
      time: new Date(log.server_received_at || log.time).toLocaleString(),
      timestamp: new Date(log.server_received_at || log.time).getTime(),
      voltage: parseFloat(log.msg?.voltage || '0'),
      battery_voltage: parseFloat(log.msg?.battery_voltage || '0'),
      raw: log.msg
    })).sort((a, b) => a.timestamp - b.timestamp);
  };

  // Process GPS data for mapping
  const getGPSData = (unitId: string) => {
    const gpsMessages = getUnitMessagesByType(unitId, 'GpsMessage');
    return gpsMessages.map(log => ({
      time: new Date(log.server_received_at || log.time).toLocaleString(),
      timestamp: new Date(log.server_received_at || log.time).getTime(),
      latitude: parseFloat(log.msg?.latitude || '0'),
      longitude: parseFloat(log.msg?.longitude || '0'),
      altitude: parseFloat(log.msg?.altitude || '0'),
      satellites: parseInt(log.msg?.satellites || '0'),
      accuracy: parseFloat(log.msg?.accuracy || '0'),
      raw: log.msg
    })).filter(point => point.latitude !== 0 && point.longitude !== 0)
      .sort((a, b) => a.timestamp - b.timestamp);
  };

  // Initial load and auto-refresh setup
  useEffect(() => {
    fetchLogs();

    if (isAutoRefreshActive) {
      intervalRef.current = setInterval(fetchLogs, 5000);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [fetchLogs, isAutoRefreshActive]);

  // Timer for live "time since" updates
  useEffect(() => {
    timerRef.current = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000); // Update every second

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);


  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800 flex">
      {/* Left Sidebar */}
      <div className="w-16 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm border-r border-slate-200/60 dark:border-slate-700/60 flex flex-col hover:w-64 transition-all duration-300 group">
        {/* Sidebar Header */}
        <div className="p-4 border-b border-slate-200/60 dark:border-slate-700/60">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center flex-shrink-0">
              <Database className="w-5 h-5 text-white" />
            </div>
            <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 overflow-hidden">
              <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">TIDE Dashboard</h1>
              <p className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Real-time monitoring</p>
            </div>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-2">
          <div className="space-y-2">
            <button 
              onClick={() => setActiveView('dashboard')}
              className="relative group/item w-full"
            >
              <div className={`flex items-center space-x-3 p-3 rounded-lg text-sm font-medium transition-colors justify-center group-hover:justify-start ${
                activeView === 'dashboard' 
                  ? 'bg-blue-50 dark:bg-blue-900 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-700' 
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
              }`}>
                <Database className="w-5 h-5 flex-shrink-0" />
                <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 whitespace-nowrap overflow-hidden">Dashboard</span>
              </div>
              <div className="absolute left-full top-0 ml-2 px-2 py-1 bg-gray-800 dark:bg-gray-900 text-white text-xs rounded opacity-0 group-hover/item:opacity-0 group/item:hover:opacity-100 group-hover:opacity-0 pointer-events-none z-50 transition-opacity whitespace-nowrap">
                Dashboard
              </div>
            </button>

            <button 
              onClick={() => setActiveView('map')}
              className="relative group/item w-full"
            >
              <div className={`flex items-center space-x-3 p-3 rounded-lg text-sm font-medium transition-colors justify-center group-hover:justify-start ${
                activeView === 'map' 
                  ? 'bg-blue-50 dark:bg-blue-900 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-700' 
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
              }`}>
                <MapIcon className="w-5 h-5 flex-shrink-0" />
                <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 whitespace-nowrap overflow-hidden">Map View</span>
              </div>
              <div className="absolute left-full top-0 ml-2 px-2 py-1 bg-gray-800 dark:bg-gray-900 text-white text-xs rounded opacity-0 group-hover/item:opacity-0 group/item:hover:opacity-100 group-hover:opacity-0 pointer-events-none z-50 transition-opacity whitespace-nowrap">
                Map View
              </div>
            </button>

            <button 
              onClick={() => setActiveView('config')}
              className="relative group/item w-full"
            >
              <div className={`flex items-center space-x-3 p-3 rounded-lg text-sm font-medium transition-colors justify-center group-hover:justify-start ${
                activeView === 'config' 
                  ? 'bg-blue-50 dark:bg-blue-900 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-700' 
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
              }`}>
                <Cog className="w-5 h-5 flex-shrink-0" />
                <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 whitespace-nowrap overflow-hidden">System Config</span>
              </div>
              <div className="absolute left-full top-0 ml-2 px-2 py-1 bg-gray-800 dark:bg-gray-900 text-white text-xs rounded opacity-0 group-hover/item:opacity-0 group/item:hover:opacity-100 group-hover:opacity-0 pointer-events-none z-50 transition-opacity whitespace-nowrap">
                System Config
              </div>
            </button>
          </div>
        </nav>

        {/* Sidebar Footer - Connection Status */}
        <div className="p-2 border-t border-slate-200/60 dark:border-slate-700/60">
          <div className="relative group/status">
            <div className="flex items-center justify-center group-hover:justify-start space-x-2 p-2">
              <div className={`w-3 h-3 rounded-full flex-shrink-0 ${
                connectionStatus === 'connected' ? 'bg-green-500' :
                connectionStatus === 'reconnecting' ? 'bg-yellow-500 animate-pulse' :
                'bg-red-500'
              }`}></div>
              <div className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 overflow-hidden">
                <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {connectionStatus === 'connected' ? 'Connected' :
                   connectionStatus === 'reconnecting' ? 'Reconnecting...' :
                   'Connection Error'}
                </span>
                {lastUpdate && (
                  <div className="text-xs text-slate-400">
                    {lastUpdate.toLocaleTimeString()}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col">
        {/* Top Header */}
        <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm border-b border-slate-200/60 dark:border-slate-700/60 px-6 py-4">
          <div className="flex items-center justify-end space-x-4">
            {/* Auto-refresh indicator */}
            <div className="flex items-center space-x-2">
              <div className={`w-2 h-2 rounded-full ${isAutoRefreshActive ? 'bg-green-500 animate-pulse' : 'bg-gray-400'}`}></div>
              <RefreshCw className={`w-4 h-4 text-slate-400 ${loading ? 'animate-spin' : ''}`} />
              <Button
                onClick={toggleAutoRefresh}
                variant="ghost"
                size="sm"
                className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              >
                Auto-refresh: 5s {isAutoRefreshActive ? '(Active)' : '(Paused)'}
              </Button>
            </div>

            {/* Settings */}
            <Button
              onClick={() => setShowSettings(true)}
              variant="outline"
              size="sm"
              className="flex items-center space-x-2"
            >
              <Settings className="w-4 h-4" />
              <span>Settings</span>
            </Button>
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 p-6 overflow-y-auto">
          {/* Dashboard View */}
          {activeView === 'dashboard' && (
            <DashboardContent
              error={error}
              reportedUnits={reportedUnits}
              logs={logs}
              currentTime={currentTime}
              onUnitClick={handleUnitClick}
            />
          )}

          {/* Map View */}
          {activeView === 'map' && (
            <MapViewContent />
          )}

          {/* System Config View */}
          {activeView === 'config' && (
            <SystemConfigContent />
          )}
        </div>
      </div>

      {/* Unit Logs Modal */}
      {selectedUnit && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-800 rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-600 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                  selectedUnit.startsWith('1-') ? 'bg-green-600' :
                  selectedUnit.startsWith('2-') ? 'bg-blue-600' : 'bg-purple-600'
                }`}>
                  <span className="text-white font-bold text-sm">
                    {selectedUnit.startsWith('1-') ? 'D' : selectedUnit.startsWith('2-') ? 'B' : 'S'}
                  </span>
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                    {selectedUnit.startsWith('1-') ? 'Drifter' : selectedUnit.startsWith('2-') ? 'Buoy' : 'Shore Station'} {selectedUnit}
                  </h2>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {getUnitLogs(selectedUnit).length} messages available in buffer
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-500">
                    Counted: {reportedUnits.get(selectedUnit)?.messageCount || 0} total messages received
                  </p>
                </div>
              </div>
              <Button
                onClick={() => setSelectedUnit(null)}
                variant="ghost"
                size="sm"
                className="text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-hidden">
              <Tabs defaultValue={getUnitMessageTypes(selectedUnit)[0] || 'logs'} className="h-full flex flex-col">
                <div className="px-6 pt-4 pb-2 border-b border-slate-200 dark:border-slate-600">
                  <TabsList className="grid w-full grid-cols-auto">
                    {getUnitMessageTypes(selectedUnit).map(type => {
                      const icon = type === 'VoltageMessage' ? <TrendingUp className="w-4 h-4" /> :
                                   type === 'GpsMessage' ? <MapPin className="w-4 h-4" /> :
                                   <Database className="w-4 h-4" />;
                      const label = type === 'VoltageMessage' ? 'Voltage' :
                                   type === 'GpsMessage' ? 'GPS' :
                                   type.replace('Message', '');

                      return (
                        <TabsTrigger key={type} value={type} className="flex items-center space-x-2">
                          {icon}
                          <span>{label}</span>
                          <span className="text-xs bg-slate-200 dark:bg-slate-600 px-1.5 py-0.5 rounded-full">
                            {getUnitMessagesByType(selectedUnit, type).length}
                          </span>
                        </TabsTrigger>
                      );
                    })}
                    <TabsTrigger value="logs" className="flex items-center space-x-2">
                      <Database className="w-4 h-4" />
                      <span>All Logs</span>
                    </TabsTrigger>
                  </TabsList>
                </div>

                <div className="flex-1 overflow-hidden">
                  {/* Voltage Chart Tab */}
                  <TabsContent value="VoltageMessage" className="h-full p-6 m-0">
                    {(() => {
                      const voltageData = getVoltageData(selectedUnit);
                      return voltageData.length > 0 ? (
                        <div className="h-full flex flex-col">
                          <div className="mb-4">
                            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Voltage History</h3>
                            <p className="text-sm text-slate-600 dark:text-slate-400">
                              {voltageData.length} voltage readings
                            </p>
                          </div>
                          <div className="flex-1" style={{ minHeight: '400px' }}>
                            <ResponsiveContainer width="100%" height="100%">
                              <LineChart data={voltageData}>
                                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                <XAxis
                                  dataKey="time"
                                  stroke="#64748b"
                                  fontSize={12}
                                  angle={-45}
                                  textAnchor="end"
                                  height={80}
                                />
                                <YAxis stroke="#64748b" fontSize={12} />
                                <Tooltip
                                  contentStyle={{
                                    backgroundColor: 'rgba(255, 255, 255, 0.95)',
                                    border: '1px solid #e2e8f0',
                                    borderRadius: '8px'
                                  }}
                                />
                                <Line
                                  type="monotone"
                                  dataKey="voltage"
                                  stroke="#3b82f6"
                                  strokeWidth={2}
                                  dot={{ fill: '#3b82f6', strokeWidth: 2, r: 4 }}
                                  name="System Voltage (V)"
                                />
                                <Line
                                  type="monotone"
                                  dataKey="battery_voltage"
                                  stroke="#f59e0b"
                                  strokeWidth={2}
                                  dot={{ fill: '#f59e0b', strokeWidth: 2, r: 4 }}
                                  name="Battery Voltage (V)"
                                />
                              </LineChart>
                            </ResponsiveContainer>
                          </div>
                        </div>
                      ) : (
                        <div className="h-full flex items-center justify-center">
                          <div className="text-center text-slate-500 dark:text-slate-400">
                            <TrendingUp className="w-12 h-12 mx-auto mb-4 opacity-50" />
                            <h3 className="text-lg font-medium mb-2">No Voltage Data</h3>
                            <p className="text-sm">No voltage readings available for {selectedUnit}</p>
                          </div>
                        </div>
                      );
                    })()}
                  </TabsContent>

                  {/* GPS Map Tab */}
                  <TabsContent value="GpsMessage" className="h-full p-6 m-0">
                    {(() => {
                      const gpsData = getGPSData(selectedUnit);
                      return gpsData.length > 0 ? (
                        <div className="h-full flex flex-col">
                          <div className="mb-4">
                            <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">GPS Track</h3>
                            <p className="text-sm text-slate-600 dark:text-slate-400">
                              {gpsData.length} GPS points • Latest: {gpsData[gpsData.length - 1]?.time}
                            </p>
                          </div>
                          <div className="flex-1 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-600" style={{ minHeight: '400px' }}>
                            <MapContainer
                              center={[gpsData[gpsData.length - 1]?.latitude || 32.7767, gpsData[gpsData.length - 1]?.longitude || -79.9311]}
                              zoom={13}
                              className="h-full w-full"
                            >
                              <TileLayer
                                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                              />

                              {/* GPS track line */}
                              {gpsData.length > 1 && (
                                <Polyline
                                  positions={gpsData.map(point => [point.latitude, point.longitude])}
                                  color="#3b82f6"
                                  weight={3}
                                  opacity={0.7}
                                />
                              )}

                              {/* Latest position marker */}
                              {gpsData.length > 0 && (
                                <Marker
                                  position={[gpsData[gpsData.length - 1].latitude, gpsData[gpsData.length - 1].longitude]}
                                >
                                  <Popup>
                                    <div className="text-sm">
                                      <div className="font-semibold">{selectedUnit} - Latest Position</div>
                                      <div>Lat: {gpsData[gpsData.length - 1].latitude.toFixed(6)}</div>
                                      <div>Lng: {gpsData[gpsData.length - 1].longitude.toFixed(6)}</div>
                                      <div>Alt: {gpsData[gpsData.length - 1].altitude}m</div>
                                      <div>Sats: {gpsData[gpsData.length - 1].satellites}</div>
                                      <div>Time: {gpsData[gpsData.length - 1].time}</div>
                                    </div>
                                  </Popup>
                                </Marker>
                              )}
                            </MapContainer>
                          </div>
                        </div>
                      ) : (
                        <div className="h-full flex items-center justify-center">
                          <div className="text-center text-slate-500 dark:text-slate-400">
                            <MapPin className="w-12 h-12 mx-auto mb-4 opacity-50" />
                            <h3 className="text-lg font-medium mb-2">No GPS Data</h3>
                            <p className="text-sm">No GPS coordinates available for {selectedUnit}</p>
                          </div>
                        </div>
                      );
                    })()}
                  </TabsContent>

                  {/* All Logs Tab */}
                  <TabsContent value="logs" className="h-full overflow-y-auto p-6 m-0">
                    <div className="space-y-3">
                      {getUnitLogs(selectedUnit).length > 0 ? (
                        getUnitLogs(selectedUnit).map((log, index) => (
                          <div key={index} className="bg-slate-50 dark:bg-slate-700 rounded-lg p-4 border border-slate-200 dark:border-slate-600">
                            <div className="flex items-start justify-between mb-2">
                              <div className="flex items-center space-x-2">
                                <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200">
                                  {log.msg?.type_ || 'Unknown'}
                                </span>
                                <span className="text-xs text-slate-500 dark:text-slate-400">
                                  {formatTimeSince(log.server_received_at || log.time)}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                {new Date(log.server_received_at || log.time).toLocaleString()}
                              </div>
                            </div>

                            <div className="text-sm text-slate-700 dark:text-slate-300">
                              <pre className="whitespace-pre-wrap font-mono text-xs bg-white dark:bg-slate-800 p-3 rounded border overflow-x-auto">
                                {JSON.stringify(log.msg, null, 2)}
                              </pre>
                            </div>

                            {log.server_received_at && log.time !== log.server_received_at && (
                              <div className="mt-2 text-xs text-amber-600 dark:text-amber-400">
                                Device time: {new Date(log.time).toLocaleString()}
                              </div>
                            )}
                          </div>
                        ))
                      ) : (
                        <div className="text-center py-8 text-slate-500 dark:text-slate-400">
                          <AlertCircle className="w-12 h-12 mx-auto mb-4 opacity-50" />
                          <h3 className="text-lg font-medium mb-2">No Messages Found</h3>
                          <p className="text-sm">No logs available for {selectedUnit}</p>
                        </div>
                      )}
                    </div>
                  </TabsContent>

                  {/* Dynamic tabs for other message types */}
                  {getUnitMessageTypes(selectedUnit).filter(type => !['VoltageMessage', 'GpsMessage'].includes(type)).map(type => (
                    <TabsContent key={type} value={type} className="h-full overflow-y-auto p-6 m-0">
                      <div className="space-y-3">
                        <div className="mb-4">
                          <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                            {type.replace('Message', '')} Messages
                          </h3>
                          <p className="text-sm text-slate-600 dark:text-slate-400">
                            {getUnitMessagesByType(selectedUnit, type).length} messages
                          </p>
                        </div>

                        {getUnitMessagesByType(selectedUnit, type).map((log, index) => (
                          <div key={index} className="bg-slate-50 dark:bg-slate-700 rounded-lg p-4 border border-slate-200 dark:border-slate-600">
                            <div className="flex items-start justify-between mb-2">
                              <span className="text-xs text-slate-500 dark:text-slate-400">
                                {formatTimeSince(log.server_received_at || log.time)}
                              </span>
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                {new Date(log.server_received_at || log.time).toLocaleString()}
                              </div>
                            </div>

                            <div className="text-sm text-slate-700 dark:text-slate-300">
                              <pre className="whitespace-pre-wrap font-mono text-xs bg-white dark:bg-slate-800 p-3 rounded border overflow-x-auto">
                                {JSON.stringify(log.msg, null, 2)}
                              </pre>
                            </div>
                          </div>
                        ))}
                      </div>
                    </TabsContent>
                  ))}
                </div>
              </Tabs>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700">
              <div className="flex justify-between items-center">
                <div className="text-sm text-slate-600 dark:text-slate-400">
                  Showing {getUnitLogs(selectedUnit).length} of {reportedUnits.get(selectedUnit)?.messageCount || 0} total messages
                  {getUnitLogs(selectedUnit).length < (reportedUnits.get(selectedUnit)?.messageCount || 0) && (
                    <span className="text-amber-600 dark:text-amber-400 ml-2">
                      (Some messages may have been rotated out of server buffer)
                    </span>
                  )}
                </div>
                <Button
                  onClick={() => setSelectedUnit(null)}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Close
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-slate-800 rounded-xl shadow-2xl max-w-md w-full max-h-[90vh] overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-600 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <Settings className="w-6 h-6 text-blue-500" />
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Dashboard Settings</h2>
              </div>
              <Button
                onClick={() => setShowSettings(false)}
                variant="ghost"
                size="sm"
                className="text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-6">
              <div className="space-y-6">
                {/* Night Mode Toggle */}
                <div className="bg-slate-50 dark:bg-slate-700 rounded-lg p-4 border border-slate-200 dark:border-slate-600">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center space-x-3">
                      {isDarkMode ? (
                        <Moon className="w-5 h-5 text-blue-500" />
                      ) : (
                        <Sun className="w-5 h-5 text-amber-500" />
                      )}
                      <div>
                        <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                          {isDarkMode ? 'Night Mode' : 'Day Mode'}
                        </h3>
                        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
                          {isDarkMode 
                            ? 'Dark theme is enabled for reduced eye strain'
                            : 'Light theme is enabled for better visibility'
                          }
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center">
                      <button
                        onClick={toggleDarkMode}
                        className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 ${
                          isDarkMode ? 'bg-blue-600' : 'bg-slate-300'
                        }`}
                        role="switch"
                        aria-checked={isDarkMode}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                            isDarkMode ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700">
              <div className="flex justify-end">
                <Button
                  onClick={() => setShowSettings(false)}
                  className="bg-blue-600 hover:bg-blue-700 text-white"
                >
                  Done
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
