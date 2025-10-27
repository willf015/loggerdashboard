import React, { useState, useEffect, useCallback, useRef } from "react";
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
// Deck/3D view removed — provide a harmless stub so existing conditional branches remain valid
const DeckMapViewLoader = (_props: any) => null;
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap, Tooltip } from 'react-leaflet';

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
import { RefreshCw, Loader2, AlertCircle, ExternalLink, Waves, Wind, Wifi, WifiOff, Check, Eye } from 'lucide-react';
import { getUnitIcon } from '@/components/unit/UnitSystemSettings';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useAuth } from '@/hooks/useAuth';
import { useDarkMode } from '@/hooks/useDarkMode';
import { authenticatedGet } from '@/lib/api';
import type { UnitGPSOverride } from '@/components/unit/UnitSystemSettings';
import { calculateBatteryPercentage, DEFAULT_DASHBOARD_CONFIG } from '@/types/dashboard-config';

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
  unitType: 'drifter' | 'buoy' | 'shore-station' | 'server';
  hasOverride?: boolean;
  messageCount?: number;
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
  time: string; // last time any message referenced this server for the unit
  lastSystemAt?: string; // last time a SystemMessage referenced this server for the unit
}

// Charleston, SC area coordinates
const CHARLESTON_CENTER: [number, number] = [32.7767, -79.9311];

// Charleston geofence boundaries (approximately 20-25 mile radius)
const CHARLESTON_GEOFENCE = {
  north: 32.95,
  south: 32.60,
  east: -79.65,
  west: -80.15
};

// Consider a message/link "recent" if within this many milliseconds
const RECENT_LINK_WINDOW_MS = 3 * 60 * 60 * 1000; // 3 hours

// Helper to detect invalid (0,0) GPS coordinates
const isZeroCoord = (lat: number, lon: number) => Math.abs(Number(lat)) < 1e-9 && Math.abs(Number(lon)) < 1e-9;

import { Link } from 'react-router-dom';
import { ArrowLeft, Settings } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
  DropdownMenuCheckboxItem,
} from '@/components/ui/dropdown-menu';

