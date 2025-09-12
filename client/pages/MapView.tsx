import React, { useState, useEffect, useCallback } from "react";
import ErrorBoundary from '@/components/ui/ErrorBoundary';
import { Button } from "@/components/ui/button";
// Deck/3D view removed — stubbed out
const DeckMapViewLoader = (_props: any) => null;
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import { Map as MapIcon, RefreshCw, Loader2, AlertCircle, Database, Cog, ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useDarkModeContext } from '@/contexts/DarkModeContext';
import { authenticatedGet } from '@/lib/api';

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
  };
  track: Array<{
    latitude: number;
    longitude: number;
    time: string;
    timestamp: number;
  }>;
  unitType: 'buoy' | 'shore-station';
}

// Charleston, SC area coordinates
const CHARLESTON_CENTER: [number, number] = [32.7767, -79.9311];


export default function MapView() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [unitsGPSData, setUnitsGPSData] = useState<UnitGPSData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [showTracks, setShowTracks] = useState(true);
  const { isDarkMode } = useDarkModeContext();

  // Helper functions
  const getUnitType = (unitId: string): 'buoy' | 'shore-station' => {
    return unitId.startsWith('2-') ? 'buoy' : 'shore-station';
  };

  const getUnitDisplayName = (unitId: string): string => {
    const type = getUnitType(unitId);
    return type === 'buoy' ? `Buoy ${unitId}` : `Shore Station ${unitId}`;
  };

  // Create custom markers for different unit types
  const createUnitIcon = (unitType: 'buoy' | 'shore-station', isRecent: boolean = true) => {
    const color = unitType === 'buoy' ? '#3b82f6' : '#8b5cf6'; // blue for buoys, purple for shore
    const opacity = 1.0;
    
    return L.divIcon({
      className: 'custom-marker',
      html: `
        <div style="
          background-color: ${color}; 
          width: 20px; 
          height: 20px; 
          border-radius: 50%; 
          border: 3px solid white; 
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
          ">${unitType === 'buoy' ? 'B' : 'S'}</div>
        </div>
      `,
      iconSize: [20, 20],
      iconAnchor: [10, 10],
      popupAnchor: [0, -10]
    });
  };

  // Fetch logs and process GPS data
  const fetchLogsAndProcessGPS = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const response = await authenticatedGet("/api/external-logs");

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

      const allLogs = Array.isArray(data) ? data : [];
      setLogs(allLogs);

      // Process GPS data for all units
      const gpsData = processGPSData(allLogs);
      setUnitsGPSData(gpsData);
      setLastUpdate(new Date());

      console.log("🗺️ Map View: Processed GPS data for", gpsData.length, "units");

    } catch (err) {
      console.warn("Map View: Error fetching logs:", err instanceof Error ? err.message : String(err));
      if (err instanceof Error) {
        if (err.message.includes('Failed to fetch')) {
          setError("Unable to connect to GPS data service. Please check that the external log server is running and accessible.");
        } else {
          setError(err.message);
        }
      } else {
        setError("Unknown error occurred while fetching GPS data");
      }
    } finally {
      setLoading(false);
    }
  }, []);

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
    }>();

    // Collect all GPS messages
    logs.forEach(log => {
      if (log.origin?.id && 
          log.msg?.type_ === 'GpsMessage' && 
          log.msg?.latitude !== undefined && 
          log.msg?.longitude !== undefined) {
        
        const unitId = log.origin.id;
        const position = {
          latitude: Number(log.msg.latitude),
          longitude: Number(log.msg.longitude),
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

    // Convert to final format
    const result: UnitGPSData[] = [];
    
    unitGPSMap.forEach((data, unitId) => {
      if (data.positions.length > 0) {
        // Sort by timestamp and get latest
        data.positions.sort((a, b) => a.timestamp - b.timestamp);
        const latestPosition = data.positions[data.positions.length - 1];
        
        result.push({
          unitId,
          latestPosition,
          track: data.positions.slice(-50), // Last 50 positions for track
          unitType: data.unitType
        });
      }
    });

    return result;
  }, []);

  // Calculate if position is recent (within last hour)
  const isRecentPosition = (timeStr: string): boolean => {
    const positionTime = new Date(timeStr).getTime();
    const oneHourAgo = Date.now() - (60 * 60 * 1000);
    return positionTime > oneHourAgo;
  };

  // Initial load
  useEffect(() => {
    fetchLogsAndProcessGPS();
  }, [fetchLogsAndProcessGPS]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50 dark:bg-slate-900">
        <div className="flex items-center space-x-2">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span className="text-slate-900 dark:text-slate-100">Loading GPS data...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800">
      {/* Header */}
      <div className="bg-white/80 backdrop-blur-sm border-b border-slate-200/60 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
                <MapIcon className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-semibold text-slate-900">TIDE Map View</h1>
                <p className="text-sm text-slate-500">GPS tracking of all units</p>
              </div>
            </div>
            
            <div className="flex items-center space-x-2">
              <Link to="/">
                <Button variant="outline" size="sm" className="flex items-center space-x-2">
                  <ArrowLeft className="h-4 w-4" />
                  <span>Back to Dashboard</span>
                </Button>
              </Link>

              <Button
                onClick={() => setShowTracks(!showTracks)}
                variant="outline"
                size="sm"
              >
                {showTracks ? 'Hide' : 'Show'} Tracks
              </Button>

              {/* 3D view removed */}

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

              {lastUpdate && (
                <div className="text-sm text-slate-600">
                  Updated: {lastUpdate.toLocaleTimeString()}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <Alert variant="destructive" className="mb-6">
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
                  <div className="w-3 h-3 rounded-full bg-blue-500"></div>
                  <span>Buoys</span>
                </div>
                <div className="flex items-center space-x-2">
                  <div className="w-3 h-3 rounded-full bg-purple-500"></div>
                  <span>Shore Stations</span>
                </div>
              </div>
            </CardTitle>
            <CardDescription>
              Real-time GPS positions of all units. Click markers for details.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[600px] w-full rounded-lg overflow-hidden border border-slate-200">
              {unitsGPSData.length > 0 ? (
                  <MapContainer
                    center={CHARLESTON_CENTER}
                    zoom={11}
                    style={{ height: '100%', width: '100%' }}
                    key={`map-${unitsGPSData.length}-${showTracks}`}
                  >
                    <TileLayer
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                    />

                    {unitsGPSData.map((unit) => {
                      const isRecent = isRecentPosition(unit.latestPosition.time);
                      const icon = createUnitIcon(unit.unitType, isRecent);

                      return (
                        <React.Fragment key={unit.unitId}>
                          {/* Unit tracks */}
                          {showTracks && unit.track.length > 1 && (
                            <Polyline
                              positions={unit.track.map(pos => [pos.latitude, pos.longitude] as [number, number])}
                              color={unit.unitType === 'buoy' ? '#3b82f6' : '#8b5cf6'}
                              weight={2}
                              opacity={0.6}
                            />
                          )}

                          {/* Current position marker */}
                          <Marker
                            position={[unit.latestPosition.latitude, unit.latestPosition.longitude]}
                            icon={icon}
                          >
                            <Popup>
                              <div className="space-y-2">
                                <div className="font-semibold text-lg">
                                  {getUnitDisplayName(unit.unitId)}
                                </div>
                                <div className="space-y-1 text-sm">
                                  <div><strong>Position:</strong></div>
                                  <div>Lat: {unit.latestPosition.latitude.toFixed(6)}</div>
                                  <div>Lng: {unit.latestPosition.longitude.toFixed(6)}</div>
                                  {unit.latestPosition.altitude && (
                                    <div>Alt: {unit.latestPosition.altitude}m</div>
                                  )}
                                  {unit.latestPosition.satellites && (
                                    <div>Satellites: {unit.latestPosition.satellites}</div>
                                  )}
                                  <div><strong>Last Update:</strong></div>
                                  <div>{new Date(unit.latestPosition.time).toLocaleString()}</div>
                                  <div className="text-xs text-muted-foreground">
                                    Track: {unit.track.length} GPS points
                                  </div>
                                </div>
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
                    <MapIcon className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                    <p className="text-slate-500">No GPS data available</p>
                    <p className="text-slate-400 text-sm">Units will appear here when GPS data is received</p>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Unit List */}
        {unitsGPSData.length > 0 && (
          <Card className="mt-6">
            <CardHeader>
              <CardTitle>Unit List</CardTitle>
              <CardDescription>
                All units with GPS data ({unitsGPSData.length} total)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {unitsGPSData.map((unit) => {
                  const isRecent = isRecentPosition(unit.latestPosition.time);
                  
                  return (
                    <div 
                      key={unit.unitId}
                      className={`p-4 rounded-lg border-2 ${
                        unit.unitType === 'buoy' 
                          ? 'border-blue-200 bg-blue-50' 
                          : 'border-purple-200 bg-purple-50'
                      } ${isRecent ? 'shadow-md' : 'opacity-75'}`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <h3 className="font-semibold">{getUnitDisplayName(unit.unitId)}</h3>
                        <div className={`w-3 h-3 rounded-full ${
                          isRecent 
                            ? (unit.unitType === 'buoy' ? 'bg-blue-500' : 'bg-purple-500')
                            : 'bg-gray-400'
                        }`}></div>
                      </div>
                      <div className="text-sm space-y-1">
                        <div>Lat: {unit.latestPosition.latitude.toFixed(4)}</div>
                        <div>Lng: {unit.latestPosition.longitude.toFixed(4)}</div>
                        <div className="text-xs text-muted-foreground">
                          {new Date(unit.latestPosition.time).toLocaleString()}
                        </div>
                        <div className="text-xs text-muted-foreground">
                          {unit.track.length} GPS points
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
