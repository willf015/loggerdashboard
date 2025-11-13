import React, { useState, useEffect } from 'react';
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Database, RefreshCw, AlertCircle, ChevronDown, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { IntelligentSearch } from "@/components/ui/intelligent-search";
import { LogEntry as ImportedLogEntry, SearchQuery } from '@/lib/log-search';
import { useDarkModeContext } from '@/contexts/DarkModeContext';
import { authenticatedGet } from '@/lib/api';

// Using LogEntry from log-search utilities
type LogEntry = ImportedLogEntry;

interface UnitStatus {
  id: string;
  lastMessageTime: string;
  lastServerTime: string;
  messageCount: number;
  lastMessageType: string;
  type: 'drifter' | 'buoy' | 'shore-station';
}

// Helper function to format time since
const formatTimeSince = (timestamp: string): string => {
  const now = new Date().getTime();
  const time = new Date(timestamp).getTime();
  const diffInSeconds = Math.floor((now - time) / 1000);

  if (diffInSeconds < 60) {
    return `${diffInSeconds}s ago`;
  } else if (diffInSeconds < 3600) {
    const minutes = Math.floor(diffInSeconds / 60);
    return `${minutes}m ago`;
  } else if (diffInSeconds < 86400) {
    const hours = Math.floor(diffInSeconds / 3600);
    return `${hours}h ago`;
  } else {
    const days = Math.floor(diffInSeconds / 86400);
    return `${days}d ago`;
  }
};

// Helper function to get unit type from ID
const getUnitType = (unitId: string): 'drifter' | 'buoy' | 'shore-station' | null => {
  if (unitId.startsWith('1-')) return 'drifter';
  if (unitId.startsWith('2-')) return 'buoy';
  if (unitId.startsWith('3-')) return 'shore-station';
  return null;
};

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
    default:
      return `${msg.type_} message`;
  }
};

