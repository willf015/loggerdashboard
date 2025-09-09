import React, { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import { RefreshCw, Loader2, AlertCircle, ExternalLink } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useAuth } from '@/hooks/useAuth';
import { authenticatedGet } from '@/lib/api';
import type { UnitGPSOverride } from '@/components/unit/UnitSystemSettings';

// Fix for default markers in react-leaflet
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
});

interface LogEntry {
  time: string;
  origin?: {
    id: string;
  };
  // Optional server federation metadata (added by Flask ingress)
  server_id?: string;
  server_lat?: number | string;
  server_long?: number | string;
  server_lon?: number | string;
  msg?: {
    type_: string;
    latitude?: number;
    longitude?: number;
    altitude?: number;
    satellites?: number;
    accuracy?: number;
    [key: string]: any;
  };
}

interface UnitGPSData {
  unitId: string;
  latestPosition: {
    latitude: number;
    longitude: number;
    time: string;
    altitude?: number;
    satellites?: number;
    accuracy?: number;
    isOverride?: boolean;
  };
  track: Array<{
    latitude: number;
    longitude: number;
    time: string;
    timestamp: number;
  }>;
  unitType: 'buoy' | 'shore-station';
  hasOverride?: boolean;
}

interface ServerNode {
  id: string;
  latitude: number;
  longitude: number;
  lastSeen: string;
  count: number;
}

interface UnitToServerLink {
  unitId: string;
  serverId: string;
  serverLat: number;
  serverLong: number;
  time: string;
}

// Charleston, SC area coordinates
const CHARLESTON_CENTER: [number, number] = [32.7767, -79.9311];

// Consider a message/link "recent" if within this many milliseconds
const RECENT_LINK_WINDOW_MS = 3 * 60 * 60 * 1000; // 3 hours

// Helper to detect invalid (0,0) GPS coordinates
const isZeroCoord = (lat: number, lon: number) => Math.abs(Number(lat)) < 1e-9 && Math.abs(Number(lon)) < 1e-9;