export default function MapViewContent({ showBack = false }: { showBack?: boolean }) {
  const { user } = useAuth();
  const { isDarkMode } = useDarkMode();
  const navigate = useNavigate();
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [unitsGPSData, setUnitsGPSData] = useState<UnitGPSData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  // GPS overrides feature removed per request
  const [servers, setServers] = useState<ServerNode[]>([]);
  const [links, setLinks] = useState<UnitToServerLink[]>([]);
  const [showTracks, setShowTracks] = useState(false);

  // Update dark mode map when dark mode changes
  useEffect(() => {
    setDarkModeMap(isDarkMode);
  }, [isDarkMode]);

  // Sync shared icons from server on mount so getUnitIcon has local cache
  useEffect(() => {
    (async () => {
      try {
        const resp = await authenticatedGet('/api/external-settings');
        if (!resp.ok) return;
        const all = await resp.json();
        if (!all || typeof all !== 'object') return;
        const savedIcons = localStorage.getItem('unitIcons');
        let icons: any[] = savedIcons ? JSON.parse(savedIcons) : [];
        const byId: Record<string, any> = Object.fromEntries(icons.map(i => [i.unitId, i]));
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
        }
        localStorage.setItem('unitIcons', JSON.stringify(Object.values(byId)));
      } catch (e) {
        console.debug('Failed to sync icons from settings:', e);
      }
    })();
  }, []);

  // Sensor display controls
  const [showSensors, setShowSensors] = useState<boolean>(false);
  const [showBattery, setShowBattery] = useState<boolean>(false);
  const [showWindSpeed, setShowWindSpeed] = useState<boolean>(false);
  const [showCurrent, setShowCurrent] = useState<boolean>(false);
  const [showWaveHeight, setShowWaveHeight] = useState<boolean>(false);
  const [showServerLinks, setShowServerLinks] = useState<boolean>(false);
  const [showCommsAnimations, setShowCommsAnimations] = useState<boolean>(true);
  const [serverLinksRecentOnly, setServerLinksRecentOnly] = useState<boolean>(false);
  const [showUnitStatus, setShowUnitStatus] = useState<boolean>(true);
  const [satelliteView, setSatelliteView] = useState<boolean>(false);
  const [darkModeMap, setDarkModeMap] = useState<boolean>(isDarkMode);
  const [sensorMinDetections, setSensorMinDetections] = useState<number>(1);
  const [sensorUnitFilter, setSensorUnitFilter] = useState<string>(''); // comma-separated list of unit IDs
  const [sensorsByUnit, setSensorsByUnit] = useState<Record<string, { detectionCount:number; pingCount:number; lineVoltage:number; raw:any }>>({});
  const [unitSearch, setUnitSearch] = useState<string>('');

  // Unit filter state
  const [visibleUnitTypes, setVisibleUnitTypes] = useState<Set<'buoy' | 'drifter' | 'shore-station' | 'server'>>(
    new Set(['buoy', 'drifter', 'shore-station', 'server'])
  );
  const [visibleStatuses, setVisibleStatuses] = useState<Set<'online' | 'offline'>>(
    new Set(['online', 'offline'])
  );
  const [showCharlestonGeofence, setShowCharlestonGeofence] = useState<boolean>(false);

  // LoRa Meshtastic state
  const [loraNodes, setLoraNodes] = useState<any[]>([]);
  const [loraStats, setLoraStats] = useState<any | null>(null);
  const [loraLoading, setLoraLoading] = useState(false);
  const [loraSearch, setLoraSearch] = useState<string>('');
  const [loraConnectionStatus, setLoraConnectionStatus] = useState<'connected' | 'disconnected' | 'error'>('disconnected');

  // Unit-specific LoRa nodes state
  const [selectedUnit, setSelectedUnit] = useState<string | null>(null);
  const [selectedUnitLoraNodes, setSelectedUnitLoraNodes] = useState<any[]>([]);
  const [selectedUnitLoraLoading, setSelectedUnitLoraLoading] = useState(false);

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

  // Refs to dedupe/coordinate trail animations to avoid stacking
  const trailsRef = useRef<Map<string, { layer: L.Polyline, fadeStart: number, fadeDuration: number, raf?: number }>>(new Map());
  const sensorsByUnitRef = useRef<Record<string, { detectionCount:number; pingCount:number; lineVoltage:number; raw:any }>>({});

  // Refs for cleanup and error handling
  const mountedRef = useRef(true);
  const controllerRef = useRef<AbortController | null>(null);

  // Helper to check if a unit is within the Charleston geofence
  const isWithinCharlestonGeofence = (lat: number, lon: number): boolean => {
    return lat >= CHARLESTON_GEOFENCE.south &&
           lat <= CHARLESTON_GEOFENCE.north &&
           lon >= CHARLESTON_GEOFENCE.west &&
           lon <= CHARLESTON_GEOFENCE.east;
  };

  // Helper to convert servers to UnitGPSData format for display in unit list
  const getServersAsUnits = (): UnitGPSData[] => {
    return servers.map(srv => ({
      unitId: `srv-${srv.id}`,
      latestPosition: {
        latitude: srv.latitude,
        longitude: srv.longitude,
        time: srv.lastSeen,
        isOverride: false
      },
      track: [],
      unitType: 'server' as const,
      hasOverride: false,
      messageCount: srv.count
    }));
  };

  // Helper to check if a node is sharing its data (has full decrypted info)
  const isNodeSharingData = (node: any): boolean => {
    // Nodes on your channel have full longName and shortName
    // Generic names like "Meshtastic !xxxx" or "Unknown" indicate encrypted/unavailable data
    if (!node.longName || !node.shortName) return false;

    // Check if it's a generic name pattern (node ID in name = encrypted)
    const isGenericName = node.longName.includes('Meshtastic ') ||
                         node.longName === 'Unknown' ||
                         node.longName.startsWith('!');

    return !isGenericName;
  };

  // Fetch LoRa Meshtastic data
  const fetchLoraData = useCallback(async () => {
    setLoraLoading(true);
    try {
      // Helper to fetch with timeout
      const fetchWithTimeout = async (url: string, timeoutMs = 5000) => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
        try {
          const response = await fetch(url, { signal: controller.signal });
          clearTimeout(timeoutId);
          return response;
        } catch (error) {
          clearTimeout(timeoutId);
          throw error;
        }
      };

      try {
        // Check connection status
        const statusResponse = await fetchWithTimeout('/api/meshtastic/status');
        if (statusResponse.ok) {
          const statusData = await statusResponse.json();
          setLoraConnectionStatus(statusData.connected ? 'connected' : 'disconnected');
        }
      } catch (error) {
        console.debug('Failed to fetch LoRa status:', error);
        setLoraConnectionStatus('error');
      }

      try {
        // Fetch nodes
        const nodesResponse = await fetchWithTimeout('/api/meshtastic/nodes');
        if (nodesResponse.ok) {
          const nodesData = await nodesResponse.json();
          // Filter to only show nodes sharing their data (on your channel)
          const nodesWithData = (nodesData.nodes || []).filter((node: any) => isNodeSharingData(node));
          setLoraNodes(nodesWithData);
        }
      } catch (error) {
        console.debug('Failed to fetch LoRa nodes:', error);
        setLoraNodes([]);
      }

      try {
        // Fetch network stats
        const statsResponse = await fetchWithTimeout('/api/meshtastic/network/stats');
        if (statsResponse.ok) {
          const statsData = await statsResponse.json();
          setLoraStats(statsData);
        }
      } catch (error) {
        console.debug('Failed to fetch LoRa stats:', error);
        setLoraStats(null);
      }
    } catch (error) {
      console.error('Unexpected error in fetchLoraData:', error);
    } finally {
      setLoraLoading(false);
    }
  }, []);

  // Fetch LoRa data on mount and periodically
  useEffect(() => {
    fetchLoraData();
    const interval = setInterval(fetchLoraData, 30000);
    return () => clearInterval(interval);
  }, [fetchLoraData]);

  // Navigation function
  const handleViewUnitDetails = (unitId: string) => {
    navigate(`/unit/${unitId}`);
  };

  // Helper function to get auth token for API calls
  const getAuthToken = () => {
    return localStorage.getItem('auth_token');
  };

  // Fetch LoRa nodes visible to a specific unit
  const fetchUnitLoraNodes = useCallback(async (unitId: string) => {
    setSelectedUnitLoraLoading(true);
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);
      try {
        const response = await fetch('/api/meshtastic/nodes', { signal: controller.signal });
        clearTimeout(timeoutId);
        if (response.ok) {
          const data = await response.json();
          // Filter to only show nodes sharing their data
          const nodesWithData = (data.nodes || []).filter((node: any) => isNodeSharingData(node));
          setSelectedUnitLoraNodes(nodesWithData);
        } else {
          setSelectedUnitLoraNodes([]);
        }
      } catch (error) {
        clearTimeout(timeoutId);
        throw error;
      }
    } catch (error) {
      console.debug('Failed to fetch unit LoRa nodes:', error);
      setSelectedUnitLoraNodes([]);
    } finally {
      setSelectedUnitLoraLoading(false);
    }
  }, []);

  // GPS overrides removed — keep a no-op function to avoid referencing errors
  const loadGPSOverrides = useCallback(() => {
    // intentionally no-op; overrides feature removed
  }, []);

  // Helper functions
  const getUnitType = (unitId: string): 'drifter' | 'buoy' | 'shore-station' => {
    if (!unitId || typeof unitId !== 'string') return 'shore-station';
    if (unitId.startsWith('1-')) return 'drifter';
    if (unitId.startsWith('2-')) return 'buoy';
    if (unitId.startsWith('3-')) return 'shore-station';
    return 'shore-station';
  };

  const getUnitDisplayName = (unitId: string): string => {
    if (unitId.startsWith('srv-')) return `Server ${unitId.substring(4)}`;
    const type = getUnitType(unitId);
    return type === 'buoy' ? `Buoy ${unitId}` : (type === 'drifter' ? `Drifter ${unitId}` : `Shore Station ${unitId}`);
  };

  // Small helper: produce a brief one-line summary for a unit's latest message (battery%, gps, sensor detections, or type)
  const getBriefForUnit = (unitId: string): string => {
    try {
      const allLogs: LogEntry[] = (logsRef.current && logsRef.current.length > 0) ? logsRef.current : logs;
      if (!allLogs || allLogs.length === 0) {
        // Fallback to sensor summary
        const s = sensorsByUnit[unitId];
        if (s && s.detectionCount != null) return `det ${s.detectionCount}`;
        return '-';
      }

      const unitLogs = allLogs.filter(l => l && l.origin && l.origin.id === unitId && l.msg);
      if (unitLogs.length === 0) {
        const s = sensorsByUnit[unitId];
        if (s && s.detectionCount != null) return `det ${s.detectionCount}`;
        return '-';
      }

      unitLogs.sort((a,b) => (new Date(b.server_received_at || b.time).getTime()) - (new Date(a.server_received_at || a.time).getTime()));
      const latest = unitLogs[0];
      const msg = latest.msg || {};

      if (msg.type_ === 'VoltageMessage') {
        if (msg.battery_percent != null) return `${Math.round(Number(msg.battery_percent))}%`;
        if (msg.battery != null) return `${Number(msg.battery).toFixed(2)}V`;
        if (msg.line_voltage != null) return `${Number(msg.line_voltage).toFixed(2)}V`;
      }

      if (msg.type_ === 'GpsMessage') {
        const lat = msg.latitude != null ? Number(msg.latitude) : (latest.origin && (latest as any).latitude ? Number((latest as any).latitude) : null);
        const lon = msg.longitude != null ? Number(msg.longitude) : (latest.origin && (latest as any).longitude ? Number((latest as any).longitude) : null);
        if (lat != null && lon != null) return `${lat.toFixed(3)}, ${lon.toFixed(3)}`;
        return 'GPS';
      }

      if (msg.type_ === 'RxLiveStatusMessage') {
        if (msg.detection_count != null) return `det ${msg.detection_count}`;
        if (msg.ping_count != null) return `pings ${msg.ping_count}`;
      }

      // Generic fallbacks
      if (msg.battery_percent != null) return `${Math.round(Number(msg.battery_percent))}%`;
      if (msg.detection_count != null) return `det ${msg.detection_count}`;
      if (msg.latitude != null && msg.longitude != null) return `${Number(msg.latitude).toFixed(3)}, ${Number(msg.longitude).toFixed(3)}`;

      return msg.type_ || '-';
    } catch (e) {
      return '-';
    }
  };

  // Compute status border color from last activity time
  const getUnitStatusBorderColor = (timeStr: string): string => {
    try {
      const ageMs = Date.now() - new Date(timeStr).getTime();
      const yellowMs = (DEFAULT_DASHBOARD_CONFIG.activityTimeoutConfig?.yellowThresholdMinutes || 15) * 60 * 1000;
      const redMs = (DEFAULT_DASHBOARD_CONFIG.activityTimeoutConfig?.redThresholdMinutes || 30) * 60 * 1000;
      if (ageMs < yellowMs) return '#10b981';
      if (ageMs < redMs) return '#f59e0b';
      return '#ef4444';
    } catch {
      return '#10b981';
    }
  };

  // Create custom markers for different unit types; now prefers dashboard/unit icons
  const createUnitIcon = (unitType: 'drifter' | 'buoy' | 'shore-station', isRecent: boolean = true, isOverride: boolean = false, unitId?: string, statusBorderColor?: string) => {
    const color = unitType === 'buoy' ? '#3b82f6' : (unitType === 'drifter' ? '#16a34a' : '#8b5cf6'); // blue buoys, green drifters, purple shore

    // Different styling for override positions
    const borderColor = isOverride ? '#f59e0b' : (statusBorderColor || '#10b981');
    const borderWidth = isOverride ? '4px' : '3px';
    const letter = unitType === 'buoy' ? 'B' : (unitType === 'drifter' ? 'D' : 'S');
    const displayLetter = isOverride ? '!' : letter; // Show exclamation for overrides

    // Try to use custom icon set in Unit settings
    try {
      if (unitId) {
        const custom = getUnitIcon(unitId);
        if (custom) {
          return L.divIcon({
            className: 'custom-marker',
            html: `
              <div style="width:22px;height:22px;border-radius:6px;border:${borderWidth} solid ${borderColor};overflow:hidden;box-shadow:0 1px 2px rgba(0,0,0,0.2);">
                <img src="${custom}" style="width:100%;height:100%;object-fit:cover;display:block;" />
              </div>
            `,
            iconSize: [22, 22],
            iconAnchor: [11, 11],
            popupAnchor: [0, -10]
          });
        }
      }
    } catch (e) {
      // ignore
    }

    // If buoy, use default buoy image (hardcoded)
    if (unitType === 'buoy') {
      const buoyUrl = 'https://cdn.builder.io/api/v1/image/assets%2Fbe3fca700613434a8d4f3b2920dcd7a4%2Fcdaeb2cea0e04b2d934b51e9e7338e2d?format=webp&width=800';
      return L.divIcon({
        className: 'custom-marker',
        html: `
          <div style="width:20px;height:20px;border-radius:6px;border:${borderWidth} solid ${borderColor};overflow:hidden;box-shadow:0 1px 2px rgba(0,0,0,0.2);background:${color};">
            <img src="${buoyUrl}" style="width:100%;height:100%;object-fit:cover;display:block;" />
          </div>
        `,
        iconSize: [20, 20],
        iconAnchor: [10, 10],
        popupAnchor: [0, -10]
      });
    }

    // Fallback letter marker
    return L.divIcon({
      className: 'custom-marker',
      html: `
        <div style="
          background-color: ${color};
          width: 18px;
          height: 18px;
          border-radius: 50%;
          border: ${borderWidth} solid ${borderColor};
          box-shadow: 0 1px 2px rgba(0,0,0,0.25);
          position: relative;
        ">
          <div style="
            position: absolute;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            color: white;
            font-size: 9px;
            font-weight: bold;
          ">${displayLetter}</div>
        </div>
      `,
      iconSize: [18, 18],
      iconAnchor: [9, 9],
      popupAnchor: [0, -10]
    });
  };

  // LoRa node marker icon
  const createLoraNodeIcon = (signalQuality: string = 'fair', isHighlighted: boolean = false) => {
    const colorMap: Record<string, string> = {
      excellent: '#10b981',
      good: '#3b82f6',
      fair: '#f59e0b',
      poor: '#ef4444'
    };
    const color = colorMap[signalQuality] || colorMap.fair;
    const borderColor = isHighlighted ? '#22c55e' : 'white';
    const borderWidth = isHighlighted ? '3px' : '2px';
    const boxShadow = isHighlighted ? '0 0 8px 2px rgba(34, 197, 94, 0.5)' : '0 1px 2px rgba(0,0,0,0.2)';

    return L.divIcon({
      className: 'custom-marker lora-marker',
      html: `
        <div style="
          background-color: ${color};
          width: 16px;
          height: 16px;
          border-radius: 50%;
          border: ${borderWidth} solid ${borderColor};
          box-shadow: ${boxShadow};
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
          ">◉</div>
        </div>
      `,
      iconSize: [16, 16],
      iconAnchor: [8, 8],
      popupAnchor: [0, -10]
    });
  };

  // Helper to get signal quality from SNR
  const getSignalQualityFromSNR = (snr: number): string => {
    if (snr >= 10) return 'excellent';
    if (snr >= 5) return 'good';
    if (snr >= 0) return 'fair';
    return 'poor';
  };

  // Server marker icon
  const createServerIcon = (isRecent: boolean = true) => {
    const color = '#10b981';
    // Reduce ripple spread only (keep original opacity)
    const borderGlow = isRecent ? '0 0 0 2px rgba(16,185,129,0.22)' : '0 0 0 2px rgba(148,163,184,0.22)';
    return L.divIcon({
      className: 'custom-marker',
      html: `
        <div style="
          background-color: ${color};
          width: 20px;
          height: 20px;
          border-radius: 4px;
          border: 2px solid white;
          box-shadow: 0 1px 2px rgba(0,0,0,0.2), ${borderGlow};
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
      iconSize: [18, 18],
      iconAnchor: [9, 9],
      popupAnchor: [0, -10]
    });
  };

  // GPS overrides feature removed ��� no local overrides are loaded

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
      unitType: 'drifter' | 'buoy' | 'shore-station';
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

    // Overrides removed �� relying solely on log GPS data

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
          hasOverride ? '�� OVERRIDE' : '📡 GPS'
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
      console.log(`���� No GPS data for ${unitId}`);
    }
    });

    console.log(`�� Total units with GPS data: ${result.length}`, result.map(u => `${u.unitId}${u.hasOverride ? '🔧' : ''}`));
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

      // Prefer Flask receipt time if present to avoid mismatches with dashboard recency
      const tsStr = (log as any).server_received_at || (log as any).serverReceivedAt || log.time;
      const ts = new Date(tsStr).getTime();
      const isSystem = (log as any).msg?.type_ === 'SystemMessage';

      // Skip invalid zero coordinates
      if (serverId && !Number.isNaN(lat) && !Number.isNaN(lon) && !isZeroCoord(lat, lon)) {
        const existing = serverMap.get(serverId);
        const existingTs = existing ? new Date(existing.lastSeen).getTime() : -Infinity;
        if (!existing || ts >= existingTs) {
          serverMap.set(serverId, {
            id: serverId,
            latitude: lat,
            longitude: lon,
            lastSeen: tsStr,
            count: (existing?.count || 0) + 1,
          });
        } else {
          const updated = { ...existing, count: existing.count + 1 };
          serverMap.set(serverId, updated);
        }

        if (log.origin?.id) {
          const key = `${log.origin.id}|${serverId}`;
          const existingLink = linkMap.get(key);
          const existingLinkTs = existingLink ? new Date(existingLink.time).getTime() : -Infinity;
          const lastSystemAt = (() => {
            if (isSystem) return tsStr;
            return existingLink?.lastSystemAt || undefined;
          })();
          if (!existingLink || ts >= existingLinkTs) {
            linkMap.set(key, {
              unitId: log.origin.id,
              serverId,
              serverLat: lat,
              serverLong: lon,
              time: tsStr,
              lastSystemAt,
            });
          } else if (isSystem && existingLink) {
            // Update only lastSystemAt when a newer system message arrives
            linkMap.set(key, { ...existingLink, lastSystemAt: tsStr });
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
        response = await authenticatedGet("/api/external-logs", { signal: controller.signal, cache: 'no-cache', headers: { 'X-Silent': '1' } });
      } catch (fetchErr) {
        // Normalize network errors for consistent downstream handling and continue with empty data
        const msg = fetchErr instanceof Error ? fetchErr.message : String(fetchErr);
        console.warn('MapView: Network fetch failed:', msg, fetchErr);
        if (!silent) setError("Unable to connect to GPS data service. " + msg);
        // create a dummy empty response to allow downstream handling
        response = {
          ok: false,
          status: 0,
          statusText: msg,
          headers: new Headers({ 'Content-Type': 'application/json', 'X-Network-Error': 'true' }),
          async json() { return []; },
          async text() { return JSON.stringify({ error: msg }); }
        } as unknown as Response;
      }

      // Clear timeout on successful response
      if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = null;
      }

      if (!response.ok) {
        if (response.status === 0) {
          // Network/fetch failure — log and continue with empty dataset rather than throwing
          console.warn('MapView: Network error while fetching logs, continuing with empty data');
          const data: any[] = [];
          console.log("Map View: Received 0 log entries (network error)");

          // Only update state if component is still mounted
          if (!mountedRef.current) return;

          // ensure logs state is empty
          setLogs(data);
          logsRef.current = data;

          // process with empty data
          const gpsData = processGPSData(data);
          setUnitsGPSData(gpsData);
          unitsRef.current = gpsData;

          // and return early from this fetch
          if (controllerRef.current === controller) controllerRef.current = null;
          if (!silent) setLoading(false);
          return;
        }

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

      // Process latest sensor/voltage messages per unit (RxLiveStatusMessage, VoltageMessage, or any message carrying voltage/battery_percent/battery)
      const sensorMap: Record<string, { detectionCount:number; pingCount:number; lineVoltage:number; raw:any }> = {};
      try {
        const sensorMsgs = allLogs.filter(l => l.msg && l.origin?.id && (
          l.msg.type_ === 'RxLiveStatusMessage' ||
          l.msg.type_ === 'VoltageMessage' ||
          l.msg.line_voltage != null ||
          l.msg.battery_percent != null ||
          l.msg.battery != null
        ));
        sensorMsgs.sort((a,b) => (new Date(b.server_received_at || b.time).getTime()) - (new Date(a.server_received_at || a.time).getTime()));

        sensorMsgs.forEach(m => {
          const id = m.origin!.id;
          const detectionCount = parseInt(m.msg?.detection_count || '0') || 0;
          const pingCount = parseInt(m.msg?.ping_count || '0') || 0;

          // Determine voltage: prefer explicit battery field, then line_voltage
          const explicitBattery = m.msg?.battery != null ? Number(m.msg.battery) : null;
          const lineVoltage = m.msg?.line_voltage != null ? Number(m.msg.line_voltage) : null;
          const bp = m.msg?.battery_percent != null ? Number(m.msg.battery_percent) : null;

          const computedLineVoltage = explicitBattery != null && !Number.isNaN(explicitBattery) ? explicitBattery : (lineVoltage != null && !Number.isNaN(lineVoltage) ? lineVoltage : (bp != null && !Number.isNaN(bp) ? (bp/100)*DEFAULT_DASHBOARD_CONFIG.batteryConfig.voltageRanges.full.max : 0));

          if (!sensorMap[id]) {
            sensorMap[id] = {
              detectionCount,
              pingCount,
              lineVoltage: computedLineVoltage || 0,
              raw: m.msg
            };
          } else {
            // merge: prefer existing detectionCount if present (RxLive preferred), but update voltage/raw when available
            if ((sensorMap[id].lineVoltage === 0 || sensorMap[id].raw == null) && computedLineVoltage) {
              sensorMap[id].lineVoltage = computedLineVoltage;
              sensorMap[id].raw = sensorMap[id].raw || m.msg;
            }
            // if the existing entry doesn't have detectionCount (0) but this message does, update
            if ((sensorMap[id].detectionCount || 0) === 0 && detectionCount > 0) {
              sensorMap[id].detectionCount = detectionCount;
            }
            if ((sensorMap[id].pingCount || 0) === 0 && pingCount > 0) {
              sensorMap[id].pingCount = pingCount;
            }
          }
        });
      } catch (e) { /* ignore parsing errors */ }

      // update sensors state only when changed
      try {
        const prev = sensorsByUnitRef.current || {};
        if (JSON.stringify(Object.keys(prev)) !== JSON.stringify(Object.keys(sensorMap)) || JSON.stringify(prev).slice(0,200) !== JSON.stringify(sensorMap).slice(0,200)) {
          setSensorsByUnit(sensorMap);
          sensorsByUnitRef.current = sensorMap;
        }
      } catch (e) {
        setSensorsByUnit(sensorMap);
        sensorsByUnitRef.current = sensorMap;
      }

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
        const reason = 'Component unmounted';
        // In development, avoid aborting to prevent noisy fetch errors from dev tooling wrappers
        if (import.meta.env && import.meta.env.DEV) {
          controllerRef.current = null;
        } else {
          try { controllerRef.current.abort(reason); } catch {}
          controllerRef.current = null;
        }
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
        if (ageMs < 20000 && showCommsAnimations) {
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
  }, [links, unitsGPSData, showCommsAnimations]);

  // Insert highlight CSS once
  useEffect(() => {
    try {
      if (!document.getElementById('map-hop-highlight-style')) {
        const s = document.createElement('style');
        s.id = 'map-hop-highlight-style';
        s.innerHTML = `
        .recent-hop-highlight { box-shadow: 0 0 12px 8px rgba(251,146,60,0.85) !important; transform: scale(1.2); transition: box-shadow 0.25s ease, transform 0.25s ease; }
        .fading-hop-line { stroke-linecap: round; transition: stroke-opacity 0.5s linear; }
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

    // animate with a stagger so it's not overwhelming (but only if animations are enabled)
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
        if (showCommsAnimations) {
          pendingReplayRef.current.push({ start, end, unitId: link.unitId, serverId: link.serverId });
        }
      } else {
        if (showCommsAnimations) {
          setTimeout(() => {
            console.log('MapView: timeout fired for', link.unitId, '->', link.serverId, 'mapRef?', !!mapRef.current);
            try { animateHop(start, end, 1000); } catch (e) { console.error('animateHop error', e); }
          }, delay);
        }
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
  }, [links, unitsGPSData, viewMode, showCommsAnimations]);

  // animate a small circle moving from unit -> server and draw a fading solid line behind it
  const animateHop = (start: [number, number], end: [number, number], duration = 900) => {
    const map = mapRef.current;
    if (!map) return;

    // helper to create a stable key for this link (rounded coords)
    const key = `${start[0].toFixed(5)}|${start[1].toFixed(5)}|${end[0].toFixed(5)}|${end[1].toFixed(5)}`;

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

    // either reuse an existing trail or create a new one
    let drawLineMeta = trailsRef.current.get(key);
    if (!drawLineMeta) {
      const layer = L.polyline([start, start], {
        color: '#fb923c',
        weight: 3,
        opacity: 1,
        pane: 'animationPane',
        className: 'fading-hop-line'
      }).addTo(map);
      drawLineMeta = { layer, fadeStart: performance.now(), fadeDuration: 5 * 60 * 1000 };
      trailsRef.current.set(key, drawLineMeta);

      // start fade loop for this trail
      const fadeLoop = () => {
        try {
          const meta = trailsRef.current.get(key);
          if (!meta) return;
          const elapsed = performance.now() - meta.fadeStart;
          const ratio = Math.min(1, elapsed / meta.fadeDuration);
          const opacity = Math.max(0, 1 - ratio);
          try { meta.layer.setStyle({ opacity }); } catch (e) {}
          if (ratio < 1) {
            meta.raf = requestAnimationFrame(fadeLoop);
          } else {
            try { map.removeLayer(meta.layer); } catch (e) {}
            trailsRef.current.delete(key);
          }
        } catch (e) {}
      };
      drawLineMeta.raf = requestAnimationFrame(fadeLoop);
    } else {
      // reset existing trail opacity and fadeStart
      try { drawLineMeta.layer.setStyle({ opacity: 1 }); } catch (e) {}
      drawLineMeta.fadeStart = performance.now();
      drawLineMeta.layer.setLatLngs([start, start]);
    }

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
        drawLineMeta!.layer.setLatLngs([start, [curLat, curLng]]);
      } catch (e) {}

      if (t < 1) {
        requestAnimationFrame(step);
      } else {
        // finalize the drawn line to the true end position
        try { drawLineMeta!.layer.setLatLngs([start, end]); } catch (e) {}

        // No additional glow overlay — keep only the main fading trail to avoid stacking visual effects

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
    if (!showCommsAnimations) return;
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
    <div className="space-y-4 md:space-y-3 overflow-x-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pt-2 pb-2 relative z-50">
        <div className="flex items-center space-x-3">
          {showBack && (
            <Link to="/">
              <Button variant="ghost" size="sm" className="flex items-center space-x-2">
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </Button>
            </Link>
          )}

          <div className="hidden md:block">
            <div className="flex items-center space-x-3">
              <img
                src="https://cdn.builder.io/api/v1/image/assets%2Fbe3fca700613434a8d4f3b2920dcd7a4%2F2ee936fe9bd1446b988f19a386a853f9?format=webp&width=800"
                alt="CHS TIDE logo"
                className="w-8 h-8 rounded-full ring-1 ring-slate-200 dark:ring-slate-700 object-cover"
              />
              <div>
                <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">CHS TIDE</h1>
                <p className="text-slate-600 dark:text-slate-400 mt-1">Real time monitoring of all units and LOS networking.</p>
              </div>
            </div>
          </div>
        </div>
        
        <div className="hidden md:flex items-center space-x-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="flex items-center space-x-2"
              >
                <Settings className="w-4 h-4" />
                <span>Settings</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-56 z-[999]">
              <DropdownMenuLabel>Map Options</DropdownMenuLabel>
              <DropdownMenuSeparator />

              <DropdownMenuItem onClick={() => { replayLatestHopsNow(); }}>
                <RefreshCw className="w-4 h-4 mr-2" />
                <span>Play Recent Hops</span>
              </DropdownMenuItem>

              <DropdownMenuSeparator />
              <DropdownMenuLabel>Configuration</DropdownMenuLabel>

              <DropdownMenuCheckboxItem
                checked={satelliteView}
                onCheckedChange={setSatelliteView}
              >
                <span>Satellite View</span>
              </DropdownMenuCheckboxItem>

              <DropdownMenuCheckboxItem
                checked={darkModeMap}
                onCheckedChange={setDarkModeMap}
                disabled={satelliteView}
              >
                <span>Dark Mode Map</span>
              </DropdownMenuCheckboxItem>
            </DropdownMenuContent>
          </DropdownMenu>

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
                  <li>Try refreshing the page</li>
                </ul>
              </div>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {/* Map */}
      <Card className="border-0 shadow-none bg-transparent">
        <CardHeader className="hidden p-0" />
        <CardContent className="p-0">
          <div className="h-[65vh] md:h-[calc(100vh-112px)] lg:h-[calc(100vh-96px)] w-full rounded-xl overflow-hidden ring-1 ring-slate-200 dark:ring-slate-700 relative flex">

            {/* Left interactive panel (over map) */}
            <Card className="hidden md:flex w-72 flex-shrink-0 flex-col h-full rounded-xl shadow-md ring-1 ring-slate-200 dark:ring-slate-700 bg-white/80 dark:bg-slate-900/70 backdrop-blur">
              <Tabs defaultValue="units" className="flex flex-col h-full w-full">
                <CardHeader className="p-3">
                  <TabsList className="w-full grid grid-cols-3 gap-2 bg-muted p-1 rounded-md">
                    <TabsTrigger className="rounded-md border border-slate-200 dark:border-slate-700 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground" value="units">Units</TabsTrigger>
                    <TabsTrigger className="rounded-md border border-slate-200 dark:border-slate-700 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground" value="sensors">Sensors</TabsTrigger>
                    <TabsTrigger className="rounded-md border border-slate-200 dark:border-slate-700 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground" value="comms">Comms</TabsTrigger>
                  </TabsList>
                </CardHeader>
                <CardContent className="p-3 space-y-3 flex-1 overflow-hidden">
                  <TabsContent value="units" className="space-y-3 h-full">
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Unit Type</div>
                      <div className="space-y-1 pl-2">
                        {(['buoy', 'drifter', 'shore-station', 'server'] as const).map((type) => {
                          const Icon = type === 'buoy' ? Waves : (type === 'drifter' ? Wind : (type === 'server' ? AlertCircle : AlertCircle));
                          return (
                            <label key={type} className="flex items-center gap-2 cursor-pointer text-xs hover:bg-slate-100 dark:hover:bg-slate-700 p-1.5 rounded transition-colors">
                              <input
                                type="checkbox"
                                checked={visibleUnitTypes.has(type)}
                                onChange={(e) => {
                                  const newTypes = new Set(visibleUnitTypes);
                                  if (e.target.checked) {
                                    newTypes.add(type);
                                  } else {
                                    newTypes.delete(type);
                                  }
                                  setVisibleUnitTypes(newTypes);
                                }}
                                className="rounded w-3.5 h-3.5 cursor-pointer"
                              />
                              <Icon className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                              <span className="capitalize">{type === 'server' ? 'Server' : type}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Status</div>
                      <div className="space-y-1 pl-2">
                        {(['online', 'offline'] as const).map((status) => {
                          const Icon = status === 'online' ? Wifi : WifiOff;
                          const color = status === 'online' ? 'text-green-600 dark:text-green-400' : 'text-slate-600 dark:text-slate-400';
                          return (
                            <label key={status} className="flex items-center gap-2 cursor-pointer text-xs hover:bg-slate-100 dark:hover:bg-slate-700 p-1.5 rounded transition-colors">
                              <input
                                type="checkbox"
                                checked={visibleStatuses.has(status)}
                                onChange={(e) => {
                                  const newStatuses = new Set(visibleStatuses);
                                  if (e.target.checked) {
                                    newStatuses.add(status);
                                  } else {
                                    newStatuses.delete(status);
                                  }
                                  setVisibleStatuses(newStatuses);
                                }}
                                className="rounded w-3.5 h-3.5 cursor-pointer"
                              />
                              <Icon className={`w-4 h-4 ${color}`} />
                              <span className="capitalize">{status}</span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                    <div className="space-y-2">
                      <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">Display</div>
                      <div className="space-y-1 pl-2">
                        <label className="flex items-center gap-2 cursor-pointer text-xs hover:bg-slate-100 dark:hover:bg-slate-700 p-1.5 rounded transition-colors">
                          <input
                            type="checkbox"
                            checked={showBattery}
                            onChange={(e) => setShowBattery(e.target.checked)}
                            className="rounded w-3.5 h-3.5 cursor-pointer"
                          />
                          <Eye className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                          <span>Show Battery %</span>
                        </label>
                        <label className="flex items-center gap-2 cursor-pointer text-xs hover:bg-slate-100 dark:hover:bg-slate-700 p-1.5 rounded transition-colors">
                          <input
                            type="checkbox"
                            checked={showCharlestonGeofence}
                            onChange={(e) => setShowCharlestonGeofence(e.target.checked)}
                            className="rounded w-3.5 h-3.5 cursor-pointer"
                          />
                          <AlertCircle className="w-4 h-4 text-slate-600 dark:text-slate-400" />
                          <span>Charleston Area Only</span>
                        </label>
                      </div>
                    </div>
                  </TabsContent>

                  <TabsContent value="sensors" className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                      <Button
                        variant={showSensors ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setShowSensors(s => !s)}
                        className="w-full"
                      >
                        Rx-LIVE
                      </Button>
                      <Button
                        variant={showBattery ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setShowBattery(s => !s)}
                        className="w-full"
                      >
                        Battery (%)
                      </Button>
                      <Button
                        variant={showWindSpeed ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setShowWindSpeed(s => !s)}
                        className="w-full"
                      >
                        Wind Speed
                      </Button>
                      <Button
                        variant={showCurrent ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setShowCurrent(s => !s)}
                        className="w-full"
                      >
                        Current
                      </Button>
                      <Button
                        variant={showWaveHeight ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setShowWaveHeight(s => !s)}
                        className="w-full"
                      >
                        Wave Height
                      </Button>
                    </div>

                    {showBattery && (() => {
                      const batteryUnits = Object.entries(sensorsByUnit || {}).map(([id, s]) => {
                        const bp = s?.raw?.battery_percent != null ? Number(s.raw.battery_percent) : null;
                        const lv = s?.raw?.battery != null ? Number(s.raw.battery) : (s?.raw?.line_voltage != null ? Number(s.raw.line_voltage) : (s?.lineVoltage != null ? Number(s.lineVoltage) : null));
                        let pct: number | null = null;
                        if (bp != null && !Number.isNaN(bp)) pct = Math.round(bp);
                        else if (lv != null && !Number.isNaN(lv)) {
                          const calc = calculateBatteryPercentage(lv, DEFAULT_DASHBOARD_CONFIG.batteryConfig);
                          pct = calc != null ? Math.round(calc) : null;
                        }
                        return { id, bp, lv, pct };
                      }).filter(u => u.pct != null);

                      const logsData: any[] = (logsRef && logsRef.current) ? logsRef.current : [];
                      const voltageMsgUnits = new Set<string>();
                      const rxLiveUnits = new Set<string>();
                      try {
                        logsData.forEach(l => {
                          if (!l || !l.msg || !l.origin?.id) return;
                          const id = l.origin.id;
                          if (l.msg.type_ === 'VoltageMessage' && l.msg.battery != null) voltageMsgUnits.add(id);
                          if (l.msg.line_voltage != null || l.msg.battery_percent != null || l.msg.battery != null) voltageMsgUnits.add(id);
                          if (l.msg.type_ === 'RxLiveStatusMessage') rxLiveUnits.add(id);
                        });
                      } catch (e) { }

                      return (
                        <div className="text-sm">
                          <div className="font-medium">Units with battery data: {batteryUnits.length}</div>
                          <div className="max-h-24 overflow-auto mt-1 text-xs text-slate-700 dark:text-slate-300">
                            {batteryUnits.length === 0 && <div className="text-xs text-slate-500">No battery data found in recent logs.</div>}
                            {batteryUnits.slice(0,20).map(u => (
                              <div key={u.id} className="py-0.5">{u.id}: {u.bp != null ? `${Math.round(u.bp)}%` : `${(u.lv || 0).toFixed(2)}V (${u.pct}%)`}</div>
                            ))}
                          </div>

                          <div className="mt-2 text-xs text-slate-500">
                            <div>Voltage messages seen in logs: {Array.from(voltageMsgUnits).join(', ') || 'None'}</div>
                            <div>Rx-LIVE messages seen in logs: {Array.from(rxLiveUnits).join(', ') || 'None'}</div>
                          </div>
                        </div>
                      );
                    })()}

                    {showWindSpeed && (
                      <div className="text-sm p-2 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                        <div className="font-medium text-slate-900 dark:text-slate-100 mb-2">Wind Speed</div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">
                          <div className="py-2 text-slate-500 dark:text-slate-500">No wind speed data available yet</div>
                        </div>
                      </div>
                    )}

                    {showCurrent && (
                      <div className="text-sm p-2 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                        <div className="font-medium text-slate-900 dark:text-slate-100 mb-2">Current</div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">
                          <div className="py-2 text-slate-500 dark:text-slate-500">No current data available yet</div>
                        </div>
                      </div>
                    )}

                    {showWaveHeight && (
                      <div className="text-sm p-2 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                        <div className="font-medium text-slate-900 dark:text-slate-100 mb-2">Wave Height</div>
                        <div className="text-xs text-slate-600 dark:text-slate-400">
                          <div className="py-2 text-slate-500 dark:text-slate-500">No wave height data available yet</div>
                        </div>
                      </div>
                    )}
                  </TabsContent>

                  <TabsContent value="comms" className="space-y-3 h-full flex flex-col">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">Message Animations</span>
                      <Button
                        variant={showCommsAnimations ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setShowCommsAnimations(s => !s)}
                        className="h-7 px-3 text-xs"
                      >
                        {showCommsAnimations ? 'On' : 'Off'}
                      </Button>
                    </div>
                    {/* Sub-tabs for communications protocols */}
                    <Tabs defaultValue="lora" className="flex flex-col h-full">
                      <TabsList className="w-full grid grid-cols-3 gap-1 bg-muted p-1 rounded-md">
                        <TabsTrigger className="rounded-md border border-slate-200 dark:border-slate-700 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground text-xs" value="lora">LoRa</TabsTrigger>
                        <TabsTrigger className="rounded-md border border-slate-200 dark:border-slate-700 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground text-xs" value="meshrider">MeshRider</TabsTrigger>
                        <TabsTrigger className="rounded-md border border-slate-200 dark:border-slate-700 data-[state=active]:bg-primary data-[state=active]:text-primary-foreground text-xs" value="mpu5">MPU5</TabsTrigger>
                      </TabsList>

                      <TabsContent value="lora" className="space-y-3 h-full overflow-auto">
                    {loraConnectionStatus === 'error' && (
                      <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-2 text-xs text-red-700 dark:text-red-300">
                        Unable to connect to LoRa network
                      </div>
                    )}

                    {loraStats && (
                      <div className="space-y-2 text-xs">
                        <div className="p-2 bg-slate-100 dark:bg-slate-800 rounded-lg space-y-1">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">Quick Stats</div>
                          <div className="text-slate-700 dark:text-slate-300">
                            <div>• {loraStats.total_nodes} Active Nodes</div>
                            <div>• Avg Signal: {(loraStats.average_snr || 0).toFixed(1)} dB SNR</div>
                            <div>• Avg RSSI: {(loraStats.average_rssi || 0).toFixed(0)} dBm</div>
                            <div>• Positioned: {loraStats.nodes_with_position}/{loraStats.total_nodes}</div>
                          </div>
                        </div>
                      </div>
                    )}

                    <div>
                      <Input
                        placeholder="Search nodes..."
                        value={loraSearch}
                        onChange={(e) => setLoraSearch(e.target.value)}
                        className="h-8 text-xs"
                      />
                    </div>

                    <div className="flex-1 overflow-auto px-2 space-y-1">
                      {loraNodes.filter(node => {
                        if (!loraSearch) return true;
                        const s = loraSearch.toLowerCase();
                        return (node.longName?.toLowerCase().includes(s) ||
                                node.shortName?.toLowerCase().includes(s) ||
                                node.id?.toLowerCase().includes(s));
                      }).slice(0, 15).map(node => {
                        const quality = getSignalQualityFromSNR(node.snr || 0);
                        const qualityLabel = quality === 'excellent' ? '✓✓' : quality === 'good' ? '✓' : quality === 'fair' ? '~' : '✗';
                        return (
                          <div
                            key={node.id}
                            className="p-1.5 rounded bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer text-xs"
                            onClick={() => {
                              if (node.position && mapRef.current) {
                                mapRef.current.flyTo([node.position.latitude, node.position.longitude], 14, { duration: 0.6 });
                              }
                            }}
                          >
                            <div className="flex items-start justify-between">
                              <div className="flex-1 min-w-0">
                                <div className="font-medium text-slate-900 dark:text-slate-100 truncate">{node.longName}</div>
                                <div className="text-slate-500 dark:text-slate-400 truncate">{node.shortName}</div>
                                {node.position && node.position.latitude != null && node.position.longitude != null && (
                                  <div className="text-slate-500 dark:text-slate-400 text-xs mt-1">
                                    {(node.position.latitude || 0).toFixed(4)}, {(node.position.longitude || 0).toFixed(4)}
                                  </div>
                                )}
                              </div>
                              <div className="flex-shrink-0 ml-1 text-right">
                                <div className={`text-xs font-semibold ${
                                  quality === 'excellent' ? 'text-green-600 dark:text-green-400' :
                                  quality === 'good' ? 'text-blue-600 dark:text-blue-400' :
                                  quality === 'fair' ? 'text-yellow-600 dark:text-yellow-400' :
                                  'text-red-600 dark:text-red-400'
                                }`}>
                                  {qualityLabel}
                                </div>
                                <div className="text-slate-500 dark:text-slate-400">{(node.snr || 0).toFixed(1)}dB</div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                      {loraNodes.length === 0 && !loraLoading && (
                        <div className="text-xs text-slate-500 dark:text-slate-400 text-center py-4">No nodes available</div>
                      )}
                    </div>
                      </TabsContent>

                      <TabsContent value="meshrider" className="space-y-3 h-full flex items-center justify-center">
                        <div className="text-center text-slate-500 dark:text-slate-400">
                          <div className="text-sm font-medium">MeshRider</div>
                          <div className="text-xs mt-1">Coming soon</div>
                        </div>
                      </TabsContent>

                      <TabsContent value="mpu5" className="space-y-3 h-full flex items-center justify-center">
                        <div className="text-center text-slate-500 dark:text-slate-400">
                          <div className="text-sm font-medium">MPU5</div>
                          <div className="text-xs mt-1">Coming soon</div>
                        </div>
                      </TabsContent>
                    </Tabs>
                  </TabsContent>
                </CardContent>
              </Tabs>
            </Card>


            {unitsGPSData.length > 0 ? (
              (viewMode === 'leaflet') ? (
                <MapContainer
                  center={CHARLESTON_CENTER}
                  zoom={11}
                  className="flex-1 min-w-0"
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
                  {satelliteView ? (
                    <TileLayer
                      attribution='Tiles &copy; Esri — Source: Esri, Maxar, Earthstar Geographics, and the GIS User Community'
                      url="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}"
                    />
                  ) : darkModeMap ? (
                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
                      url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                    />
                  ) : (
                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
                      url="https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png"
                    />
                  )}

                  <MapReady mapRef={mapRef} pendingReplayRef={pendingReplayRef} />

                  {/* Server markers */}
                  {visibleUnitTypes.has('server') && servers.map((srv) => {
                    // Skip invalid server coordinates at 0,0
                    if (isZeroCoord(srv.latitude, srv.longitude)) return null;
                    const isRecent = Date.now() - new Date(srv.lastSeen).getTime() < RECENT_LINK_WINDOW_MS;
                    const icon = createServerIcon(isRecent);
                    return (
                      <Marker key={`server-${srv.id}`} position={[srv.latitude, srv.longitude]} icon={icon} title={srv.id} pane={'systemsPane'}>
                        <Popup>
                          <div className="space-y-1 text-sm">
                            <div className="font-semibold">Server {srv.id}</div>
                            <div>Lat: {(srv.latitude || 0).toFixed(6)}</div>
                            <div>Lng: {(srv.longitude || 0).toFixed(6)}</div>
                            <div>Last Seen: {new Date(srv.lastSeen).toLocaleString()}</div>
                            <div className="text-xs text-muted-foreground">Messages: {srv.count}</div>
                          </div>
                        </Popup>
                      </Marker>
                    );
                  })}

                  {/* Unit-to-server links (dashed) */}
                  {showServerLinks && links.map((link) => {
                    const unit = unitsGPSData.find(u => u.unitId === link.unitId);
                    if (!unit) return null;

                    // Skip links where either endpoint is invalid 0,0
                    if (isZeroCoord(unit.latestPosition.latitude, unit.latestPosition.longitude) || isZeroCoord(link.serverLat, link.serverLong)) return null;

                    // If "Recent (3h)" is enabled, show only links with any message within recent window
                    if (serverLinksRecentOnly) {
                      const linkTs = new Date(link.time).getTime();
                      if (!Number.isFinite(linkTs) || (Date.now() - linkTs) > RECENT_LINK_WINDOW_MS) {
                        return null;
                      }
                    }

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

                  {/* LoRa mesh node markers - only show when LoRa tab might be active, but rendered for map display */}
                  {/* Connection lines from selected unit to visible nodes */}
                  {selectedUnit && selectedUnitLoraNodes.map((node) => {
                    const selectedUnitData = unitsGPSData.find(u => u.unitId === selectedUnit);
                    if (!selectedUnitData || !node.position || node.position.latitude == null || node.position.longitude == null) return null;

                    const quality = (node.snr || 0);
                    let lineColor = '#ef4444'; // poor
                    if (quality >= 7) lineColor = '#10b981'; // excellent
                    else if (quality >= 4) lineColor = '#3b82f6'; // good
                    else if (quality >= 0) lineColor = '#f59e0b'; // fair

                    return (
                      <Polyline
                        key={`connection-${selectedUnit}-${node.id}`}
                        positions={[
                          [selectedUnitData.latestPosition.latitude, selectedUnitData.latestPosition.longitude],
                          [node.position.latitude, node.position.longitude]
                        ]}
                        color={lineColor}
                        weight={2}
                        opacity={0.6}
                        dashArray="5, 5"
                        pane={'messagePane'}
                      >
                        <Popup>
                          <div className="space-y-2 text-sm">
                            <div className="font-semibold">Connection Data</div>
                            <div className="border-t pt-2">
                              <div className="text-xs font-medium text-slate-600 dark:text-slate-400">From</div>
                              <div>{selectedUnit}</div>
                            </div>
                            <div className="border-t pt-2">
                              <div className="text-xs font-medium text-slate-600 dark:text-slate-400">To</div>
                              <div className="font-medium">{node.longName}</div>
                              <div className="text-xs text-slate-500">{node.shortName}</div>
                            </div>
                            <div className="border-t pt-2">
                              <div className="text-xs font-medium text-slate-600 dark:text-slate-400">Signal Quality</div>
                              <div>SNR: <span className="font-medium">{(node.snr || 0).toFixed(1)} dB</span></div>
                              <div>RSSI: <span className="font-medium">{(node.rssi || 0).toFixed(0)} dBm</span></div>
                            </div>
                            <div className="border-t pt-2">
                              <div className="text-xs font-medium text-slate-600 dark:text-slate-400">Last Heard</div>
                              <div className="text-xs">{new Date((node.lastHeard || 0) * 1000).toLocaleString()}</div>
                            </div>
                          </div>
                        </Popup>
                      </Polyline>
                    );
                  })}

                  {loraNodes.map((node) => {
                    if (!node.position || node.position.latitude == null || node.position.longitude == null || isZeroCoord(node.position.latitude, node.position.longitude)) return null;

                    // Check if this node is visible to the selected unit
                    const isVisibleToSelectedUnit = selectedUnit && selectedUnitLoraNodes.some(n => n.id === node.id);

                    const quality = getSignalQualityFromSNR(node.snr || 0);
                    const icon = createLoraNodeIcon(quality, isVisibleToSelectedUnit);
                    return (
                      <Marker
                        key={`lora-${node.id}`}
                        position={[node.position.latitude, node.position.longitude]}
                        icon={icon}
                        title={node.longName}
                        pane={'systemsPane'}
                      >
                        <Popup>
                          <div className="space-y-2 text-sm">
                            <div className="font-semibold">{node.longName}</div>
                            <div className="text-xs text-slate-600">{node.shortName} ({node.hwModel})</div>
                            <div className="space-y-1">
                              <div><strong>Position:</strong></div>
                              <div>Lat: {(node.position.latitude || 0).toFixed(6)}</div>
                              <div>Lng: {(node.position.longitude || 0).toFixed(6)}</div>
                              {node.position.altitude && <div>Alt: {node.position.altitude}m</div>}
                            </div>
                            <div className="space-y-1">
                              <div><strong>Signal Quality:</strong></div>
                              <div>SNR: {(node.snr || 0).toFixed(1)} dB</div>
                              <div>RSSI: {(node.rssi || 0).toFixed(0)} dBm</div>
                            </div>
                            {node.deviceMetrics && (
                              <div className="space-y-1">
                                <div><strong>Metrics:</strong></div>
                                <div>Battery: {node.deviceMetrics.batteryLevel}%</div>
                                <div>Channel: {(node.deviceMetrics.channelUtilization || 0).toFixed(1)}%</div>
                                <div>TX: {(node.deviceMetrics.airUtilTx || 0).toFixed(1)}%</div>
                              </div>
                            )}
                            <div className="text-xs text-slate-500">
                              Last heard: {new Date((node.lastHeard || 0) * 1000).toLocaleTimeString()}
                            </div>
                          </div>
                        </Popup>
                      </Marker>
                    );
                  })}

                  {unitsGPSData.filter((unit) => {
                    if (!visibleUnitTypes.has(unit.unitType)) return false;
                    const isOnline = isRecentPosition(unit.latestPosition.time);
                    const status = isOnline ? 'online' : 'offline';
                    if (!visibleStatuses.has(status)) return false;
                    if (showCharlestonGeofence && !isWithinCharlestonGeofence(unit.latestPosition.latitude, unit.latestPosition.longitude)) return false;
                    return true;
                  }).map((unit) => {
                    // Skip units that are at 0,0 just in case
                    if (isZeroCoord(unit.latestPosition.latitude, unit.latestPosition.longitude)) return null;

                    const isRecent = isRecentPosition(unit.latestPosition.time);
                    const isOverride = unit.latestPosition.isOverride || false;
                    const statusBorderColor = showUnitStatus ? getUnitStatusBorderColor(unit.latestPosition.time) : 'white';
                    const icon = createUnitIcon(unit.unitType, isRecent, isOverride, unit.unitId, statusBorderColor);

                    return (
                      <React.Fragment key={unit.unitId}>
                        {/* Unit tracks */}
                        {showTracks && unit.track.length > 1 && (
                          <Polyline
                            positions={unit.track.map(pos => [pos.latitude, pos.longitude] as [number, number])}
                            color={unit.unitType === 'buoy' ? '#3b82f6' : (unit.unitType === 'drifter' ? '#16a34a' : '#8b5cf6')}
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
                          {/* Sensor tooltip (optional) */}
                          {(showSensors || showBattery) && (() => {
                            const sensor = sensorsByUnit[unit.unitId];
                            const unitFilterSet = new Set(sensorUnitFilter.split(',').map(s=>s.trim()).filter(Boolean));
                            if (!sensor) return null;
                            if (sensorUnitFilter && unitFilterSet.size > 0 && !unitFilterSet.has(unit.unitId)) return null;
                            if (showSensors && sensor.detectionCount < sensorMinDetections) return null;

                            let batteryPct: number | null = null;
                            try {
                              const bp = sensor.raw?.battery_percent;
                              if (bp != null && !Number.isNaN(Number(bp))) {
                                batteryPct = Number(bp);
                              } else {
                                const batteryVoltage = sensor.raw?.battery != null ? Number(sensor.raw.battery) : (sensor.raw?.line_voltage != null ? Number(sensor.raw.line_voltage) : (sensor.lineVoltage != null ? Number(sensor.lineVoltage) : null));
                                if (batteryVoltage != null && !Number.isNaN(batteryVoltage)) {
                                  const calc = calculateBatteryPercentage(batteryVoltage, DEFAULT_DASHBOARD_CONFIG.batteryConfig);
                                  batteryPct = calc != null ? Math.round(calc) : null;
                                }
                              }
                            } catch (e) {
                              batteryPct = null;
                            }

                            return (
                              <Tooltip direction="right" offset={[12,0]} permanent>
                                <div className="text-sm space-y-1">
                                  {showSensors && (
                                    <div>
                                      <div className="font-medium">Rx-LIVE</div>
                                      <div>Detections: {sensor.detectionCount}</div>
                                      <div>Pings: {sensor.pingCount}</div>
                                      <div className="text-xs text-muted-foreground">Volt: {(sensor.lineVoltage || 0).toFixed(2)}V</div>
                                    </div>
                                  )}
                                  {showBattery && batteryPct != null && (
                                    <div className="font-medium">Battery: {batteryPct}%</div>
                                  )}
                                </div>
                              </Tooltip>
                            );
                          })()}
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
                                <div>Lat: {(unit.latestPosition.latitude || 0).toFixed(6)}</div>
                                <div>Lng: {(unit.latestPosition.longitude || 0).toFixed(6)}</div>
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