export default function AllLogs() {
  const navigate = useNavigate();
  const { isDarkMode } = useDarkModeContext();
  
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Search functionality for logs
  const [filteredLogs, setFilteredLogs] = useState<LogEntry[]>([]);
  const [activeSearchQuery, setActiveSearchQuery] = useState<SearchQuery>({});

  // Expandable rows for detailed view
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());

  // Fetch logs
  const fetchLogs = async () => {
    let attempts = 0;
    const maxAttempts = 2;

    setRefreshing(true);

    while (attempts < maxAttempts) {
      attempts++;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => {
        if (!controller.signal.aborted) controller.abort('Request timeout after 15 seconds');
      }, 15000);

      try {
        const response = await fetch('/api/influxdb/dashboard?timeRange=-24h', {
          signal: controller.signal,
          cache: 'no-cache'
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          throw new Error(`HTTP error! status: ${response.status} ${response.statusText}`);
        }

        const data = await response.json();

        // Convert InfluxDB format to LogEntry format
        const convertedLogs: LogEntry[] = [];

        // Add all messages from the messages array
        if (data.messages && Array.isArray(data.messages)) {
          data.messages.forEach((msg: any) => {
            const logEntry: LogEntry = {
              time: msg.time || new Date().toISOString(),
              server_received_at: msg.time,
              origin: {
                id: msg.buoy_id || 'unknown',
                role: msg.role || undefined,
              },
              msg: {
                type_: msg.type_ || 'Unknown',
                latitude: msg.lat,
                longitude: msg.lon,
                battery: msg.voltage,
                pressure: msg.pressure,
                temperature: msg.temp,
                current: msg.current,
              },
            };
            convertedLogs.push(logEntry);
          });
        }

        // Sort logs by time (newest first)
        const sortedLogs = convertedLogs.sort((a: LogEntry, b: LogEntry) => {
          const timeA = new Date(a.time).getTime();
          const timeB = new Date(b.time).getTime();
          return timeB - timeA;
        });

        setLogs(sortedLogs);
        setError(null);
        setLastUpdate(new Date());
        setLoading(false);
        setRefreshing(false);
        break; // success
      } catch (err) {
        clearTimeout(timeoutId);
        const msg = err instanceof Error ? err.message : String(err);
        console.warn(`AllLogs: fetch attempt ${attempts} failed:`, msg);

        // If aborted due to timeout, try one more time; otherwise fail
        if (msg.includes('timeout') && attempts < maxAttempts) {
          // small backoff
          await new Promise(r => setTimeout(r, 500 * attempts));
          continue;
        }

        // Provide clearer user-facing errors for common issues
        if (msg.includes('Network error') || msg.includes('Failed to fetch') || msg.includes('status 0')) {
          setError('Connection failed: cannot reach InfluxDB.');
        } else if (msg.includes('401') || msg.toLowerCase().includes('unauthorized')) {
          setError('Authentication error: please log in again.');
        } else {
          setError(msg);
        }

        // Do not retry on non-timeout errors
        break;
      } finally {
        if (attempts >= maxAttempts) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    }

    setRefreshing(false);
    setLoading(false);
  };

  // Initial load
  useEffect(() => {
    fetchLogs();
  }, []);

  // Auto-refresh every 30 seconds
  useEffect(() => {
    const interval = setInterval(fetchLogs, 30000);
    return () => clearInterval(interval);
  }, []);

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

  // Get unit statistics
  const getUnitStats = () => {
    const unitMap = new Map<string, UnitStatus>();
    
    logs.forEach(log => {
      if (log.origin?.id) {
        const unitId = log.origin.id;
        const existing = unitMap.get(unitId);
        const logTime = log.server_received_at || log.time;
        
        if (!existing || new Date(logTime) > new Date(existing.lastServerTime)) {
          const unitType = getUnitType(unitId);
          unitMap.set(unitId, {
            id: unitId,
            lastMessageTime: log.time,
            lastServerTime: logTime,
            messageCount: (existing?.messageCount || 0) + 1,
            lastMessageType: log.msg?.type_ || 'Unknown',
            type: unitType || 'shore-station'
          });
        } else {
          const current = unitMap.get(unitId)!;
          current.messageCount++;
          unitMap.set(unitId, current);
        }
      }
    });
    
    return Array.from(unitMap.values()).sort((a, b) => a.id.localeCompare(b.id));
  };

  const unitStats = getUnitStats();

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800">
      {/* Header */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm border-b border-slate-200/60 dark:border-slate-700/60 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <Button
                onClick={() => navigate('/')}
                variant="ghost"
                size="sm"
                className="flex items-center space-x-2"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back to Dashboard</span>
              </Button>
              
              <div className="flex items-center space-x-3">
                <div className="w-10 h-10 rounded-lg bg-blue-600 flex items-center justify-center flex-shrink-0">
                  <Database className="w-5 h-5 text-white" />
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                    All Logs
                  </h1>
                  <p className="text-sm text-slate-600 dark:text-slate-400">
                    {logs.length} total messages from {unitStats.length} units
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center space-x-4">
              {lastUpdate && (
                <span className="text-sm text-slate-600 dark:text-slate-400">
                  Last updated: {lastUpdate.toLocaleTimeString()}
                </span>
              )}
              <Button
                onClick={fetchLogs}
                disabled={refreshing}
                variant="outline"
                size="sm"
                className="flex items-center space-x-2"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="max-w-7xl mx-auto px-6 py-8">
        {error ? (
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-6 text-center">
            <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
            <h3 className="text-lg font-medium text-red-900 dark:text-red-100 mb-2">
              Error Loading Logs
            </h3>
            <p className="text-red-700 dark:text-red-300 mb-4">{error}</p>
            <Button onClick={fetchLogs} variant="outline">
              <RefreshCw className="w-4 h-4 mr-2" />
              Try Again
            </Button>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="flex items-center space-x-3">
              <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
              <span className="text-lg text-slate-600 dark:text-slate-400">Loading logs...</span>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {/* Unit Statistics */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium">Total Messages</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                    {logs.length.toLocaleString()}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium">Active Units</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-green-600 dark:text-green-400">
                    {unitStats.length}
                  </div>
                </CardContent>
              </Card>
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium">Latest Message</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-2xl font-bold text-slate-600 dark:text-slate-400">
                    {logs.length > 0 ? formatTimeSince(logs[0].server_received_at || logs[0].time) : 'N/A'}
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* Logs Table */}
            <Card>
              <CardHeader>
                <CardTitle>All Messages</CardTitle>
                <CardDescription>
                  Search and filter through all system messages
                </CardDescription>
              </CardHeader>
              <CardContent>
                {/* Intelligent Search */}
                <div className="mb-6">
                  <IntelligentSearch
                    logs={logs}
                    onResultsChange={handleSearchResults}
                    placeholder="Search messages... Try 'type:GpsMessage', 'battery:>3.5', 'unit:3-02', 'since:1h'"
                  />
                </div>

                {/* Logs Display */}
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-700">
                        <th className="text-left px-4 py-3 text-sm font-medium text-slate-900 dark:text-slate-100">Time</th>
                        <th className="text-left px-4 py-3 text-sm font-medium text-slate-900 dark:text-slate-100">Unit ID</th>
                        <th className="text-left px-4 py-3 text-sm font-medium text-slate-900 dark:text-slate-100">Type</th>
                        <th className="text-left px-4 py-3 text-sm font-medium text-slate-900 dark:text-slate-100">Message</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                      {(() => {
                        // Use filtered logs from intelligent search, fallback to recent logs
                        const logsToShow = filteredLogs.length > 0 || Object.keys(activeSearchQuery).length > 0 
                          ? filteredLogs 
                          : logs.slice(0, 100);
                        
                        if (logsToShow.length === 0 && Object.keys(activeSearchQuery).length > 0) {
                          return (
                            <tr>
                              <td colSpan={4} className="px-4 py-8 text-center text-slate-600 dark:text-slate-400">
                                <div className="mb-2">No messages found matching your search criteria</div>
                                <div className="text-xs">Try adjusting your search filters or terms</div>
                              </td>
                            </tr>
                          );
                        }

                        return logsToShow.map((log, index) => {
                          const isExpanded = expandedRows.has(index);
                          const messageType = log.msg?.type_ || 'Unknown';

                          return (
                            <React.Fragment key={index}>
                              <tr
                                className="hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
                                onClick={() => toggleRowExpanded(index)}
                              >
                                <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                                  <div className="flex flex-col">
                                    <span>{new Date(log.server_received_at || log.time).toLocaleTimeString()}</span>
                                    <span className="text-xs text-slate-500 dark:text-slate-400">
                                      {formatTimeSince(log.server_received_at || log.time)}
                                    </span>
                                  </div>
                                </td>
                                <td className="px-4 py-3">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      navigate(`/unit/${log.origin?.id}`);
                                    }}
                                    className="text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 font-medium"
                                  >
                                    {log.origin?.id || 'Unknown'}
                                  </button>
                                </td>
                                <td className="px-4 py-3">
                                  <div className="flex items-center space-x-2">
                                    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getMessageTypeColors(messageType)}`}>
                                      {messageType}
                                    </span>
                                    {isExpanded ? (
                                      <ChevronDown className="w-4 h-4 text-slate-400" />
                                    ) : (
                                      <ChevronRight className="w-4 h-4 text-slate-400" />
                                    )}
                                  </div>
                                </td>
                                <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                                  <div className="max-w-md">
                                    {getMessageSummary(log.msg)}
                                  </div>
                                </td>
                              </tr>
                              {isExpanded && (
                                <tr className="bg-slate-50 dark:bg-slate-800">
                                  <td colSpan={4} className="px-4 py-4">
                                    <div className="bg-white dark:bg-slate-900 rounded-lg p-4 border border-slate-200 dark:border-slate-700">
                                      <h4 className="text-sm font-medium text-slate-900 dark:text-slate-100 mb-2">
                                        Full Message Details
                                      </h4>
                                      <pre className="text-xs text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 p-3 rounded overflow-x-auto">
                                        {typeof (log as any)._raw === 'string' ? (log as any)._raw : JSON.stringify(log, null, 2)}
                                      </pre>
                                      <div className="mt-3 text-xs text-slate-500 dark:text-slate-400">
                                        <div><strong>Device Time:</strong> {log.time}</div>
                                        {log.server_received_at && (
                                          <div><strong>Server Received:</strong> {log.server_received_at}</div>
                                        )}
                                        {log.dest && (
                                          <div><strong>Destination:</strong> {JSON.stringify(log.dest)}</div>
                                        )}

                                        {/* Show server federation info and Center on Map button */}
                                        {(() => {
                                          // Attempt to parse raw payload if available
                                          const rawText = (log as any)._raw;
                                          let parsed: any = null;
                                          if (typeof rawText === 'string') {
                                            try { parsed = JSON.parse(rawText); } catch { parsed = null; }
                                          }

                                          const serverId = parsed?.server_id ?? (log as any).server_id ?? parsed?.serverId ?? (log as any).serverId;
                                          const serverLat = parsed?.server_lat ?? parsed?.server_latitude ?? parsed?.server_lon === undefined ? parsed?.server_lat : parsed?.server_lat ?? (log as any).server_lat;
                                          const serverLon = parsed?.server_lon ?? parsed?.server_longitude ?? parsed?.server_lng ?? (log as any).server_lon ?? (log as any).server_long;

                                          if (serverId && serverLat != null && serverLon != null) {
                                            const lat = Number(serverLat);
                                            const lon = Number(serverLon);
                                            if (!Number.isNaN(lat) && !Number.isNaN(lon)) {
                                              return (
                                                <div className="mt-2 flex items-center space-x-3">
                                                  <div className="text-xs">
                                                    <div><strong>Server ID:</strong> {serverId}</div>
                                                    <div>Lat: {lat.toFixed(6)}</div>
                                                    <div>Lon: {lon.toFixed(6)}</div>
                                                  </div>
                                                  <div>
                                                    <Button size="sm" variant="ghost" onClick={() => {
                                                      // Navigate to Map view and center on server
                                                      navigate(`/map?center=${lat},${lon}&server=${encodeURIComponent(serverId)}`);
                                                    }}>
                                                      Center on Map
                                                    </Button>
                                                  </div>
                                                </div>
                                              );
                                            }
                                          }

                                          return null;
                                        })()}
                                      </div>
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        });
                      })()}
                    </tbody>
                  </table>
                  
                  {/* Status message */}
                  <div className="text-center text-sm text-slate-600 dark:text-slate-400 py-4 border-t border-slate-200 dark:border-slate-700">
                    {(() => {
                      const logsToShow = filteredLogs.length > 0 || Object.keys(activeSearchQuery).length > 0 
                        ? filteredLogs 
                        : logs.slice(0, 100);
                        
                      if (Object.keys(activeSearchQuery).length > 0) {
                        return `Showing ${logsToShow.length} matching messages of ${logs.length} total`;
                      } else if (logs.length > 100) {
                        return `Showing latest 100 of ${logs.length} messages`;
                      } else {
                        return `Showing all ${logsToShow.length} messages`;
                      }
                    })()}
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
  );
}
