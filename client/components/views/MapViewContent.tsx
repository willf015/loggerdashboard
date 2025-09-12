import React, { useState, useEffect, useCallback, useRef } from "react";
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
// Deck/3D view removed — provide a harmless stub so existing conditional branches remain valid
const DeckMapViewLoader = (_props: any) => null;
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';

// Small helper component to mark when the map instance is ready
function MapReady({ mapRef, pendingReplayRef }: any) {
  const map = useMap();
  useEffect(() => {
    try {
      if (map) {
        console.log('MapView: MapReady mounted, setting mapRef', (pendingReplayRef?.current||[]).length);
        mapRef.current = map;
        try { map.invalidateSize(); } catch (e) {}

        // create panes early so markers/paths can safely reference them
        try {
          if (!map.getPane('messagePane')) { map.createPane('messagePane'); map.getPane('messagePane').style.zIndex = '450'; }
          if (!map.getPane('animationPane')) { map.createPane('animationPane'); map.getPane('animationPane').style.zIndex = '500'; map.getPane('animationPane').style.pointerEvents = 'none'; }
          if (!map.getPane('systemsPane')) { map.createPane('systemsPane'); map.getPane('systemsPane').style.zIndex = '700'; map.getPane('systemsPane').style.pointerEvents = 'auto'; }
        } catch (e) { console.error('MapReady pane creation error', e); }

        // trigger flush if flush helper registered
        setTimeout(() => {
          try { (window as any).__flushQueuedReplays && (window as any).__flushQueuedReplays(); } catch (e) { console.error('flushQueuedReplays error', e); }
        }, 50);
      }
    } catch (e) {
      console.error('MapReady error', e);
    }
  }, [map]);
  return null;
}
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
  // GPS overrides feature removed per request
  const [servers, setServers] = useState<ServerNode[]>([]);
  const [links, setLinks] = useState<UnitToServerLink[]>([]);
  const [showTracks, setShowTracks] = useState(true);
  // 3D view removed — keep viewMode constant for legacy checks
  const viewMode: 'leaflet' = 'leaflet';
  const mapRef = useRef<L.Map | null>(null);
  const pendingCenterRef = useRef<{lat:number,lon:number}|null>(null);
  const pendingReplayRef = useRef<Array<any>>([]);
  const hasReplayedRef = useRef(false);
  const pendingFlushTimerRef = useRef<number | null>(null);

  // Refs for selective state updates to avoid full refresh
  const logsRef = useRef<LogEntry[] | null>(null);
  const unitsRef = useRef<UnitGPSData[] | null>(null);
  const serversRef = useRef<ServerNode[] | null>(null);
  const linksRef = useRef<UnitToServerLink[] | null>(null);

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

  // GPS overrides removed — keep a no-op function to avoid referencing errors
  const loadGPSOverrides = useCallback(() => {
    // intentionally no-op; overrides feature removed
  }, []);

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

  // GPS overrides feature removed — no local overrides are loaded

  // Process logs to extract GPS data for all units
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

    // Overrides removed — relying solely on log GPS data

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
  }, []);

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
  const fetchLogsAndProcessGPS = useCallback(async (silent: boolean = false) => {
    // Clean up any existing fetch request
    if (controllerRef.current) {
      controllerRef.current.abort('Superseded by new request');
    }

    // Create new abort controller for this request
    const controller = new AbortController();
    controllerRef.current = controller;

    if (!mountedRef.current) return;

    if (!silent) {
      setLoading(true);
      setError(null);
    }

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
      console.log("��� Map View: Received", Array.isArray(data) ? data.length : 0, "log entries");

      // Only update state if component is still mounted
      if (!mountedRef.current) return;

      const allLogs = Array.isArray(data) ? data : [];
      // store raw logs for debugging only when changed
      try {
        const prevLogs = logsRef.current;
        const newLogsStr = JSON.stringify(allLogs.map(l => ({ time: l.time, origin: l.origin?.id }))).slice(0, 50000);
        if (JSON.stringify(prevLogs?.slice(0, 200) || []) !== newLogsStr.slice(0, 200)) {
          setLogs(allLogs);
          logsRef.current = allLogs;
        }
      } catch (e) {
        setLogs(allLogs);
        logsRef.current = allLogs;
      }

      // Process GPS data for all units (will include overrides)
      const gpsData = processGPSData(allLogs);
      // Only update units state when latest timestamps changed to avoid re-mounting map
      const unitsChanged = (() => {
        const prev = unitsRef.current || [];
        if (prev.length !== gpsData.length) return true;
        const prevMap = new Map(prev.map(u => [u.unitId, u.latestPosition.timestamp]));
        for (const u of gpsData) {
          const prevTs = prevMap.get(u.unitId);
          if (!prevTs || prevTs !== (u.latestPosition as any).timestamp) return true;
        }
        return false;
      })();
      if (unitsChanged) {
        setUnitsGPSData(gpsData);
        unitsRef.current = gpsData;
      }

      // Process server nodes and unit-to-server links
      const { servers: newServers, links: newLinks } = processServersAndLinks(allLogs);

      // update servers only when changed
      const serversChanged = (() => {
        const prev = serversRef.current || [];
        if (prev.length !== newServers.length) return true;
        const prevMap = new Map(prev.map(s => [s.id, s.lastSeen]));
        for (const s of newServers) {
          if (!prevMap.has(s.id) || prevMap.get(s.id) !== s.lastSeen) return true;
        }
        return false;
      })();
      if (serversChanged) {
        setServers(newServers);
        serversRef.current = newServers;
      }

      // update links only when changed; animate newly arrived recent links
      const newlyArrivedLinks: UnitToServerLink[] = [];
      const linksChanged = (() => {
        const prev = linksRef.current || [];
        const prevMap = new Map(prev.map(l => [`${l.unitId}|${l.serverId}`, l.time]));
        // detect any new or updated
        for (const l of newLinks) {
          const key = `${l.unitId}|${l.serverId}`;
          const prevTime = prevMap.get(key);
          if (!prevTime || new Date(l.time).getTime() > new Date(prevTime).getTime()) {
            // consider as new/updated
            if (Date.now() - new Date(l.time).getTime() < 20000) {
              newlyArrivedLinks.push(l);
            }
            return true; // we'll set entire links array
          }
        }
        if (prev.length !== newLinks.length) return true;
        return false;
      })();

      if (linksChanged) {
        setLinks(newLinks);
        linksRef.current = newLinks;
      }

      const anyChange = (unitsChanged || serversChanged || linksChanged || newlyArrivedLinks.length > 0);
      if (anyChange) setLastUpdate(new Date());

      console.log("🗺️ Map View: Processed GPS data for", gpsData.length, "units and", newServers.length, "servers with", newLinks.length, "links", "changed:", { unitsChanged, serversChanged, linksChanged, newlyArrivedLinks: newlyArrivedLinks.length });

      // Trigger animations only for newly arrived links (avoid full page refresh)
      if (newlyArrivedLinks.length > 0 && mapRef.current) {
        newlyArrivedLinks.forEach((link, idx) => {
          const unit = (unitsRef.current || []).find(u => u.unitId === link.unitId);
          if (!unit) return;
          const start = [unit.latestPosition.latitude, unit.latestPosition.longitude] as [number, number];
          const end = [link.serverLat, link.serverLong] as [number, number];
          setTimeout(() => { try { animateHop(start, end, 1000); } catch (e) { console.error('animateHop on poll error', e); } }, idx * 250);
        });
      }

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

                      if (serverIdParam) {
              // create a transient layer on the map using circleMarker so radius is in pixels and scales with zoom
              const addHighlight = () => {
                try {
                  const m = mapRef.current;
                  if (m) {
                    const baseRadius = Math.max(8, Math.round(8 + (m.getZoom() - 5) * 4));
                    const highlight = L.circleMarker([lat, lon], {
                      color: '#f97316',
                      weight: 2,
                      radius: baseRadius,
                      fill: false,
                      pane: 'animationPane'
                    }).addTo(m);

                    // expand the pixel radius for the pulse animation
                    let pr = baseRadius;
                    const grow = setInterval(() => {
                      pr += Math.max(2, Math.round(baseRadius * 0.25));
                      try { (highlight as any).setRadius(pr); } catch (e) {}
                    }, 200);

                    setTimeout(() => { try { clearInterval(grow); m.removeLayer(highlight); } catch {} }, 6000);
                  }
                } catch (e) { console.error('addHighlight error', e); }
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
  }, [processGPSData, processServersAndLinks]);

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

  // Auto-refresh polling: periodically fetch logs so map updates when Flask receives new messages
  const [autoRefreshMs] = useState<number>(5000); // poll every 5s
  useEffect(() => {
    let mounted = true;
    const tick = async () => {
      if (!mountedRef.current) return;
      try {
        // Avoid overlapping fetches
        if (controllerRef.current) return;
        await fetchLogsAndProcessGPS(true);
      } catch (e) {
        // ignore polling errors - fetchLogsAndProcessGPS handles error state
      }
    };

    const id = window.setInterval(() => { tick(); }, autoRefreshMs);
    return () => { mounted = false; clearInterval(id); };
  }, [autoRefreshMs, fetchLogsAndProcessGPS]);

  // GPS overrides removed — no storage listeners or periodic checks required

  // Apply permissions when user changes — re-filter the currently-stored data without re-fetching
  useEffect(() => {
    if (!mountedRef.current) return;
    try {
      const allowed = user && Array.isArray(user.allowedUnits) && user.allowedUnits.length > 0 ? new Set(user.allowedUnits) : null;
      const baseUnits = unitsRef.current || unitsGPSData;
      const baseLinks = linksRef.current || links;
      const baseServers = serversRef.current || servers;

      if (allowed) {
        const filteredUnits = (baseUnits || []).filter(u => allowed.has(u.unitId));
        const filteredLinks = (baseLinks || []).filter(l => allowed.has(l.unitId));
        const filteredServers = (baseServers || []).filter(s => filteredLinks.some(l => l.serverId === s.id));
        setUnitsGPSData(filteredUnits);
        setServers(filteredServers);
        setLinks(filteredLinks);
        console.log('MapView: applied permissions (effect), showing', filteredUnits.length, 'units');
      } else {
        if (baseUnits) setUnitsGPSData(baseUnits);
        if (baseServers) setServers(baseServers);
        if (baseLinks) setLinks(baseLinks);
      }
    } catch (e) {
      // ignore
    }
  }, [user]);

  // Animate a small "hop" along the unit->server line when a new link/message arrives
  const prevLinksRef = useRef<UnitToServerLink[]>([]);
  useEffect(() => {
    // Determine newly added or updated links
    const prev = prevLinksRef.current || [];
    const prevMap = new Map(prev.map(l => [`${l.unitId}|${l.serverId}`, l.time]));

    const newlyArrived = links.filter(l => {
      const key = `${l.unitId}|${l.serverId}`;
      const prevTime = prevMap.get(key);
      // consider new if not present previously or time is newer
      if (!prevTime) return true;
      return new Date(l.time).getTime() > new Date(prevTime).getTime();
    });

    newlyArrived.forEach(link => {
      // only animate if very recent (e.g., within last 20s)
      try {
        const ageMs = Date.now() - new Date(link.time).getTime();
        if (ageMs < 20000) {
          const unit = unitsGPSData.find(u => u.unitId === link.unitId);
          if (!unit) return;
          const start = [unit.latestPosition.latitude, unit.latestPosition.longitude] as [number, number];
          const end = [link.serverLat, link.serverLong] as [number, number];
          animateHop(start, end);
        }
      } catch (e) { /* ignore animation errors */ }
    });

    // store for next comparison
    prevLinksRef.current = links.map(l => ({ ...l }));
  }, [links, unitsGPSData]);

  // Insert highlight CSS once
  useEffect(() => {
    try {
      if (!document.getElementById('map-hop-highlight-style')) {
        const s = document.createElement('style');
        s.id = 'map-hop-highlight-style';
        s.innerHTML = `
        .recent-hop-highlight { box-shadow: 0 0 12px 8px rgba(251,146,60,0.85) !important; transform: scale(1.2); transition: box-shadow 0.25s ease, transform 0.25s ease; }
        .fading-hop-line { stroke-linecap: round; transition: stroke-opacity 0.5s linear; filter: drop-shadow(0 0 8px rgba(251,146,60,0.85)); }
        .fading-hop-glow { filter: drop-shadow(0 0 12px rgba(251,146,60,0.95)); }
        `;
        document.head.appendChild(s);
      }
    } catch (e) {}
  }, []);

  // Helper to add DOM highlight to markers if map layers not available
  const highlightDOMHop = (unitId: string, serverId: string, duration = 1200) => {
    try {
      const unitEls = Array.from(document.querySelectorAll(`[title="${unitId}"]`));
      const serverEls = Array.from(document.querySelectorAll(`[title="${serverId}"]`));
      const els = [...unitEls, ...serverEls];
      els.forEach(el => el.classList.add('recent-hop-highlight'));
      setTimeout(() => els.forEach(el => el.classList.remove('recent-hop-highlight')), duration);
    } catch (e) { console.error('highlightDOMHop error', e); }
  };

  // Replay last hop per unit when opening the map view (only once per mount)
  useEffect(() => {
    if (hasReplayedRef.current) return;
    if (links.length === 0 || unitsGPSData.length === 0) return;

    const cutoff = Date.now() - (15 * 60 * 1000); // 15 minutes
    const latestPerUnit = new Map<string, UnitToServerLink>();

    links.forEach(l => {
      const t = new Date(l.time).getTime();
      if (t < cutoff) return;
      const prev = latestPerUnit.get(l.unitId);
      if (!prev || new Date(l.time).getTime() > new Date(prev.time).getTime()) {
        latestPerUnit.set(l.unitId, l);
      }
    });

    const items = Array.from(latestPerUnit.values());
    if (items.length === 0) {
      hasReplayedRef.current = true;
      return;
    }

    // animate with a stagger so it's not overwhelming
    console.log('MapView: Replaying last hops for', items.length, 'units', items.map(i => i.unitId));
    items.forEach((link, idx) => {
      const unit = unitsGPSData.find(u => u.unitId === link.unitId);
      if (!unit) return;
      const start = [unit.latestPosition.latitude, unit.latestPosition.longitude] as [number, number];
      const end = [link.serverLat, link.serverLong] as [number, number];
      const delay = idx * 300; // stagger
      console.log(`MapView: scheduling replay for ${link.unitId} -> ${link.serverId} start=${start} end=${end} delay=${delay}`);
      if (!mapRef.current) {
        // queue if map not ready
        console.log('MapView: mapRef not ready, queueing replay for', link.unitId, '->', link.serverId);
        pendingReplayRef.current.push({ start, end, unitId: link.unitId, serverId: link.serverId });
      } else {
        setTimeout(() => {
          console.log('MapView: timeout fired for', link.unitId, '->', link.serverId, 'mapRef?', !!mapRef.current);
          try { animateHop(start, end, 1000); } catch (e) { console.error('animateHop error', e); }
        }, delay);
      }
    });

    // if we queued replays but the map isn't ready yet, poll briefly and flush when ready
    if (pendingReplayRef.current.length > 0 && !pendingFlushTimerRef.current) {
      console.log('MapView: setting up pending flush watcher for', pendingReplayRef.current.length, 'items');
      const startPoll = Date.now();
      pendingFlushTimerRef.current = window.setInterval(() => {
        if (mapRef.current) {
          console.log('MapView: map became ready, flushing', pendingReplayRef.current.length, 'queued replays');
          const pending = pendingReplayRef.current.slice();
          pending.forEach((p, idx) => {
            setTimeout(() => { try { animateHop(p.start, p.end, 1000); } catch (e) { console.error('animateHop queued error', e); } }, idx * 300);
          });
          pendingReplayRef.current = [];
          if (pendingFlushTimerRef.current) { clearInterval(pendingFlushTimerRef.current); pendingFlushTimerRef.current = null; }
        } else if (Date.now() - startPoll > 30000) {
          // stop polling after 30s
          console.log('MapView: pending flush timeout (30s), highlighting queued replays and clearing them');
          try {
            const pending = pendingReplayRef.current.slice();
            pending.forEach(p => {
              try { highlightDOMHop(p.unitId, p.serverId, 2000); } catch (e) {}
            });
          } catch (e) {}
          pendingReplayRef.current = [];
          if (pendingFlushTimerRef.current) { clearInterval(pendingFlushTimerRef.current); pendingFlushTimerRef.current = null; }
        }
      }, 250);
    }

    hasReplayedRef.current = true;
  }, [links, unitsGPSData, viewMode]);

  // animate a small circle moving from unit -> server and draw a fading solid line behind it
  const animateHop = (start: [number, number], end: [number, number], duration = 900) => {
    const map = mapRef.current;
    if (!map) return;

    // Ensure an animation pane exists above overlays for visibility
    try {
      if (!map.getPane('animationPane')) {
        map.createPane('animationPane');
        const pane = map.getPane('animationPane');
        if (pane && pane.style) {
          pane.style.zIndex = '500';
          pane.style.pointerEvents = 'none';
        }
      }
    } catch (e) {
      // ignore
    }

    // moving marker (orange ball)
    const marker = L.circleMarker(start, {
      radius: 8,
      color: '#fb923c',
      fillColor: '#fb923c',
      fillOpacity: 0.95,
      weight: 1,
      pane: 'animationPane'
    }).addTo(map);

    // drawing polyline that will be updated during the hop and then fade over time
    const drawLine = L.polyline([start, start], {
      color: '#fb923c',
      weight: 3,
      opacity: 1,
      pane: 'animationPane',
      className: 'fading-hop-line fading-hop-glow'
    }).addTo(map);

    const startLat = start[0];
    const startLng = start[1];
    const endLat = end[0];
    const endLng = end[1];

    const startTime = performance.now();

    console.log('MapView: animateHop start', start, '->', end, 'duration', duration);
    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const ease = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t; // easeInOut quad-ish
      const curLat = startLat + (endLat - startLat) * ease;
      const curLng = startLng + (endLng - startLng) * ease;
      try {
        marker.setLatLng([curLat, curLng]);
        // update drawn line to current marker position so it appears the ball is drawing a solid line
        drawLine.setLatLngs([start, [curLat, curLng]]);
      } catch (e) {}

      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        // finalize the drawn line to the true end position
        try { drawLine.setLatLngs([start, end]); } catch (e) {}

        // start fading the line over 15 minutes (900000ms)
        const fadeDuration = 15 * 60 * 1000; // 15 minutes
        const fadeStart = performance.now();
        const fadeTick = () => {
          const elapsed = performance.now() - fadeStart;
          const ratio = Math.min(1, elapsed / fadeDuration);
          const opacity = Math.max(0, 1 - ratio);
          try { drawLine.setStyle({ opacity }); } catch (e) {}
          if (ratio < 1) {
            requestAnimationFrame(fadeTick);
          } else {
            try { map.removeLayer(drawLine); } catch (e) {}
          }
        };

        // remove the stronger glow after a short time so only a subtle fade remains
        setTimeout(() => {
          try {
            const p = (drawLine as any)._path;
            if (p && p.classList) p.classList.remove('fading-hop-glow');
          } catch (e) {}
        }, 4000);

        requestAnimationFrame(fadeTick);

        // arrival pulse (larger visible ring)
        try {
          // use circleMarker so radius is in pixels and visible when zoomed out
          const baseRadius = Math.max(8, Math.round(8 + (map.getZoom() - 5) * 4));
          const pulse = L.circleMarker(end, {
            color: '#34d399',
            weight: 2,
            radius: baseRadius,
            fill: false,
            pane: 'animationPane'
          }).addTo(map);

          // subtle expand animation using setInterval (increase pixel radius)
          let pr = baseRadius;
          const grow = setInterval(() => {
            pr += Math.max(2, Math.round(baseRadius * 0.25));
            try { (pulse as any).setRadius(pr); } catch (e) {}
          }, 120);

          setTimeout(() => {
            clearInterval(grow);
            try { map.removeLayer(pulse); } catch (e) {}
          }, 700);
        } catch (e) {}

        // remove moving marker
        setTimeout(() => { try { map.removeLayer(marker); } catch {} }, 50);
      }
    };

    requestAnimationFrame(step);
  };

  // register flush helper so MapReady can trigger queued replay flush
  try {
    (window as any).__flushQueuedReplays = () => {
      try {
        const pending = pendingReplayRef.current.slice();
        if (!pending || pending.length === 0) return;
        console.log('MapView: __flushQueuedReplays executing', pending.length);
        pending.forEach((p, idx) => {
          setTimeout(() => { try { animateHop(p.start, p.end, 1000); } catch (e) { console.error('animateHop queued error', e); } }, idx * 300);
        });
        pendingReplayRef.current = [];
      } catch (e) { console.error('__flushQueuedReplays error', e); }
    };
  } catch (e) {}

  // Manual replay helper - replays latest hop per unit immediately (for debugging/testing)
  const replayLatestHopsNow = () => {
    console.log('MapView: manual replay triggered');
    const cutoff = Date.now() - (15 * 60 * 1000);
    const latestPerUnit = new Map();
    links.forEach(l => {
      const t = new Date(l.time).getTime();
      if (t < cutoff) return;
      const prev = latestPerUnit.get(l.unitId);
      if (!prev || new Date(l.time).getTime() > new Date(prev.time).getTime()) {
        latestPerUnit.set(l.unitId, l);
      }
    });
    const items = Array.from(latestPerUnit.values());
    items.forEach((link, idx) => {
      const unit = unitsGPSData.find(u => u.unitId === link.unitId);
      if (!unit) return;
      const start = [unit.latestPosition.latitude, unit.latestPosition.longitude];
      const end = [link.serverLat, link.serverLong];
      if (!mapRef.current) {
        pendingReplayRef.current.push({ start, end, unitId: link.unitId, serverId: link.serverId });
      } else {
        setTimeout(() => { try { animateHop(start, end, 1000); } catch (e) { console.error('animateHop manual error', e); } }, idx * 250);
      }
    });
  };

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

          <Button
            onClick={() => { replayLatestHopsNow(); }}
            variant="outline"
            size="sm"
            className="flex items-center space-x-2"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Play Recent Hops</span>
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
              <div className="ml-4 flex items-center space-x-2">
                <Button size="sm" variant="outline" onClick={() => setShowTracks(s => !s)}>
                  {showTracks ? 'Hide Tracks' : 'Show Tracks'}
                </Button>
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
              (viewMode === 'leaflet') ? (
                <MapContainer
                  center={CHARLESTON_CENTER}
                  zoom={11}
                  style={{ height: '100%', width: '100%' }}
                  whenCreated={(m) => {
                  console.log('MapView: whenCreated map, setting mapRef and running queued replays', (pendingReplayRef.current||[]).length);
                  mapRef.current = m;
                  try { m.invalidateSize(); } catch(e){}

                  if (pendingCenterRef.current) {
                    const c = pendingCenterRef.current;
                    try { m.flyTo([c.lat, c.lon], 14, { duration: 0.6 }); } catch { }
                    pendingCenterRef.current = null;
                  }
                  // run any queued replay animations (staggered)
                  try {
                    const pending = pendingReplayRef.current || [];
                    pending.forEach((p, idx) => {
                      const delay = idx * 300;
                      console.log('MapView: executing queued replay', idx, 'delay', delay, 'start', p.start, 'end', p.end);
                      setTimeout(() => {
                        try { animateHop(p.start, p.end, 1000); } catch (e) { console.error('animateHop queued error', e); }
                      }, delay);
                    });
                    pendingReplayRef.current = [];
                  } catch(e) { console.error('MapView: error running queued replays', e); }
                }}
                >
                  <TileLayer
                    attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
                    url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
                  />

                  <MapReady mapRef={mapRef} pendingReplayRef={pendingReplayRef} />

                  {/* Server markers */}
                  {servers.map((srv) => {
                    // Skip invalid server coordinates at 0,0
                    if (isZeroCoord(srv.latitude, srv.longitude)) return null;
                    const isRecent = Date.now() - new Date(srv.lastSeen).getTime() < RECENT_LINK_WINDOW_MS;
                    const icon = createServerIcon(isRecent);
                    return (
                      <Marker key={`server-${srv.id}`} position={[srv.latitude, srv.longitude]} icon={icon} title={srv.id} pane={'systemsPane'}>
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

                    const positions: [number, number][] = [
                      [unit.latestPosition.latitude, unit.latestPosition.longitude],
                      [link.serverLat, link.serverLong],
                    ];
                    return (
                      <Polyline
                        key={`link-${link.unitId}-${link.serverId}`}
                        positions={positions}
                        color={'#0ea5e9'}
                        dashArray={'6 6'}
                        weight={2}
                        opacity={0.7}
                        pane={'messagePane'}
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
                        {/* Unit tracks */}
                        {showTracks && unit.track.length > 1 && (
                          <Polyline
                            positions={unit.track.map(pos => [pos.latitude, pos.longitude] as [number, number])}
                            color={unit.unitType === 'buoy' ? '#3b82f6' : '#8b5cf6'}
                            weight={2}
                            opacity={0.6}
                            pane={'messagePane'}
                          />
                        )}

                        {/* Current position marker */}
                        <Marker
                        position={[unit.latestPosition.latitude, unit.latestPosition.longitude]}
                        icon={icon}
                        title={unit.unitId}
                        pane={'systemsPane'}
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
                <ErrorBoundary>
                <DeckMapViewLoader unitsGPSData={unitsGPSData} center={CHARLESTON_CENTER} />
                </ErrorBoundary>
              )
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
