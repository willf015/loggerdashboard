import React, { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Database, RefreshCw, Settings, Cog, Map as MapIcon, Moon, Sun, X, FileText, Grid3X3, Network, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import MenuButton from '@/components/ui/MenuButton';
import { GlobalSearch } from '@/components/ui/GlobalSearch';
import { useDarkModeContext } from '@/contexts/DarkModeContext';
import { UserMenu } from '@/components/auth/UserMenu';
import { authenticatedPost } from '@/lib/api';
import SystemConfigContent from '@/components/views/SystemConfigContent';
import DashboardContent from '@/components/views/DashboardContent';
import MapViewContent from '@/components/views/MapViewContent';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
import { DashboardConfig, DEFAULT_DASHBOARD_CONFIG } from '@/types/dashboard-config';
import { useMessageCounter } from '@/hooks/useMessageCounter';

interface UnitStatus {
  id: string;
  lastMessageTime: string;
  lastServerTime: string;
  messageCount: number;
  lastMessageType: string;
  type: 'drifter' | 'buoy' | 'shore-station';
}

// Helper functions for unit classification
const getUnitType = (unitId: string): 'drifter' | 'buoy' | 'shore-station' | null => {
  // Legacy format: numeric prefix
  if (unitId.startsWith('1-')) return 'drifter';
  if (unitId.startsWith('2-')) return 'buoy';
  if (unitId.startsWith('3-')) return 'shore-station';

  // New format: infer from unit ID name
  if (unitId.toLowerCase().includes('drifter')) return 'drifter';
  if (unitId.toLowerCase().includes('shore') || unitId.toLowerCase().includes('station')) return 'shore-station';
  return 'buoy';
};

// Check if a unit should be displayed in the equipment status
const isEquipmentUnit = (unitId: string): boolean => {
  const systemComponents = ['cloud_server', 'server_star', 'local_server', 'backend', 'database'];
  const isSystemComponent = systemComponents.some(comp =>
    unitId.toLowerCase().includes(comp)
  );
  return !isSystemComponent && unitId && unitId.length > 0;
};

export default function Index() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [isAutoRefreshActive, setIsAutoRefreshActive] = useState(true);
  const [reportedUnits, setReportedUnits] = useState<Map<string, UnitStatus>>(new Map());
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'reconnecting' | 'error'>('connected');
  const [connectProgress, setConnectProgress] = useState(0);
  const [showConnectProgress, setShowConnectProgress] = useState(false);
  const connectTimerRef = useRef<number | null>(null);
  const [activeView, setActiveView] = useState<'dashboard' | 'map' | 'config' | 'users'>('dashboard');
  const [dashboardConfig, setDashboardConfig] = useState<DashboardConfig>(DEFAULT_DASHBOARD_CONFIG);
  const [isCompressedView, setIsCompressedView] = useState<boolean>(() => (typeof window !== 'undefined' && window.innerWidth < 768) ? true : false);
  const [mobileGridCols, setMobileGridCols] = useState<number>(() => (typeof window !== 'undefined' && window.innerWidth < 768) ? 2 : 1);
  const { isDarkMode, toggleDarkMode } = useDarkModeContext();

  // Use message counter for real-time message counts from dashboard-socket (WebSocket)
  const messageCounter = useMessageCounter(true);
  const previousCountersRef = useRef<Map<string, any>>(new Map());

  // Build dashboard from WebSocket message counter (primary source of truth for units)
  useEffect(() => {
    if (messageCounter.counters.size === 0) {
      console.log('⏳ [Dashboard] No units from WebSocket yet, waiting for messages...');
      return;
    }

    // Check if anything actually changed to avoid unnecessary renders
    const previousCounters = previousCountersRef.current;
    let hasChanges = messageCounter.counters.size !== previousCounters.size;

    if (!hasChanges) {
      for (const [unitId, counter] of messageCounter.counters.entries()) {
        const oldCounter = previousCounters.get(unitId);
        if (!oldCounter || counter.messageTime !== oldCounter.messageTime || counter.count !== oldCounter.count) {
          hasChanges = true;
          break;
        }
      }
    }

    if (!hasChanges) return;

    // Create units from message counter (websocket data)
    const unitMap = new Map<string, UnitStatus>();

    messageCounter.counters.forEach((counter, unitId) => {
      if (isEquipmentUnit(unitId)) {
        unitMap.set(unitId, {
          id: unitId,
          lastMessageTime: counter.messageTime,
          lastServerTime: counter.messageTime,
          messageCount: 0,
          lastMessageType: 'WebSocketMessage',
          type: getUnitType(unitId) || 'buoy',
        });
      }
    });

    // Update state with websocket units
    setReportedUnits(unitMap);
    setLastUpdate(new Date());
    setConnectionStatus('connected');
    setError(null);
    setLoading(false);
    previousCountersRef.current = new Map(messageCounter.counters);

    console.log(`✅ [Dashboard] Updated with ${unitMap.size} units from WebSocket`);
  }, [messageCounter.lastUpdate]);

  // Ensure compact view is enabled automatically on mobile and react to resizes
  useEffect(() => {
    const applyResponsiveCompact = () => {
      if (typeof window === 'undefined') return;
      const isMobile = window.innerWidth < 768;
      if (isMobile) {
        setIsCompressedView(true);
        setMobileGridCols(2);
      }
    };

    applyResponsiveCompact();

    const handleResize = () => {
      if (window.innerWidth < 768) {
        setIsCompressedView(true);
        setMobileGridCols(2);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const { user } = useAuth();
  const isAdmin = user?.username === 'tide' || user?.username === 'admin';
  const { toast } = useToast();

  // Load dashboard configuration from localStorage on mount
  useEffect(() => {
    try {
      const savedConfig = localStorage.getItem('dashboardConfig');
      if (savedConfig) {
        localStorage.removeItem('dashboardConfig');
        setDashboardConfig(DEFAULT_DASHBOARD_CONFIG);
      }
    } catch (error) {
      console.error('Error loading dashboard config:', error);
      setDashboardConfig(DEFAULT_DASHBOARD_CONFIG);
    }
  }, []);

  const mountedRef = useRef<boolean>(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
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
  };

  // Drive a visual progress bar while connecting
  useEffect(() => {
    if (connectionStatus === 'reconnecting') {
      setShowConnectProgress(true);
      setConnectProgress((p) => (p <= 0 ? 5 : p));
      if (connectTimerRef.current) window.clearInterval(connectTimerRef.current);
      connectTimerRef.current = window.setInterval(() => {
        setConnectProgress((p) => {
          const next = p + Math.max(0.5, (90 - p) * 0.03);
          return Math.min(90, next);
        });
      }, 200);
    } else if (connectionStatus === 'connected') {
      if (connectTimerRef.current) window.clearInterval(connectTimerRef.current);
      setConnectProgress(100);
      const t = window.setTimeout(() => {
        setShowConnectProgress(false);
        setConnectProgress(0);
      }, 700);
      return () => window.clearTimeout(t);
    } else {
      if (connectTimerRef.current) window.clearInterval(connectTimerRef.current);
      setShowConnectProgress(false);
      setConnectProgress(0);
    }
    return () => {
      if (connectTimerRef.current) {
        window.clearInterval(connectTimerRef.current);
        connectTimerRef.current = null;
      }
    };
  }, [connectionStatus]);

  // Component cleanup
  useEffect(() => {
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Load dashboard configuration from localStorage
  useEffect(() => {
    const savedConfig = localStorage.getItem('dashboardConfig');
    if (savedConfig) {
      try {
        const parsedConfig = JSON.parse(savedConfig);
        setDashboardConfig({
          ...DEFAULT_DASHBOARD_CONFIG,
          ...parsedConfig,
          unitGroups: parsedConfig.unitGroups || DEFAULT_DASHBOARD_CONFIG.unitGroups,
          globalFadeSettings: {
            ...DEFAULT_DASHBOARD_CONFIG.globalFadeSettings,
            ...parsedConfig.globalFadeSettings
          },
          activityTimeoutConfig: {
            ...DEFAULT_DASHBOARD_CONFIG.activityTimeoutConfig,
            ...parsedConfig.activityTimeoutConfig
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
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/30 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 flex overflow-x-hidden">
      {/* Left Sidebar (desktop) and Top Sticky Bar (mobile) */}
      {/* Desktop sidebar */}
      <aside className={`hidden md:flex group fixed left-0 top-0 h-full z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-r border-slate-200/60 dark:border-slate-700/60 flex-col transition-all duration-300 ${activeView === 'map' ? 'w-80' : 'w-16 hover:w-64'}`} aria-label="Primary navigation">
        {/* Navigation */}
        <nav className="flex-1 p-2 pt-20">
          <div className="space-y-2">
            <MenuButton label="Dashboard" icon={<Database className="w-5 h-5 flex-shrink-0" />} active={activeView === 'dashboard'} onClick={() => setActiveView('dashboard')} />

            <MenuButton label="Unit View" icon={<Grid3X3 className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/unit-view')} />

            <MenuButton label="Map View" icon={<MapIcon className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/map-view')} />

            <MenuButton label="Network View" icon={<Network className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/network-view')} />

            <MenuButton label="All Logs" icon={<FileText className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/all-logs')} />

            <MenuButton label="Mesh Aggregator" icon={<Network className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/meshtastic-aggregator')} />

            <MenuButton label="System Config" icon={<Cog className="w-5 h-5 flex-shrink-0" />} active={activeView === 'config'} onClick={() => setActiveView('config')} />

            {isAdmin && (
              <MenuButton label="Page Permissions" icon={<Lock className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/page-permissions')} />
            )}
          </div>
        </nav>

        {/* Sidebar Footer - Connection Status */}
        <div className="p-2 border-t border-slate-200/60 dark:border-slate-700/60">
          <div className="relative group/status">
            <div className="flex items-center justify-center hover:justify-start space-x-2 p-2">
              <div className={`w-3 h-3 rounded-full flex-shrink-0 ${
                connectionStatus === 'connected' ? 'bg-green-500' :
                connectionStatus === 'reconnecting' ? 'bg-yellow-500 animate-pulse' :
                'bg-red-500'
              }`}></div>
              <div className="opacity-0 hover:opacity-100 transition-opacity duration-300 overflow-hidden">
                <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  {connectionStatus === 'connected' ? 'Connected' :
                   connectionStatus === 'reconnecting' ? `Connecting… ${Math.min(100, Math.max(0, Math.round(connectProgress)))}%` :
                   'Connection Error'}
                </span>
                {lastUpdate && (
                  <div className="text-xs text-slate-400">
                    {lastUpdate.toLocaleTimeString()}
                  </div>
                )}
                {connectionStatus !== 'connected' && showConnectProgress && (
                  <div className="mt-1 w-24">
                    <Progress value={connectProgress} />
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile top sticky bar */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-60 bg-white dark:bg-slate-900 border-b border-slate-200/60 dark:border-slate-700/60 shadow-sm">
        <div className="px-3 py-3 border-b border-slate-200/60 dark:border-slate-700/60">
          <GlobalSearch units={reportedUnits} className="w-full" />
        </div>
        <div className="flex items-center justify-between px-3 py-2">
          <div className="flex items-center space-x-3 overflow-x-auto">
            <button onClick={() => setActiveView('dashboard')} className={`p-3 rounded-md flex-shrink-0 ${activeView === 'dashboard' ? 'bg-slate-100 dark:bg-slate-800' : ''}`} title="Dashboard" aria-label="Dashboard">
              <Database className="w-6 h-6" />
            </button>
            <button onClick={() => navigate('/unit-view')} className="p-3 rounded-md flex-shrink-0" title="Unit View" aria-label="Unit View">
              <Grid3X3 className="w-6 h-6" />
            </button>
            <button onClick={() => navigate('/map-view')} className={`p-3 rounded-md flex-shrink-0 ${activeView === 'map' ? 'bg-slate-100 dark:bg-slate-800' : ''}`} title="Map View" aria-label="Map View">
              <MapIcon className="w-6 h-6" />
            </button>
            <button onClick={() => navigate('/network-view')} className="p-3 rounded-md flex-shrink-0" title="Network View" aria-label="Network View">
              <Network className="w-6 h-6" />
            </button>
            <button onClick={() => navigate('/all-logs')} className="p-3 rounded-md flex-shrink-0" title="All Logs" aria-label="All Logs">
              <FileText className="w-6 h-6" />
            </button>
            <button onClick={() => navigate('/meshtastic-aggregator')} className="p-3 rounded-md flex-shrink-0" title="Mesh Aggregator" aria-label="Mesh Aggregator">
              <Network className="w-6 h-6" />
            </button>
            <button onClick={() => setActiveView('config')} className="p-3 rounded-md flex-shrink-0" title="Config" aria-label="Config">
              <Cog className="w-6 h-6" />
            </button>

            {/* Mobile zoom controls */}
            <div className="flex items-center space-x-2">
              <button
                className="p-2 rounded-md border bg-white/0 dark:bg-transparent text-lg"
                title="Zoom out (more units)"
                aria-label="Zoom out"
                onClick={() => setMobileGridCols(c => Math.min(3, (c || 1) + 1))}
              >
                -
              </button>
              <button
                className="p-2 rounded-md border bg-white/0 dark:bg-transparent text-lg"
                title="Zoom in (fewer units)"
                aria-label="Zoom in"
                onClick={() => setMobileGridCols(c => Math.max(1, (c || 1) - 1))}
              >
                +
              </button>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <div className={`w-2 h-2 rounded-full ${connectionStatus === 'connected' ? 'bg-green-500' : connectionStatus === 'reconnecting' ? 'bg-yellow-500 animate-pulse' : 'bg-red-500'}`}></div>
            {connectionStatus !== 'connected' && showConnectProgress && (
              <div className="w-16">
                <Progress value={connectProgress} />
              </div>
            )}
            <div className="ml-2 p-1 rounded-md touch-manage">
              <UserMenu />
            </div>
          </div>
        </div>
      </div>

      {/* Main Content Area */}
      <div className={`flex-1 flex flex-col transition-all duration-300 pt-24 md:pt-20 ${activeView === 'map' ? 'md:ml-80 ml-0' : 'md:ml-16 md:group-hover:ml-64 ml-0'}`}>
        {/* Top Header */}
        <div className="hidden md:block fixed top-0 left-0 right-0 z-50 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm border-b border-slate-200/60 dark:border-slate-700/60 px-6 py-4">
          <div className="flex items-center gap-6">
            {/* Left side - Logo and Title */}
            <div className="flex items-center space-x-3 flex-shrink-0">
              <img
                src="https://cdn.builder.io/api/v1/image/assets%2Fbe3fca700613434a8d4f3b2920dcd7a4%2F2ee936fe9bd1446b988f19a386a853f9?format=webp&width=800"
                alt="CHS TIDE logo"
                className="w-8 h-8 rounded-full ring-1 ring-slate-200 dark:ring-slate-700 object-cover flex-shrink-0"
              />
              <div>
                <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">Dashboard</h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Overview & quick access</p>
              </div>
            </div>

            {/* Center - Global Search */}
            <div className="flex-1 max-w-md">
              <GlobalSearch units={reportedUnits} />
            </div>

            {/* Right side - Controls */}
            <div className="flex items-center gap-3 ml-auto">
              {/* User Menu */}
              <div>
                <UserMenu />
              </div>

              {/* Settings (hidden on mobile) */}
              <div className="hidden md:block">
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
        </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 p-6 overflow-y-auto overflow-x-hidden bg-gradient-to-b from-transparent to-white/20 dark:to-slate-900/20">
          {/* Loading State */}
          {loading && reportedUnits.size === 0 && (
            <div className="flex items-center justify-center min-h-[60vh]">
              <div className="text-center space-y-4">
                <div className="flex justify-center">
                  <div className="relative w-12 h-12">
                    <div className="absolute inset-0 border-4 border-slate-200 dark:border-slate-700 rounded-full"></div>
                    <div className="absolute inset-0 border-4 border-transparent border-t-blue-500 dark:border-t-blue-400 rounded-full animate-spin"></div>
                  </div>
                </div>
                <div className="space-y-2">
                  <p className="text-slate-600 dark:text-slate-400 font-medium">Loading Dashboard</p>
                  <p className="text-sm text-slate-500 dark:text-slate-500">Connecting to data sources...</p>
                </div>
              </div>
            </div>
          )}

          {/* Dashboard View - New Layout */}
          {activeView === 'dashboard' && (
            <div className="space-y-6">
              {/* Top Row - Map View (Left) and Units Overview (Right) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Map View */}
                <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200/60 dark:border-slate-700/60 overflow-hidden">
                  <div className="px-4 md:px-6 py-4 border-b border-slate-200/60 dark:border-slate-700/60 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors" onClick={() => navigate('/map-view')}>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Map View</h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">Real-time unit tracking</p>
                  </div>
                  <div className="h-96 overflow-hidden flex flex-col">
                    <MapViewContent showBack={false} compactMode={true} />
                  </div>
                </div>

                {/* Units Overview - Compressed Unit View */}
                <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200/60 dark:border-slate-700/60 overflow-hidden">
                  <div className="px-4 md:px-6 py-4 border-b border-slate-200/60 dark:border-slate-700/60 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors" onClick={() => navigate('/unit-view')}>
                    <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Units Overview</h2>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">Quick view of all active units</p>
                  </div>
                  <div className="p-6 overflow-y-auto" style={{ maxHeight: '384px' }}>
                    {loading && reportedUnits.size === 0 ? (
                      <div className="text-center text-slate-500 dark:text-slate-400 py-8">
                        <p>Loading units...</p>
                      </div>
                    ) : (
                      <DashboardContent
                        error={error}
                        reportedUnits={reportedUnits}
                        logs={[]}
                        dashboardConfig={dashboardConfig}
                        isCompressedView={true}
                        mobileGridCols={2}
                        onUnitClick={handleUnitClick}
                        onRetry={retryConnection}
                      />
                    )}
                  </div>
                </div>
              </div>

              {/* Bottom Row - Log Views Placeholders */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Network View */}
                <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200/60 dark:border-slate-700/60 overflow-hidden">
                  <div className="px-4 md:px-6 py-4 border-b border-slate-200/60 dark:border-slate-700/60 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors" onClick={() => navigate('/network-view')}>
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Network View</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">Message timeline across all units</p>
                  </div>
                  <div className="p-6 h-64 flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-700/30 dark:to-slate-700/50">
                    <div className="text-center">
                      <Network className="w-12 h-12 text-slate-400 dark:text-slate-500 mx-auto mb-3" />
                      <p className="text-slate-600 dark:text-slate-400 font-medium">Network View</p>
                      <p className="text-sm text-slate-500 dark:text-slate-500 mt-1">Real-time network activity and message timeline</p>
                      <Button
                        onClick={() => navigate('/network-view')}
                        variant="outline"
                        size="sm"
                        className="mt-4"
                      >
                        View Network Timeline
                      </Button>
                    </div>
                  </div>
                </div>

                {/* Alerts & Warnings Placeholder */}
                <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200/60 dark:border-slate-700/60 overflow-hidden">
                  <div className="px-4 md:px-6 py-4 border-b border-slate-200/60 dark:border-slate-700/60">
                    <h3 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Alerts & Warnings</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">System health and alerts</p>
                  </div>
                  <div className="p-6 h-64 flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-700/30 dark:to-slate-700/50">
                    <div className="text-center">
                      <AlertCircle className="w-12 h-12 text-slate-400 dark:text-slate-500 mx-auto mb-3" />
                      <p className="text-slate-600 dark:text-slate-400 font-medium">Alerts & Warnings</p>
                      <p className="text-sm text-slate-500 dark:text-slate-500 mt-1">Alert view coming soon</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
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