export default function MapViewContent() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [unitsGPSData, setUnitsGPSData] = useState<UnitGPSData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [gpsOverrides, setGpsOverrides] = useState<UnitGPSOverride[]>([]);
  const [servers, setServers] = useState<ServerNode[]>([]);
  const [links, setLinks] = useState<UnitToServerLink[]>([]);
  const mapRef = useRef<L.Map | null>(null);
  const pendingCenterRef = useRef<{lat:number,lon:number}|null>(null);

  // Refs for cleanup and error handling
  const mountedRef = useRef(true);
  const controllerRef = useRef<AbortController | null>(null);

  // Navigation function
  const handleViewUnitDetails = (unitId: string) => {
    navigate(`/unit/${unitId}`);
  };

  // Helper function to get auth token for API calls
  const getAuthToken = () => {
    return localStorage.getItem('auth_token');
  };

  // Helper functions
  const getUnitType = (unitId: string): 'buoy' | 'shore-station' => {
    return unitId.startsWith('2-') ? 'buoy' : 'shore-station';
  };

  const getUnitDisplayName = (unitId: string): string => {
    const type = getUnitType(unitId);
    return type === 'buoy' ? `Buoy ${unitId}` : `Shore Station ${unitId}`;
  };

  // Create custom markers for different unit types
  const createUnitIcon = (unitType: 'buoy' | 'shore-station', isRecent: boolean = true, isOverride: boolean = false) => {
    const color = unitType === 'buoy' ? '#3b82f6' : '#8b5cf6'; // blue for buoys, purple for shore
    const opacity = 1.0;

    // Different styling for override positions
    const borderColor = isOverride ? '#f59e0b' : 'white'; // orange border for overrides
    const borderWidth = isOverride ? '4px' : '3px';
    const letter = unitType === 'buoy' ? 'B' : 'S';
    const displayLetter = isOverride ? '!' : letter; // Show exclamation for overrides

    return L.divIcon({
      className: 'custom-marker',
      html: `
        <div style="
          background-color: ${color};
          width: 20px;
          height: 20px;
          border-radius: 50%;
          border: ${borderWidth} solid ${borderColor};
          box-shadow: 0 2px 4px rgba(0,0,0,0.3), ${isRecent ? '0 0 0 6px rgba(22,163,74,0.22)' : '0 0 0 6px rgba(220,38,38,0.22)'};
          opacity: ${opacity};
          position: relative;
        ">
          <div style="
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            color: white;
            font-size: 8px;
            font-weight: bold;
          ">${displayLetter}</div>
        </div>
      `,
      iconSize: [20, 20],
      iconAnchor: [10, 10],
      popupAnchor: [0, -10]
    });
  };

  // Server marker icon
  const createServerIcon = (isRecent: boolean = true) => {
    const color = '#10b981';
    const borderGlow = isRecent ? '0 0 0 6px rgba(16,185,129,0.22)' : '0 0 0 6px rgba(148,163,184,0.22)';
    return L.divIcon({
      className: 'custom-marker',
      html: `
        <div style="
          background-color: ${color};
          width: 22px;
          height: 22px;
          border-radius: 4px;
          border: 3px solid white;
          box-shadow: 0 2px 4px rgba(0,0,0,0.3), ${borderGlow};
          opacity: 1;
          position: relative;
        ">
          <div style="
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            color: white;
            font-size: 8px;
            font-weight: bold;
          ">SRV</div>
        </div>
      `,
      iconSize: [22, 22],
      iconAnchor: [11, 11],
      popupAnchor: [0, -11]
    });
  };

  // Load GPS overrides from localStorage
  const loadGPSOverrides = useCallback(() => {
    try {
      const savedOverrides = localStorage.getItem('unitGPSOverrides');
      if (savedOverrides) {
        const overrides: UnitGPSOverride[] = JSON.parse(savedOverrides);
        const enabledOverrides = overrides.filter(override => override.enabled);
        setGpsOverrides(enabledOverrides);
        console.log("📍 Map View: Loaded", enabledOverrides.length, "GPS overrides");
      } else {
        setGpsOverrides([]);
      }
    } catch (error) {
      console.warn("Map View: Error loading GPS overrides:", error instanceof Error ? error.message : String(error));
      setGpsOverrides([]);
    }
  }, []);

  // Process logs to extract GPS data for all units including overrides
  const processGPSData = useCallback((logs: LogEntry[]): UnitGPSData[] => {
    const unitGPSMap = new Map<string, {
      positions: Array<{
        latitude: number;
        longitude: number;
        time: string;
        timestamp: number;
        altitude?: number;
        satellites?: number;
        accuracy?: number;
      }>;
      unitType: 'buoy' | 'shore-station';
      hasOverride?: boolean;
      overridePosition?: {
        latitude: number;
        longitude: number;
        time: string;
        timestamp: number;
      };
    }>();

    // Collect all GPS messages from logs
    const isZeroCoord = (lat: number, lon: number) => Math.abs(Number(lat)) < 1e-9 && Math.abs(Number(lon)) < 1e-9;

    logs.forEach(log => {
      if (log.origin?.id &&
          log.msg?.type_ === 'GpsMessage' &&
          log.msg?.latitude !== undefined &&
          log.msg?.longitude !== undefined) {

        const unitId = log.origin.id;
        const latNum = Number(log.msg.latitude);
        const lonNum = Number(log.msg.longitude);

        // Skip invalid zero coordinates which indicate no GPS
        if (isZeroCoord(latNum, lonNum)) {
          // console.debug(`Skipping 0,0 GPS point for ${unitId}`);
          return;
        }

        const position = {
          latitude: latNum,
          longitude: lonNum,
          time: log.time,
          timestamp: new Date(log.time).getTime(),
          altitude: log.msg.altitude ? Number(log.msg.altitude) : undefined,
          satellites: log.msg.satellites ? Number(log.msg.satellites) : undefined,
          accuracy: log.msg.accuracy ? Number(log.msg.accuracy) : undefined,
        };

        if (!unitGPSMap.has(unitId)) {
          unitGPSMap.set(unitId, {
            positions: [],
            unitType: getUnitType(unitId)
          });
        }

        unitGPSMap.get(unitId)!.positions.push(position);
      }
    });

    // Add GPS overrides
    console.log(`📍 Processing ${gpsOverrides.length} GPS overrides:`, gpsOverrides.map(o => `${o.unitId}:(${o.latitude},${o.longitude})`));
    gpsOverrides.forEach(override => {
      const unitId = override.unitId;
      const overridePosition = {
        latitude: override.latitude,
        longitude: override.longitude,
        time: override.lastUpdated,
        timestamp: new Date(override.lastUpdated).getTime(),
      };

      console.log(`📍 Adding GPS override for ${unitId} at (${override.latitude}, ${override.longitude})`);

      if (!unitGPSMap.has(unitId)) {
        unitGPSMap.set(unitId, {
          positions: [],
          unitType: getUnitType(unitId),
          hasOverride: true,
          overridePosition
        });
        console.log(`📍 Created new entry for ${unitId} with override`);
      } else {
        const data = unitGPSMap.get(unitId)!;
        data.hasOverride = true;
        data.overridePosition = overridePosition;
        console.log(`📍 Updated existing entry for ${unitId} with override`);
      }
    });

    // Convert to final format
    const result: UnitGPSData[] = [];

    unitGPSMap.forEach((data, unitId) => {
      // Use override position if available, otherwise use latest GPS
      let latestPosition;
      let hasOverride = false;

      if (data.hasOverride && data.overridePosition) {
        latestPosition = {
          ...data.overridePosition,
          isOverride: true
        };
        hasOverride = true;
      } else if (data.positions.length > 0) {
        // Sort by timestamp and get latest real GPS position
        data.positions.sort((a, b) => a.timestamp - b.timestamp);
        latestPosition = {
          ...data.positions[data.positions.length - 1],
          isOverride: false
        };
      }

      // Only include units that have either GPS data or override
    if (latestPosition) {
      const latNum = Number(latestPosition.latitude);
      const lonNum = Number(latestPosition.longitude);

      // Skip units that are at 0,0 (indicates no valid GPS)
      if (Math.abs(latNum) < 1e-9 && Math.abs(lonNum) < 1e-9) {
        console.log(`⏭ Skipping ${unitId} at (0,0) - no valid GPS`);
      } else {
        console.log(`📍 Final GPS data for ${unitId}:`,
          `(${latestPosition.latitude}, ${latestPosition.longitude})`,
          hasOverride ? '🔧 OVERRIDE' : '📡 GPS'
        );

        // Filter tracks to remove any 0,0 points
        const filteredTrack = data.positions.filter(p => !isZeroCoord(p.latitude, p.longitude));

        result.push({
          unitId,
          latestPosition,
          track: filteredTrack.slice(-50), // Last 50 real GPS positions for track
          unitType: data.unitType,
          hasOverride
        });
      }
    } else {
      console.log(`📍 No GPS data for ${unitId}`);
    }
    });

    console.log(`📍 Total units with GPS data: ${result.length}`, result.map(u => `${u.unitId}${u.hasOverride ? '🔧' : ''}`));
    return result;
  }, [gpsOverrides]);

  // Build server nodes and unit-to-server links from logs
  const processServersAndLinks = useCallback((logs: LogEntry[]): { servers: ServerNode[]; links: UnitToServerLink[] } => {
    const serverMap = new Map<string, ServerNode>();
    const linkMap = new Map<string, UnitToServerLink>();

    logs.forEach((log) => {
      const serverIdRaw = (log as any).server_id ?? (log as any).serverId;
      const serverId = typeof serverIdRaw === 'string' ? serverIdRaw : (serverIdRaw != null ? String(serverIdRaw) : undefined);
      const rawLat = (log as any).server_lat ?? (log as any).serverLatitude;
      const rawLon = (log as any).server_long ?? (log as any).server_longitude ?? (log as any).server_lng ?? (log as any).server_lon;

      const lat = rawLat != null ? Number(rawLat) : NaN;
      const lon = rawLon != null ? Number(rawLon) : NaN;

      // Skip invalid zero coordinates
      if (serverId && !Number.isNaN(lat) && !Number.isNaN(lon) && !isZeroCoord(lat, lon)) {
        const existing = serverMap.get(serverId);
        if (!existing || new Date(log.time).getTime() >= new Date(existing.lastSeen).getTime()) {
          serverMap.set(serverId, {
            id: serverId,
            latitude: lat,
            longitude: lon,
            lastSeen: log.time,
            count: (existing?.count || 0) + 1,
          });
        } else {
          const updated = { ...existing, count: existing.count + 1 };
          serverMap.set(serverId, updated);
        }

        if (log.origin?.id) {
          const key = `${log.origin.id}|${serverId}`;
          const existingLink = linkMap.get(key);
          if (!existingLink || new Date(log.time).getTime() >= new Date(existingLink.time).getTime()) {
            linkMap.set(key, {
              unitId: log.origin.id,
              serverId,
              serverLat: lat,
              serverLong: lon,
              time: log.time,
            });
          }
        }
      }
    });

    return { servers: Array.from(serverMap.values()), links: Array.from(linkMap.values()) };
  }, []);

  // Fetch logs and process GPS data
  const fetchLogsAndProcessGPS = useCallback(async () => {
    // Clean up any existing fetch request
    if (controllerRef.current) {
      controllerRef.current.abort('Superseded by new request');
    }

    // Create new abort controller for this request
    const controller = new AbortController();
    controllerRef.current = controller;

    if (!mountedRef.current) return;

    setLoading(true);
    setError(null);

    let timeoutId: NodeJS.Timeout | null = null;

    try {
      // Load GPS overrides first
      loadGPSOverrides();

      // Set up timeout for the fetch request
      timeoutId = setTimeout(() => {
        controller.abort('Request timeout');
      }, 10000); // 10 second timeout

      // Use centralized authenticated request helper which includes headers and consistent error handling
      let response;
      try {
        response = await authenticatedGet("/api/external-logs", { signal: controller.signal, cache: 'no-cache' });
      } catch (fetchErr) {
        // Normalize network errors for consistent downstream handling
        throw fetchErr instanceof Error ? fetchErr : new Error(String(fetchErr));
      }

      // Clear timeout on successful response
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }

      if (!response.ok) {
        if (response.status === 502) {
          throw new Error("GPS data service is currently unavailable. The external log server may be offline.");
        } else if (response.status === 503) {
          throw new Error("GPS data service is temporarily unavailable. Please try again in a few moments.");
        } else {
          throw new Error(`GPS data service error (${response.status}): ${response.statusText}`);
        }
      }

      const data = await response.json();
      console.log("📍 Map View: Received", Array.isArray(data) ? data.length : 0, "log entries");

      // Only update state if component is still mounted
      if (!mountedRef.current) return;

      const allLogs = Array.isArray(data) ? data : [];
      setLogs(allLogs);

      // Process GPS data for all units (will include overrides)
      const gpsData = processGPSData(allLogs);
      setUnitsGPSData(gpsData);

      // Process server nodes and unit-to-server links
      const { servers, links } = processServersAndLinks(allLogs);
      setServers(servers);
      setLinks(links);

      setLastUpdate(new Date());

      console.log("🗺️ Map View: Processed GPS data for", gpsData.length, "units and", servers.length, "servers with", links.length, "links");

      // If URL has center param, fly to it and optionally highlight server
      try {
        const params = new URLSearchParams(window.location.search);
        const center = params.get('center');
        const serverIdParam = params.get('server');
        if (center) {
          const [latStr, lonStr] = center.split(',');
          const lat = Number(latStr);
          const lon = Number(lonStr);
          if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
            if (mapRef.current) {
              mapRef.current.flyTo([lat, lon], 14, { duration: 0.6 });
            } else {
              pendingCenterRef.current = { lat, lon };
            }

            // Temporary highlight: draw a pulsing circle at the target location
            if (serverIdParam) {
              // create a transient layer on the map
              const highlight = L.circle([lat, lon], {
                color: '#f97316',
                weight: 2,
                radius: 80,
                fill: false,
              });
              // add to map when ready
              const addHighlight = () => {
                try {
                  const m = mapRef.current;
                  if (m) {
                    highlight.addTo(m);
                    setTimeout(() => { try { m.removeLayer(highlight); } catch {} }, 6000);
                  }
                } catch {}
              };
              if (mapRef.current) addHighlight(); else pendingCenterRef.current = { lat, lon };
            }
          }
        }
      } catch (e) {
        // ignore URL parsing errors
      }

      // Clear controller ref on success (only if it's still the same controller)
      if (controllerRef.current === controller) {
        controllerRef.current = null;
      }

    } catch (err) {
      console.warn("Map View: Error fetching logs:", err instanceof Error ? err.message : String(err));

      // Ensure timeout is cleaned up
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }

      let errorMessage = "Unknown error occurred while fetching GPS data";

      if (err instanceof Error) {
        if (err.name === 'AbortError') {
          // Check the abort reason to provide better error messages
          const abortReason = controller.signal.reason;
          if (typeof abortReason === 'string' && abortReason.includes('timeout')) {
            errorMessage = "Connection timeout: The GPS data service is taking too long to respond.";
          } else if (typeof abortReason === 'string' && (abortReason.includes('Superseded') || abortReason.includes('Component unmounted'))) {
            // Don't show error for superseded requests or component unmounting
            return;
          } else {
            // Don't show generic abort errors - these are usually transient
            return;
          }
        } else if (err.message.includes('Failed to fetch')) {
          errorMessage = "Unable to connect to GPS data service. Please check that the external log server is running and accessible.";
        } else {
          errorMessage = err.message;
        }
      }

      // Only update error state if component is still mounted
      if (mountedRef.current) {
        setError(errorMessage);
      }
    } finally {
      // Only update loading state if component is still mounted
      if (mountedRef.current) {
        setLoading(false);
      }
    }
  }, [loadGPSOverrides, processGPSData, processServersAndLinks]);

  // Calculate if position is recent (within last hour)
  const isRecentPosition = (timeStr: string): boolean => {
    const positionTime = new Date(timeStr).getTime();
    const oneHourAgo = Date.now() - (60 * 60 * 1000);
    return positionTime > oneHourAgo;
  };

  // Cleanup on unmount
  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      if (controllerRef.current) {
        controllerRef.current.abort('Component unmounted');
        controllerRef.current = null;
      }
    };
  }, []);

  // Initial load
  useEffect(() => {
    fetchLogsAndProcessGPS();
  }, []); // Remove fetchLogsAndProcessGPS dependency to prevent infinite loop

  // Listen for GPS override changes and refresh data
  useEffect(() => {
    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'unitGPSOverrides' && mountedRef.current) {
        console.log("📍 Map View: GPS overrides changed, refreshing data");
        loadGPSOverrides();
        // Re-process GPS data with new overrides
        const gpsData = processGPSData(logs);
        if (mountedRef.current) {
          setUnitsGPSData(gpsData);
        }
      }
    };

    window.addEventListener('storage', handleStorageChange);
    return () => window.removeEventListener('storage', handleStorageChange);
  }, [loadGPSOverrides, processGPSData, logs]);

  // Refresh GPS overrides periodically to catch same-tab changes
  useEffect(() => {
    const interval = setInterval(() => {
      if (mountedRef.current) {
        const currentOverrides = JSON.stringify(gpsOverrides);

        try {
          const savedOverrides = localStorage.getItem('unitGPSOverrides');
          const newOverrides = savedOverrides ? JSON.parse(savedOverrides).filter((override: UnitGPSOverride) => override.enabled) : [];
          const newOverridesStr = JSON.stringify(newOverrides);

          // Only update if overrides actually changed
          if (currentOverrides !== newOverridesStr) {
            console.log("📍 Map View: GPS overrides changed, updating data");
            setGpsOverrides(newOverrides);
            // Re-process GPS data with new overrides
            const gpsData = processGPSData(logs);
            if (mountedRef.current) {
              setUnitsGPSData(gpsData);
            }
          }
        } catch (error) {
          console.warn("Map View: Error checking GPS overrides:", error instanceof Error ? error.message : String(error));
        }
      }
    }, 2000); // Check every 2 seconds

    return () => clearInterval(interval);
  }, [gpsOverrides, processGPSData, logs]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="flex items-center space-x-2 text-slate-900 dark:text-slate-100">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>Loading GPS data...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">GPS Map View</h1>
          <p className="text-slate-600 dark:text-slate-400 mt-1">Real-time GPS tracking of all units</p>
        </div>
        
        <div className="flex items-center space-x-2">
         
          <Button
            onClick={fetchLogsAndProcessGPS}
            disabled={loading}
            variant="outline"
            size="sm"
            className="flex items-center space-x-2"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </Button>

          <Button
            onClick={() => {
              console.log("📍 Manual GPS override refresh triggered");
              loadGPSOverrides();
              const gpsData = processGPSData(logs);
              setUnitsGPSData(gpsData);
            }}
            variant="outline"
            size="sm"
            className="flex items-center space-x-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Override Sync</span>
          </Button>

          {lastUpdate && (
            <div className="text-sm text-slate-600 dark:text-slate-400">
              Updated: {lastUpdate.toLocaleTimeString()}
            </div>
          )}
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription>
            <div className="space-y-2">
              <div className="font-medium">GPS Data Service Unavailable</div>
              <div>{error}</div>
              <div className="text-sm mt-2">
                <strong>To resolve this:</strong>
                <ul className="list-disc list-inside mt-1 space-y-1">
                  <li>Ensure the external log server is running and accessible</li>
                  <li>Check network connectivity to the GPS data source</li>
                  <li>Try refreshing the page or clicking the Refresh button</li>
                </ul>
              </div>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Map */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            Unit Positions - Charleston Area
            <div className="flex items-center space-x-4 text-sm text-muted-foreground">
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 rounded-full bg-blue-500 border border-white"></div>
                <span>Buoys</span>
              </div>
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 rounded-full bg-purple-500 border border-white"></div>
                <span>Shore Stations</span>
              </div>
              <div className="flex items-center space-x-2">
                <div className="w-3 h-3 rounded-full bg-blue-500 border-2 border-orange-400"></div>
                <span>GPS Override</span>
              </div>
            </div>
          </CardTitle>
          <CardDescription>
            Real-time GPS positions, servers, and manual overrides. Orange borders indicate manually set positions.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-[600px] w-full rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700">
            {unitsGPSData.length > 0 ? (
              <MapContainer
                center={CHARLESTON_CENTER}
                zoom={11}
                style={{ height: '100%', width: '100%' }}
                whenCreated={(m) => {
                  mapRef.current = m;
                  if (pendingCenterRef.current) {
                    const c = pendingCenterRef.current;
                    try { m.flyTo([c.lat, c.lon], 14, { duration: 0.6 }); } catch { }
                    pendingCenterRef.current = null;
                  }
                }}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
                  url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
                />

                {/* Server markers */}
                {servers.map((srv) => {
                  // Skip invalid server coordinates at 0,0
                  if (isZeroCoord(srv.latitude, srv.longitude)) return null;
                  const isRecent = Date.now() - new Date(srv.lastSeen).getTime() < RECENT_LINK_WINDOW_MS;
                  const icon = createServerIcon(isRecent);
                  return (
                    <Marker key={`server-${srv.id}`} position={[srv.latitude, srv.longitude]} icon={icon}>
                      <Popup>
                        <div className="space-y-1 text-sm">
                          <div className="font-semibold">Server {srv.id}</div>
                          <div>Lat: {srv.latitude.toFixed(6)}</div>
                          <div>Lng: {srv.longitude.toFixed(6)}</div>
                          <div>Last Seen: {new Date(srv.lastSeen).toLocaleString()}</div>
                          <div className="text-xs text-muted-foreground">Messages: {srv.count}</div>
                        </div>
                      </Popup>
                    </Marker>
                  );
                })}

                {/* Unit-to-server links (recent) */}
                {links.map((link) => {
                  const unit = unitsGPSData.find(u => u.unitId === link.unitId);
                  if (!unit) return null;

                  // Skip links where either endpoint is invalid 0,0
                  if (isZeroCoord(unit.latestPosition.latitude, unit.latestPosition.longitude) || isZeroCoord(link.serverLat, link.serverLong)) return null;

                  const isRecent = Date.now() - new Date(link.time).getTime() < RECENT_LINK_WINDOW_MS;
                  const positions: [number, number][] = [
                    [unit.latestPosition.latitude, unit.latestPosition.longitude],
                    [link.serverLat, link.serverLong],
                  ];
                  return (
                    <Polyline
                      key={`link-${link.unitId}-${link.serverId}`}
                      positions={positions}
                      color={isRecent ? '#0ea5e9' : '#94a3b8'}
                      dashArray={isRecent ? undefined : '6 6'}
                      weight={isRecent ? 3 : 2}
                      opacity={0.7}
                    />
                  );
                })}

                {unitsGPSData.map((unit) => {
                  // Skip units that are at 0,0 just in case
                  if (isZeroCoord(unit.latestPosition.latitude, unit.latestPosition.longitude)) return null;

                  const isRecent = isRecentPosition(unit.latestPosition.time);
                  const isOverride = unit.latestPosition.isOverride || false;
                  const icon = createUnitIcon(unit.unitType, isRecent, isOverride);

                  return (
                    <React.Fragment key={unit.unitId}>
                      {/* Current position marker */}
                      <Marker
                        position={[unit.latestPosition.latitude, unit.latestPosition.longitude]}
                        icon={icon}
                      >
                        <Popup>
                          <div className="space-y-3">
                            <div className="font-semibold text-lg">
                              {getUnitDisplayName(unit.unitId)}
                              {isOverride && (
                                <span className="ml-2 px-2 py-1 bg-orange-100 text-orange-800 text-xs rounded-full">
                                  Override
                                </span>
                              )}
                            </div>
                            <div className="space-y-1 text-sm">
                              <div><strong>Position:</strong></div>
                              <div>Lat: {unit.latestPosition.latitude.toFixed(6)}</div>
                              <div>Lng: {unit.latestPosition.longitude.toFixed(6)}</div>
                              {!isOverride && unit.latestPosition.altitude && (
                                <div>Alt: {unit.latestPosition.altitude}m</div>
                              )}
                              {!isOverride && unit.latestPosition.satellites && (
                                <div>Satellites: {unit.latestPosition.satellites}</div>
                              )}
                              <div><strong>{isOverride ? 'Override Set:' : 'Last Update:'}</strong></div>
                              <div>{new Date(unit.latestPosition.time).toLocaleString()}</div>
                              {(() => {
                                const unitLinks = links.filter(l => l.unitId === unit.unitId).sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());
                                if (unitLinks.length === 0) return null;
                                const latest = unitLinks[0];
                                return (
                                  <div className="mt-2 text-xs">
                                    <div className="font-medium">Last Reached Server</div>
                                    <div>ID: {latest.serverId}</div>
                                    <div>At: {new Date(latest.time).toLocaleString()}</div>
                                  </div>
                                );
                              })()}
                              {isOverride && (
                                <div className="text-xs text-orange-600 font-medium">
                                  This is a manually set GPS override position
                                </div>
                              )}
                            </div>
                            <Button
                              onClick={() => handleViewUnitDetails(unit.unitId)}
                              size="sm"
                              className="w-full flex items-center space-x-2"
                            >
                              <ExternalLink className="w-4 h-4" />
                              <span>View Details</span>
                            </Button>
                          </div>
                        </Popup>
                      </Marker>
                    </React.Fragment>
                  );
                })}
              </MapContainer>
            ) : (
              <div className="flex items-center justify-center h-full text-center">
                <div>
                  <div className="w-12 h-12 text-slate-300 mx-auto mb-3">🗺️</div>
                  <p className="text-slate-500 dark:text-slate-400">No GPS data available</p>
                  <p className="text-slate-400 dark:text-slate-500 text-sm">Units will appear here when GPS data is received</p>
                </div>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

    </div>
  );
}
