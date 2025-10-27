import { useEffect, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Database, RefreshCw, Settings, Cog, Map as MapIcon, Moon, Sun, X, FileText, Grid3X3, Grid2X2, Link as LinkIcon, Radio, Network, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import MenuButton from '@/components/ui/MenuButton';
import { useDarkModeContext } from '@/contexts/DarkModeContext';
import { UserMenu } from '@/components/auth/UserMenu';
import { authenticatedGet, authenticatedPost } from '@/lib/api';
import SystemConfigContent from '@/components/views/SystemConfigContent';
import DashboardContent from '@/components/views/DashboardContent';
import UserManagementContent from '@/components/views/UserManagementContent';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/use-toast';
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


// Global singleton to prevent multiple fetch operations
let globalFetchManager: {
  lastFetchTime: number;
  fetchInProgress: boolean;
  intervalId: NodeJS.Timeout | null;
} = {
  lastFetchTime: 0,
  fetchInProgress: false,
  intervalId: null
};

// Optional direct external logs helpers (useful when the server proxy can't reach VPN IPs)
const getExternalLogsOverrideBase = (): string | null => {
  try {
    if (typeof window === 'undefined') return null;
    const fromLs = localStorage.getItem('externalLogsBaseUrl');
    if (fromLs && fromLs.includes('10.10.0.31')) {
      localStorage.removeItem('externalLogsBaseUrl');
    } else if (fromLs && /^https?:\/\//i.test(fromLs)) {
      return fromLs.replace(/\/$/, '');
    }
    const params = new URLSearchParams(window.location.search);
    const q = params.get('extLogsBase');
    if (q && q.includes('10.10.0.31')) return null;
    if (q && /^https?:\/\//i.test(q)) return q.replace(/\/$/, '');
  } catch {}
  return null;
};

const directFetchExternalLogs = async (signal?: AbortSignal, limit?: number, sinceISO?: string): Promise<Response | null> => {
  const bases: string[] = [];
  const override = getExternalLogsOverrideBase();
  if (override) bases.push(override);
  bases.push('http://10.10.0.10:3000');
  bases.push('http://localhost:3000', 'http://127.0.0.1:3000');
  const seen = new Set<string>();
  const unique = bases.filter(b => { if (seen.has(b)) return false; seen.add(b); return true; });
  let last: Response | null = null;
  const params: string[] = [];
  if (typeof limit === 'number' && Number.isFinite(limit)) params.push(`limit=${encodeURIComponent(String(limit))}`);
  if (sinceISO) params.push(`since=${encodeURIComponent(sinceISO)}`);
  const q = params.length ? `?${params.join('&')}` : '';
  for (const b of unique) {
    try {
      const ctrl = new AbortController();
      const to = setTimeout(() => ctrl.abort(), 5000);
      let resp: Response | null = null;
      try {
        resp = await fetch(b.replace(/\/$/, '') + '/logs' + q, {
          headers: { Accept: 'application/json' },
          signal: signal ?? ctrl.signal,
          credentials: 'omit',
          mode: 'cors'
        });
        clearTimeout(to);
        if (resp && resp.ok) return resp;
        if (resp) last = resp;
      } catch (fetchErr) {
        clearTimeout(to);
        // Only log AbortError if it's not from a timeout we triggered
        if (!(fetchErr instanceof DOMException && fetchErr.name === 'AbortError')) {
          console.debug(`Failed to fetch from ${b}:`, fetchErr instanceof Error ? fetchErr.message : String(fetchErr));
        }
      } finally {
        clearTimeout(to);
      }
    } catch (err) {
      console.debug(`Error attempting to fetch from ${b}:`, err instanceof Error ? err.message : String(err));
    }
  }
  return last;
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
  const [connectProgress, setConnectProgress] = useState(0);
  const [showConnectProgress, setShowConnectProgress] = useState(false);
  const connectTimerRef = useRef<number | null>(null);
  const [activeView, setActiveView] = useState<'dashboard' | 'map' | 'config' | 'users'>('dashboard');
  const [dashboardConfig, setDashboardConfig] = useState<DashboardConfig>(DEFAULT_DASHBOARD_CONFIG);
  const [isCompressedView, setIsCompressedView] = useState<boolean>(() => (typeof window !== 'undefined' && window.innerWidth < 768) ? true : false);
  const [mobileGridCols, setMobileGridCols] = useState<number>(() => (typeof window !== 'undefined' && window.innerWidth < 768) ? 2 : 1);
  const { isDarkMode, toggleDarkMode } = useDarkModeContext();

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

    // Apply once on mount
    applyResponsiveCompact();

    // Listen for resizes and enforce compact on mobile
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
  const [externalHealth, setExternalHealth] = useState<{status: 'healthy'|'unhealthy'|'unknown'; latencyMs?: number; lastChecked?: Date; message?: string}>({status: 'unknown'});
  const [ipChecking, setIpChecking] = useState(false);
  const [pingRefreshSignal, setPingRefreshSignal] = useState(0);
  const { toast } = useToast();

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

  const controllerRef = useRef<AbortController | null>(null);
  const errorTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const lastErrorTimeRef = useRef<number>(0);
  const mountedRef = useRef<boolean>(true);

  // Ensure mountedRef is properly set on mount
  useEffect(() => {
    mountedRef.current = true;
    // Component mounted
    return () => {
      mountedRef.current = false;
      // Component unmounting
    };
  }, []);

  // Fetch logs and process units
  const fetchLogs = useCallback(async () => {
    // Reduced logging - only log if there are issues or significant events

    // Global singleton pattern: prevent concurrent fetches across all instances
    if (globalFetchManager.fetchInProgress) {
      console.log('🔄 [CONCURRENT FETCH] Global fetch already in progress, skipping duplicate call');
      return;
    }

    // Light debouncing: prevent multiple rapid calls (minimum 3 seconds between calls)
    const now = Date.now();
    if (now - globalFetchManager.lastFetchTime < 3000) {
      const remaining = Math.round((3000 - (now - globalFetchManager.lastFetchTime)) / 1000);
      console.log('🔄 [DEBOUNCED]', new Date().toLocaleTimeString(), '- Too soon since last call, waiting', remaining + 's more');
      return;
    }

    const fetchStartTime = performance.now();

    globalFetchManager.fetchInProgress = true;
    globalFetchManager.lastFetchTime = now;

    // Cancel any existing request with a proper reason
    if (controllerRef.current && !controllerRef.current.signal.aborted) {
      // Use a string reason to avoid throwing Error objects across environments
      controllerRef.current.abort('Superseded by new request');
    }

    setLoading(true);
    setError(null);
    setConnectionStatus('reconnecting');
    // kick off visual progress when reconnecting
    setShowConnectProgress(true);
    setConnectProgress(5);

    // Fetch setup completed

    let timeoutId: NodeJS.Timeout | null = null;
    const controller = new AbortController();
    controllerRef.current = controller;

    try {
      // Add timeout to the fetch request with better error handling
      timeoutId = setTimeout(() => {
        console.log('⏰ Fetch timeout reached, aborting request...');
        if (!controller.signal.aborted) {
          controller.abort('Request timeout after 7 seconds');
        }
      }, 7000);

      // Try proxy and direct in parallel; avoid rejected promises and abort noise
      const limitParam = encodeURIComponent(String(dashboardConfig?.logsConfig?.fetchLimit ?? 2000));
      const sinceISO = localStorage.getItem('logsSinceISO') || '';
      const sinceParam = sinceISO ? `&since=${encodeURIComponent(sinceISO)}` : '';

      const startedAt = performance.now();
      const proxyAttempt = (async () => {
        const t0 = performance.now();
        try {
          const r = await authenticatedGet(`/api/external-logs?limit=${limitParam}${sinceParam}`, {
            cache: 'no-cache',
            headers: { 'X-Silent': '1' }
          });
          const elapsed = Math.round(performance.now() - t0);
          return { kind: 'proxy' as const, ok: r.ok, response: r, elapsed };
        } catch (e) {
          const elapsed = Math.round(performance.now() - t0);
          console.debug('Proxy fetch attempt error:', e instanceof Error ? e.message : String(e));
          return { kind: 'proxy' as const, ok: false, response: undefined as any, elapsed };
        }
      })();

      const directAttempt = (async () => {
        const t0 = performance.now();
        try {
          await new Promise(r => setTimeout(r, 300));
          const r = await directFetchExternalLogs(undefined, dashboardConfig?.logsConfig?.fetchLimit ?? 2000, sinceISO || undefined);
          const elapsed = Math.round(performance.now() - t0);
          return { kind: 'direct' as const, ok: r !== null && r.ok, response: r || (undefined as any), elapsed };
        } catch (e) {
          const elapsed = Math.round(performance.now() - t0);
          console.debug('Direct fetch attempt error:', e instanceof Error ? e.message : String(e));
          return { kind: 'direct' as const, ok: false, response: undefined as any, elapsed };
        }
      })();

      const settled = await Promise.allSettled([proxyAttempt, directAttempt]);
      const results = settled
        .map(s => {
          try {
            return s.status === 'fulfilled' ? s.value : null;
          } catch (e) {
            console.debug('Error in Promise.allSettled result:', e);
            return null;
          }
        })
        .filter(Boolean) as Array<{ kind: 'proxy'|'direct'; ok: boolean; response: Response; elapsed: number }>;

      // Choose first successful by lowest elapsed
      const okResults = results.filter(r => r && r.ok && r.response);
      if (okResults.length === 0) {
        setError('Unable to connect to log server');
        setConnectionStatus('error');
        setLogs([]);
        setLastUpdate(new Date());
        setLoading(false);
        return;
      }
      okResults.sort((a, b) => a.elapsed - b.elapsed);
      const response = okResults[0].response;
      // Response received successfully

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
      const limit = dashboardConfig?.logsConfig?.fetchLimit ?? 2000;

      // Update since cursor (use latest server_received_at)
      try {
        const newestTs = allLogs.reduce((max: number, l: any) => {
          const t = new Date(l.server_received_at || l.time).getTime();
          return Number.isFinite(t) ? Math.max(max, t) : max;
        }, 0);
        if (newestTs > 0) {
          localStorage.setItem('logsSinceISO', new Date(newestTs).toISOString());
        }
      } catch {}

      // Merge incrementally if since was used; otherwise use fresh limited set
      const existingLogs: LogEntry[] = Array.isArray(logs) ? logs : [];
      let finalLogs: LogEntry[];
      const usedSince = Boolean(localStorage.getItem('logsSinceISO'));
      if (usedSince && existingLogs.length > 0) {
        const combined = ([] as any[]).concat(allLogs as any[], existingLogs as any[]);
        const seen = new Set<string>();
        const unique = combined.filter((l: any) => {
          const key = `${l.server_received_at || l.time}|${l.origin?.id || ''}|${l.msg?.type_ || ''}`;
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        }).sort((a: any, b: any) => new Date(b.server_received_at || b.time).getTime() - new Date(a.server_received_at || a.time).getTime())
          .slice(0, limit);
        finalLogs = unique as LogEntry[];
      } else {
        finalLogs = (allLogs as LogEntry[]).slice(0, limit);
      }

      // Process received log data

      // Show sample of latest real logs for debugging
      if (finalLogs.length > 0) {
        const latestLogs = finalLogs
          .slice(0, 50)
          .sort((a, b) => new Date(b.server_received_at || b.time).getTime() - new Date(a.server_received_at || a.time).getTime())
          .slice(0, 5);
        console.log("🔍 [LATEST 5 REAL LOGS]", new Date().toLocaleTimeString());
        latestLogs.forEach((log, i) => {
          console.log(`  ${i+1}. ${log.server_received_at || log.time} | Unit: ${log.origin?.id} | Type: ${log.msg?.type_} | Data:`, log.msg);
        });
      } else {
        console.log("📭 [NO DATA] Flask server not providing any logs");
      }

      setLogs(finalLogs);

      // Process units (only equipment units)
      const unitMap = new Map<string, UnitStatus>();
      const unitMessageCounts = new Map<string, number>();

      console.log("📊 [PROCESSING START]", new Date().toLocaleTimeString(), "- Processing", finalLogs.length, "log entries...");

      // First pass: count all messages per unit
      finalLogs.forEach(log => {
        if (log.origin?.id && isEquipmentUnit(log.origin.id)) {
          const unitId = log.origin.id;
          unitMessageCounts.set(unitId, (unitMessageCounts.get(unitId) || 0) + 1);
        }
      });

      // Second pass: find latest message per unit
      finalLogs.forEach(log => {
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

      // Track what units are new or updated
      const previousUnits = reportedUnits;
      const newUnits: string[] = [];
      const updatedUnits: string[] = [];

      unitMap.forEach((unit, unitId) => {
        const previous = previousUnits.get(unitId);
        if (!previous) {
          newUnits.push(unitId);
        } else if (unit.lastServerTime !== previous.lastServerTime || unit.messageCount !== previous.messageCount) {
          updatedUnits.push(unitId);
          // Track this as an updated unit for summary logging
        }
      });

      // Log only meaningful events - new units or actual updates
      if (newUnits.length > 0) {
        console.log(`🆕 [NEW UNITS] ${newUnits.join(', ')} started reporting`);
      }
      if (updatedUnits.length > 0) {
        console.log(`📡 [BUOY REPORTS] ${updatedUnits.join(', ')} sent new data`);
      }

      // Only update state if component is still mounted
      if (mountedRef.current) {
        setReportedUnits(unitMap);
        setLastUpdate(new Date());
        setConnectionStatus('connected');

        console.log("✅ [STATE UPDATE]", new Date().toLocaleTimeString(), "- Updated dashboard with", unitMap.size, "units");
        console.log("⏱️ [TIMING] Complete fetch cycle took", Math.round(performance.now() - fetchStartTime), "ms");

        // Show status based on actual data availability
        if (finalLogs.length === 0) {
          setError("No real data available - Flask server required. Start with: python3 flask_server.py");
        } else {
          // Clear any existing errors on successful real connection
          setError(null);
        }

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
      // In development, many fetch errors are due to hot-reload - suppress them
      const isDevelopment = import.meta.env.DEV;

      // Always log for debugging but don't necessarily show user errors in dev
      console.log("⚠️ [FETCH ERROR]:", err instanceof Error ? err.message : err);

      // Ensure timeout is cleaned up
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }

      let errorMessage = "Unknown error occurred";
      let shouldShowError = true;

      if (err instanceof Error) {
        if (err.name === 'AbortError') {
          // Check the abort reason to provide better error messages
          const abortReason: any = controller.signal.reason;

          const reasonStr = typeof abortReason === 'string' ? abortReason : (abortReason instanceof Error ? abortReason.message : String(abortReason));

          if (reasonStr && reasonStr.includes('timeout')) {
            // On timeout, treat as transient: clear logs and attempt to reconnect silently
            console.log('⏰ Fetch timed out:', reasonStr);

            if (mountedRef.current) {
              setLogs([]);
              setConnectionStatus('reconnecting');
            }

            // Don't set a persistent user-facing error for timeouts; return early
            return;
          }

          if (reasonStr && (reasonStr.includes('Superseded') || reasonStr.includes('Component unmounted'))) {
            // Don't show error for superseded requests or component unmounting
            if (mountedRef.current) {
              setConnectionStatus('reconnecting');
            }
            return;
          }

          // For other abort reasons, assume transient dev interruption
          if (mountedRef.current) {
            setConnectionStatus('connected'); // Assume connected since these are likely dev interruptions
          }
          return;
        } else if (err.message.includes('Failed to fetch') || err.message.includes('NetworkError') || err.message.includes('TypeError')) {
          // In development, these are almost always hot-reload related
          if (isDevelopment) {
            console.log('🔄 Development fetch error (likely hot-reload), suppressing user notification');
            if (mountedRef.current) {
              setConnectionStatus('connected'); // Reset to connected since API is actually working
            }
            return; // Don't show error in development
          } else {
            errorMessage = "Connection failed: Unable to reach the log server.";
          }
        } else {
          // In development, suppress most other errors as they're likely HMR-related
          if (isDevelopment && (err.message.includes('fetch') || err.message.includes('abort'))) {
            console.log('🔄 Development error (likely hot-reload), suppressing:', err.message);
            if (mountedRef.current) {
              setConnectionStatus('connected');
            }
            return;
          }
          errorMessage = err.message;
        }
      }

      // Only set error state for persistent issues, not transient ones
      if (errorMessage && !errorMessage.includes('cancelled') && mountedRef.current && shouldShowError) {
        // Debounce errors to prevent rapid state changes
        const now = Date.now();
        if (now - lastErrorTimeRef.current > 15000) { // Increased to 15 seconds to reduce noise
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
              setConnectionStatus('connected'); // Reset to connected instead of reconnecting
            }
          }, 30000);
        } else {
          setConnectionStatus('connected'); // Don't show reconnecting for debounced errors
        }
      } else if (mountedRef.current) {
        setConnectionStatus('connected'); // Default to connected if no persistent error
      }

      // Clear controller ref on error (only if it's still the same controller)
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }
    } finally {
      // Always reset the global fetch in progress flag
      globalFetchManager.fetchInProgress = false;

      if (mountedRef.current) {
        setLoading(false);
      }

      // Final cleanup
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    }
  }, [dashboardConfig?.logsConfig?.fetchLimit]);

  // External log server health check
  const checkExternalHealth = useCallback(async () => {
    try {
      const start = performance.now();
      const resp = await authenticatedGet('/api/external-logs/health', { cache: 'no-cache', headers: { 'X-Silent': '1' } });
      const latency = Math.round(performance.now() - start);
      if (!resp.ok) {
        const text = await resp.text().catch(() => '');
        setExternalHealth({ status: 'unhealthy', latencyMs: latency, lastChecked: new Date(), message: text || resp.statusText });
        return;
      }
      const data = await resp.json().catch(() => null);
      setExternalHealth({ status: 'healthy', latencyMs: latency, lastChecked: new Date(), message: data ? JSON.stringify(data) : undefined });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      setExternalHealth({ status: 'unhealthy', lastChecked: new Date(), message: msg });
    }
  }, []);

  // Poll external health every 10 seconds
  useEffect(() => {
    checkExternalHealth();
    const id = setInterval(checkExternalHealth, 10000);
    return () => clearInterval(id);
  }, [checkExternalHealth]);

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
    console.log('���� Manually retrying connection...');
    setError(null);
    fetchLogs();
  };

  // Initial load with small delay to avoid race conditions
  useEffect(() => {
    const timer = setTimeout(() => {
      if (mountedRef.current) {
        fetchLogs();
      }
    }, 100); // Small delay to ensure component is fully mounted

    return () => clearTimeout(timer);
  }, []); // Empty dependency - fetchLogs is stable with useCallback

  // Drive a visual progress bar while connecting to Flask
  useEffect(() => {
    if (connectionStatus === 'reconnecting') {
      setShowConnectProgress(true);
      setConnectProgress((p) => (p <= 0 ? 5 : p));
      if (connectTimerRef.current) window.clearInterval(connectTimerRef.current);
      connectTimerRef.current = window.setInterval(() => {
        setConnectProgress((p) => {
          // Ease towards 90% while waiting
          const next = p + Math.max(0.5, (90 - p) * 0.03);
          return Math.min(90, next);
        });
      }, 200);
    } else if (connectionStatus === 'connected') {
      // Finish to 100% then hide shortly after
      if (connectTimerRef.current) window.clearInterval(connectTimerRef.current);
      setConnectProgress(100);
      const t = window.setTimeout(() => {
        setShowConnectProgress(false);
        setConnectProgress(0);
      }, 700);
      return () => window.clearTimeout(t);
    } else {
      // error or other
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

  // Auto-refresh setup with global interval management
  useEffect(() => {
    if (isAutoRefreshActive) {
      // Clear any existing global interval first
      if (globalFetchManager.intervalId) {
        clearInterval(globalFetchManager.intervalId);
        globalFetchManager.intervalId = null;
      }

      // Use reasonable polling intervals that don't confuse buoy reporting expectations
      const isDevelopment = import.meta.env.DEV;
      const interval = isDevelopment ? 60000 : 120000; // 1 minute in dev, 2 minutes in prod

      console.log(`⏰ [AUTO-REFRESH SETUP] ${interval / 1000}s intervals (${isDevelopment ? 'dev' : 'prod'} mode)`);
      globalFetchManager.intervalId = setInterval(() => {
        fetchLogs();
      }, interval);
    } else {
      if (globalFetchManager.intervalId) {
        // Auto-refresh stopped
        clearInterval(globalFetchManager.intervalId);
        globalFetchManager.intervalId = null;
      }
    }

    return () => {
      if (globalFetchManager.intervalId) {
        clearInterval(globalFetchManager.intervalId);
        globalFetchManager.intervalId = null;
      }
    };
  }, [isAutoRefreshActive]); // Only depend on auto-refresh state - fetchLogs is stable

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
        controllerRef.current.abort('Component unmounted');
        controllerRef.current = null;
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
      <aside className={`hidden md:flex group fixed left-0 top-0 h-full z-30 bg-white/90 dark:bg-slate-900/90 backdrop-blur-sm border-r border-slate-200/60 dark:border-slate-700/60 flex-col transition-all duration-300 ${activeView === 'map' ? 'w-80' : 'w-16 hover:w-64'}`} aria-label="Primary navigation">
        {/* Navigation */}
        <nav className="flex-1 p-2 pt-20">
          <div className="space-y-2">
            <MenuButton label="Dashboard" icon={<Database className="w-5 h-5 flex-shrink-0" />} active={activeView === 'dashboard'} onClick={() => setActiveView('dashboard')} />

            <MenuButton label="Map View" icon={<MapIcon className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/map-view')} />
            {isAdmin && (
              <MenuButton label="User Management" icon={<Grid3X3 className="w-5 h-5 flex-shrink-0" />} active={activeView === 'users'} onClick={() => setActiveView('users')} />
            )}

            <MenuButton label="All Logs" icon={<FileText className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/all-logs')} />

            <MenuButton label="Mesh Diagnostics" icon={<Radio className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/mesh-network-diagnostics')} />

            <MenuButton label="Mesh Aggregator" icon={<Network className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/meshtastic-aggregator')} />

            <MenuButton label="System Config" icon={<Cog className="w-5 h-5 flex-shrink-0" />} active={activeView === 'config'} onClick={() => setActiveView('config')} />

            <MenuButton label="Auth Database" icon={<Lock className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/auth-database')} />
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
        <div className="flex items-center justify-between px-3 py-2">
          <div className="flex items-center space-x-3">
            <button onClick={() => setActiveView('dashboard')} className={`p-3 rounded-md ${activeView === 'dashboard' ? 'bg-slate-100 dark:bg-slate-800' : ''}`} title="Dashboard" aria-label="Dashboard">
              <Database className="w-6 h-6" />
            </button>
            <button onClick={() => navigate('/map-view')} className={`p-3 rounded-md ${activeView === 'map' ? 'bg-slate-100 dark:bg-slate-800' : ''}`} title="Map View" aria-label="Map View">
              <MapIcon className="w-6 h-6" />
            </button>
            <button onClick={() => navigate('/all-logs')} className="p-3 rounded-md" title="All Logs" aria-label="All Logs">
              <FileText className="w-6 h-6" />
            </button>
            <button onClick={() => navigate('/mesh-network-diagnostics')} className="p-3 rounded-md" title="Mesh Diagnostics" aria-label="Mesh Diagnostics">
              <Radio className="w-6 h-6" />
            </button>
            <button onClick={() => navigate('/meshtastic-aggregator')} className="p-3 rounded-md" title="Mesh Aggregator" aria-label="Mesh Aggregator">
              <Network className="w-6 h-6" />
            </button>
            <button onClick={() => setActiveView('config')} className="p-3 rounded-md" title="Config" aria-label="Config">
              <Cog className="w-6 h-6" />
            </button>

            {/* Mobile zoom controls: - (show more units), + (show fewer units) */}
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
      <div className={`flex-1 flex flex-col transition-all duration-300 pt-12 md:pt-20 ${activeView === 'map' ? 'md:ml-80 ml-0' : 'md:ml-16 md:group-hover:ml-64 ml-0'}`}>
        {/* Top Header */}
        <div className="hidden md:block fixed top-0 left-0 right-0 z-50 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm border-b border-slate-200/60 dark:border-slate-700/60 px-6 py-4">
          <div className="flex items-center">
            {/* Left side - Logo and Title */}
            <div className="flex items-center space-x-3">
              <img
                src="https://cdn.builder.io/api/v1/image/assets%2Fbe3fca700613434a8d4f3b2920dcd7a4%2F2ee936fe9bd1446b988f19a386a853f9?format=webp&width=800"
                alt="CHS TIDE logo"
                className="w-8 h-8 rounded-full ring-1 ring-slate-200 dark:ring-slate-700 object-cover flex-shrink-0"
              />
              <div>
                <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">TIDE Dashboard</h1>
                <p className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">Real-time monitoring</p>
              </div>
            </div>

            {/* Right side - Controls */}
            <div className="flex-1"></div>
            {/* Right side controls container */}
            <div className="flex items-center gap-2">
              {/* Compressed View Toggle + IP Check (dashboard only) */}
              <div className="hidden md:flex items-center space-x-2">
              {activeView === 'dashboard' && (
                <>
                  <Button
                    onClick={() => setIsCompressedView(!isCompressedView)}
                    variant={isCompressedView ? "default" : "outline"}
                    size="sm"
                    className="flex items-center space-x-2"
                  >
                    {isCompressedView ? <Grid2X2 className="w-4 h-4" /> : <Grid3X3 className="w-4 h-4" />}
                    <span>{isCompressedView ? 'Compact' : 'Detailed'}</span>
                  </Button>
                  <Button
                    onClick={async () => {
                      try {
                        setIpChecking(true);
                        const resp = await authenticatedPost('/api/unit-ping/run');
                        if (!resp.ok) {
                          const msg = await resp.text().catch(() => resp.statusText);
                          toast({ title: 'IP check failed', description: msg });
                        } else {
                          const data = await resp.json().catch(() => ({}));
                          const values = Object.values<any>(data || {});
                          const online = values.filter((v) => v?.status === 'online').length;
                          const offline = values.filter((v) => v?.status === 'offline').length;
                          const unknown = values.filter((v) => v?.status === 'unknown').length;
                          toast({ title: 'IP check complete', description: `${online} online, ${offline} offline${unknown ? `, ${unknown} unknown` : ''}` });
                          setPingRefreshSignal((s) => s + 1);
                        }
                      } catch (e) {
                        toast({ title: 'IP check error', description: e instanceof Error ? e.message : String(e) });
                      } finally {
                        setIpChecking(false);
                      }
                    }}
                    variant="outline"
                    size="sm"
                    disabled={ipChecking}
                    className="flex items-center space-x-2"
                    title="Ping all units with saved IPs"
                  >
                    <LinkIcon className="w-4 h-4" />
                    <span>IP Check</span>
                  </Button>
                </>
              )}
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

              {/* User Menu */}
              <div className="">
                <UserMenu />
              </div>
            </div>
        </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 p-6 overflow-y-auto overflow-x-hidden bg-gradient-to-b from-transparent to-white/20 dark:to-slate-900/20">
          {/* Dashboard View */}
          {activeView === 'dashboard' && (
            <DashboardContent
              error={error}
              reportedUnits={reportedUnits}
              logs={logs}
              dashboardConfig={dashboardConfig}
              isCompressedView={isCompressedView}
              mobileGridCols={mobileGridCols}
              onUnitClick={handleUnitClick}
              onRetry={retryConnection}
              pingRefreshSignal={pingRefreshSignal}
            />
          )}

          {/* Map View is now a separate route. Use the sidebar navigation to go to the dedicated Map View page. */}

          {/* User Management View */}
          {activeView === 'users' && (
            <UserManagementContent />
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
