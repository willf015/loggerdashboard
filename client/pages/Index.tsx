import { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Database, RefreshCw, Settings, Cog, Map as MapIcon, Moon, Sun, X, FileText, Grid3X3, Grid2X2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useDarkModeContext } from '@/contexts/DarkModeContext';
import MapViewContent from '@/components/views/MapViewContent';
import SystemConfigContent from '@/components/views/SystemConfigContent';
import DashboardContent from '@/components/views/DashboardContent';
import { DashboardConfig, DEFAULT_DASHBOARD_CONFIG } from '@/types/dashboard-config';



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
  const navigate = useNavigate();
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [isAutoRefreshActive, setIsAutoRefreshActive] = useState(true);
  const [reportedUnits, setReportedUnits] = useState<Map<string, UnitStatus>>(new Map());
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'reconnecting' | 'error'>('connected');
  const [activeView, setActiveView] = useState<'dashboard' | 'map' | 'config'>('dashboard');
  const [currentTime, setCurrentTime] = useState(Date.now()); // For live timer updates
  const [dashboardConfig, setDashboardConfig] = useState<DashboardConfig>(DEFAULT_DASHBOARD_CONFIG);
  const [isCompressedView, setIsCompressedView] = useState(false);
  const { isDarkMode, toggleDarkMode } = useDarkModeContext();

  // Load dashboard configuration from localStorage on mount
  useEffect(() => {
    try {
      const savedConfig = localStorage.getItem('dashboardConfig');
      if (savedConfig) {
        // Clear old config and use fresh defaults to get the updated color scheme
        localStorage.removeItem('dashboardConfig');
        setDashboardConfig(DEFAULT_DASHBOARD_CONFIG);
      }
    } catch (error) {
      console.error('Error loading dashboard config:', error);
      setDashboardConfig(DEFAULT_DASHBOARD_CONFIG);
    }
  }, []);

  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const errorTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastErrorTimeRef = useRef<number>(0);
  const mountedRef = useRef<boolean>(true);

  // Ensure mountedRef is properly set on mount
  useEffect(() => {
    mountedRef.current = true;
    console.log("📱 Component mounted, starting dashboard...");
    return () => {
      mountedRef.current = false;
      console.log("📱 Component unmounting...");
    };
  }, []);

  // Fetch logs and process units
  const fetchLogs = useCallback(async () => {
    // Cancel any existing request with a proper reason
    if (controllerRef.current && !controllerRef.current.signal.aborted) {
      controllerRef.current.abort(new Error('Superseded by new request'));
    }

    setLoading(true);
    setError(null);
    setConnectionStatus('reconnecting');

    let timeoutId: NodeJS.Timeout | null = null;
    const controller = new AbortController();
    controllerRef.current = controller;

    try {
      // Add timeout to the fetch request with better error handling
      timeoutId = setTimeout(() => {
        console.log('⏰ Fetch timeout reached, aborting request...');
        if (!controller.signal.aborted) {
          controller.abort(new Error('Request timeout after 5 seconds'));
        }
      }, 5000); // 5 second timeout

      console.log("🌐 Attempting to fetch from /api/external-logs...");
      const response = await fetch("/api/external-logs", {
        signal: controller.signal,
        headers: {
          'Accept': 'application/json',
        }
      });
      console.log("✅ Fetch response received:", response.status, response.statusText);

      // Clear timeout on successful response
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }

      if (!response.ok) {
        if (response.status >= 500) {
          throw new Error(`Server error (${response.status}): The log server appears to be down. Please check that the external log server is running on port 3000.`);
        } else if (response.status === 404) {
          throw new Error(`API endpoint not found (${response.status}): The logs API endpoint may not be properly configured.`);
        } else {
          throw new Error(`Error fetching logs (${response.status}): ${response.statusText}`);
        }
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

      console.log("📊 Dashboard: Processed", allLogs.length, "logs and found", unitMap.size, "equipment units:", Array.from(unitMap.keys()));

      // Only update state if component is still mounted
      if (mountedRef.current) {
        setReportedUnits(unitMap);
        setLastUpdate(new Date());
        setConnectionStatus('connected');

        // Clear any existing errors on successful connection
        setError(null);
        if (errorTimeoutRef.current) {
          clearTimeout(errorTimeoutRef.current);
          errorTimeoutRef.current = null;
        }
      }

      // Clear controller ref on success (only if it's still the same controller)
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }

    } catch (err) {
      console.error("Error fetching logs:", err);

      // Ensure timeout is cleaned up
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }

      let errorMessage = "Unknown error occurred";

      if (err instanceof Error) {
        if (err.name === 'AbortError') {
          // Check the abort reason to provide better error messages
          const abortReason = controller.signal.reason;
          if (abortReason instanceof Error && abortReason.message.includes('timeout')) {
            // Only show timeout errors if they persist
            errorMessage = "Connection timeout: The log server is taking too long to respond.";
          } else if (abortReason instanceof Error && (abortReason.message.includes('Superseded') || abortReason.message.includes('Component unmounted'))) {
            // Don't show error for superseded requests or component unmounting
            if (mountedRef.current) {
              setConnectionStatus('reconnecting');
            }
            return;
          } else {
            // Don't show generic abort errors - these are usually transient
            if (mountedRef.current) {
              setConnectionStatus('reconnecting');
            }
            return;
          }
        } else if (err.message.includes('Failed to fetch')) {
          errorMessage = "Connection failed: Unable to reach the log server.";
        } else {
          errorMessage = err.message;
        }
      }

      // Only set error state for persistent issues, not transient ones
      if (errorMessage && !errorMessage.includes('cancelled') && mountedRef.current) {
        // Debounce errors to prevent rapid state changes
        const now = Date.now();
        if (now - lastErrorTimeRef.current > 10000) { // Only show new errors if 10+ seconds since last
          setError(errorMessage);
          setConnectionStatus('error');
          lastErrorTimeRef.current = now;

          // Auto-clear error after 30 seconds to prevent permanent error state
          if (errorTimeoutRef.current) {
            clearTimeout(errorTimeoutRef.current);
          }
          errorTimeoutRef.current = setTimeout(() => {
            if (mountedRef.current) {
              setError(null);
              setConnectionStatus('reconnecting');
            }
          }, 30000);
        } else {
          setConnectionStatus('reconnecting');
        }
      } else if (mountedRef.current) {
        setConnectionStatus('reconnecting');
      }

      // Clear controller ref on error (only if it's still the same controller)
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    } finally {
      if (mountedRef.current) {
        setLoading(false);
      }

      // Final cleanup
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    }
  }, []);

  // Auto-refresh functionality
  const toggleAutoRefresh = () => {
    if (!mountedRef.current) return;
    setIsAutoRefreshActive(!isAutoRefreshActive);
  };

  // Handle unit click to navigate to unit detail page
  const handleUnitClick = (unitId: string) => {
    console.log('🖱️ Unit clicked:', unitId, '- navigating to detail page');
    navigate(`/unit/${unitId}`);
  };


  // Manual retry function
  const retryConnection = () => {
    if (!mountedRef.current) return;
    console.log('🔄 Manually retrying connection...');
    setError(null);
    fetchLogs();
  };

  // Initial load
  useEffect(() => {
    fetchLogs();
  }, []);

  // Auto-refresh setup (separate from initial load to prevent re-renders)
  useEffect(() => {
    if (isAutoRefreshActive) {
      // Use a consistent interval to prevent excessive re-renders
      intervalRef.current = setInterval(fetchLogs, 60000); // 1 minute
    } else {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isAutoRefreshActive]); // Only depend on auto-refresh state, not connection status

  // Component cleanup
  useEffect(() => {
    return () => {
      mountedRef.current = false;
      // Clear error timeout
      if (errorTimeoutRef.current) {
        clearTimeout(errorTimeoutRef.current);
        errorTimeoutRef.current = null;
      }
      // Cancel any ongoing fetch request on cleanup
      if (controllerRef.current && !controllerRef.current.signal.aborted) {
        controllerRef.current.abort(new Error('Component unmounted'));
        controllerRef.current = null;
      }
    };
  }, []);

  // Timer for live "time since" updates
  useEffect(() => {
    timerRef.current = setInterval(() => {
      if (mountedRef.current) {
        setCurrentTime(Date.now());
      }
    }, 1000); // Update every second

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, []);

  // Load dashboard configuration from localStorage
  useEffect(() => {
    const savedConfig = localStorage.getItem('dashboardConfig');
    if (savedConfig) {
      try {
        const parsedConfig = JSON.parse(savedConfig);
        // Merge with defaults to ensure all properties exist
        setDashboardConfig({
          ...DEFAULT_DASHBOARD_CONFIG,
          ...parsedConfig,
          unitGroups: parsedConfig.unitGroups || DEFAULT_DASHBOARD_CONFIG.unitGroups,
          globalFadeSettings: {
            ...DEFAULT_DASHBOARD_CONFIG.globalFadeSettings,
            ...parsedConfig.globalFadeSettings
          }
        });
      } catch (error) {
        console.error('Failed to parse dashboard config from localStorage:', error);
      }
    }
  }, []);

  // Save dashboard configuration to localStorage when it changes
  useEffect(() => {
    localStorage.setItem('dashboardConfig', JSON.stringify(dashboardConfig));
  }, [dashboardConfig]);


  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/30 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 flex">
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

            <button
              onClick={() => navigate('/all-logs')}
              className="relative group/item w-full"
            >
              <div className="flex items-center space-x-3 p-3 rounded-lg text-sm font-medium transition-colors justify-center group-hover:justify-start text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100">
                <FileText className="w-5 h-5 flex-shrink-0" />
                <span className="opacity-0 group-hover:opacity-100 transition-opacity duration-300 whitespace-nowrap overflow-hidden">All Logs</span>
              </div>
              <div className="absolute left-full top-0 ml-2 px-2 py-1 bg-gray-800 dark:bg-gray-900 text-white text-xs rounded opacity-0 group-hover/item:opacity-0 group/item:hover:opacity-100 group-hover:opacity-0 pointer-events-none z-50 transition-opacity whitespace-nowrap">
                All Logs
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

            {/* Compressed View Toggle (only show on dashboard) */}
            {activeView === 'dashboard' && (
              <Button
                onClick={() => setIsCompressedView(!isCompressedView)}
                variant={isCompressedView ? "default" : "outline"}
                size="sm"
                className="flex items-center space-x-2"
              >
                {isCompressedView ? <Grid2X2 className="w-4 h-4" /> : <Grid3X3 className="w-4 h-4" />}
                <span>{isCompressedView ? 'Compact' : 'Detailed'}</span>
              </Button>
            )}

            {/* Settings */}
            <Button
              onClick={() => navigate('/settings')}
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
        <div className="flex-1 p-6 overflow-y-auto bg-gradient-to-b from-transparent to-white/20 dark:to-slate-900/20">
          {/* Dashboard View */}
          {activeView === 'dashboard' && (
            <DashboardContent
              error={error}
              reportedUnits={reportedUnits}
              logs={logs}
              currentTime={currentTime}
              dashboardConfig={dashboardConfig}
              isCompressedView={isCompressedView}
              onUnitClick={handleUnitClick}
              onRetry={retryConnection}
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


    </div>
  );
}
