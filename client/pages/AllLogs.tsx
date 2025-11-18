import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from "react-router-dom";
import { Database, RefreshCw, AlertCircle, ChevronDown, ChevronUp, Copy, Check, X, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useDarkModeContext } from '@/contexts/DarkModeContext';
import { ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { AppHeader } from '@/components/AppHeader';
import { AppLayout } from '@/components/AppLayout';

const MESSAGES_PER_PAGE = 100;
const POLL_INTERVAL_MS = 3000; // Poll every 3 seconds for new messages

const TIME_RANGE_OPTIONS = [
  { label: 'Last 1 hour', value: '-1h' },
  { label: 'Last 2 hours', value: '-2h' },
  { label: 'Last 6 hours', value: '-6h' },
  { label: 'Last 12 hours', value: '-12h' },
  { label: 'Last 24 hours', value: '-24h' },
  { label: 'Last 2 days', value: '-2d' },
  { label: 'Last 7 days', value: '-7d' },
];

export default function AllLogs() {
  const navigate = useNavigate();
  const { isDarkMode } = useDarkModeContext();

  const [allMessages, setAllMessages] = useState<any[]>([]);
  const [lastFetchTime, setLastFetchTime] = useState<Date | null>(null);
  const [debugOpen, setDebugOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [connectionTest, setConnectionTest] = useState<any>(null);
  const [testingConnection, setTestingConnection] = useState(false);
  const [selectedMessage, setSelectedMessage] = useState<any>(null);
  const [results, setResults] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const hasInitialized = useRef(false);

  // Filter state
  const [selectedUnitIds, setSelectedUnitIds] = useState<Set<string>>(new Set());
  const [selectedMessageTypes, setSelectedMessageTypes] = useState<Set<string>>(new Set());
  const [selectedTimeRange, setSelectedTimeRange] = useState<string>('-2d');
  const [availableUnitIds, setAvailableUnitIds] = useState<string[]>([]);
  const [availableMessageTypes, setAvailableMessageTypes] = useState<string[]>([]);
  const [showVisualization, setShowVisualization] = useState(false);

  // Load initial messages on mount and when time range changes
  useEffect(() => {
    if (!hasInitialized.current) {
      hasInitialized.current = true;
      loadMessages();
    }

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, [selectedTimeRange]);

  // Set up polling for new messages
  useEffect(() => {
    if (allMessages.length > 0 && !pollIntervalRef.current) {
      pollIntervalRef.current = setInterval(() => {
        loadMessages();
      }, POLL_INTERVAL_MS);
    }

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [allMessages]);

  // Update allMessages when results change
  useEffect(() => {
    if (results?.values && results?.columns) {
      // Convert array-based rows to objects using column names
      const messages = results.values.map(row => {
        const obj: any = {};
        results.columns.forEach((col, idx) => {
          obj[col] = row[idx];
        });
        return obj;
      });

      setAllMessages(messages);

      // Extract available unit IDs and message types
      const units = new Set<string>();
      const types = new Set<string>();

      messages.forEach(msg => {
        if (msg.buoy_id) units.add(msg.buoy_id);
        if (msg.type_) types.add(msg.type_);
        if (msg.type) types.add(msg.type);
      });

      setAvailableUnitIds(Array.from(units).sort());
      setAvailableMessageTypes(Array.from(types).sort());
      setLastFetchTime(new Date());
    }
  }, [results]);

  const loadMessages = async () => {
    setLoading(true);
    setError(null);

    try {
      console.log('[AllLogs] Fetching all messages from all tables...');
      const response = await fetch(`/api/influxdb/all-messages?timeRange=${selectedTimeRange}&limit=${MESSAGES_PER_PAGE}`);

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      console.log('[AllLogs] Response:', data);
      console.log('[AllLogs] Success:', data.success);
      console.log('[AllLogs] Results:', data.results);

      if (data.success && data.results && data.results.length > 0) {
        const result = data.results[0];
        console.log('[AllLogs] First result:', result);
        console.log('[AllLogs] Values length:', result.values ? result.values.length : 'undefined');
        console.log('[AllLogs] Columns:', result.columns ? result.columns.join(', ') : 'undefined');

        // Set results, which triggers the useEffect that converts to objects
        setResults(result);
        console.log('[AllLogs] Set results to be processed by useEffect');
      } else {
        console.log('[AllLogs] No success or results');
        setResults(null);
        setAllMessages([]);
      }

      setLastFetchTime(new Date());
      console.log('[AllLogs] Successfully loaded messages');
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Unknown error';
      console.error('[AllLogs] Error loading messages:', errMsg);
      setError(errMsg);
      setResults(null);
      setAllMessages([]);
    } finally {
      setLoading(false);
    }
  };

  const handleRefresh = async () => {
    if (pollIntervalRef.current) {
      clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    setAllMessages([]);
    await loadMessages();
  };

  const formatTime = (timestamp: string | number) => {
    if (!timestamp) return 'N/A';
    try {
      let dateStr = String(timestamp);

      // Truncate nanoseconds if present: "2025-11-17T20:37:39.118629888" -> "2025-11-17T20:37:39"
      if (dateStr.includes('T') && dateStr.includes('.')) {
        const parts = dateStr.split('.');
        dateStr = parts[0]; // Take only the part before the decimal
      }

      // Parse as UTC by adding 'Z' if not present
      if (!dateStr.includes('Z') && dateStr.includes('T')) {
        dateStr = dateStr + 'Z';
      }

      const utcDate = new Date(dateStr);

      if (isNaN(utcDate.getTime())) {
        return 'Invalid date';
      }

      // Manually convert UTC to EST (UTC-5)
      const estDate = new Date(utcDate.getTime() - (5 * 60 * 60 * 1000));

      const month = String(estDate.getUTCMonth() + 1).padStart(2, '0');
      const day = String(estDate.getUTCDate()).padStart(2, '0');
      const year = estDate.getUTCFullYear();
      let hours = estDate.getUTCHours();
      const minutes = String(estDate.getUTCMinutes()).padStart(2, '0');
      const seconds = String(estDate.getUTCSeconds()).padStart(2, '0');

      const isPM = hours >= 12;
      const hours12 = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
      const hoursStr = String(hours12).padStart(2, '0');
      const ampm = isPM ? 'PM' : 'AM';

      return `${month}/${day}/${year}, ${hoursStr}:${minutes}:${seconds} ${ampm}`;
    } catch (error) {
      return String(timestamp);
    }
  };

  const formatTimeAgo = (timestamp: string | number) => {
    if (!timestamp) return 'N/A';
    try {
      let dateStr = String(timestamp);

      // Truncate nanoseconds if present
      if (dateStr.includes('T') && dateStr.includes('.')) {
        const parts = dateStr.split('.');
        dateStr = parts[0];
      }

      // Parse as UTC by adding 'Z' if not present
      if (!dateStr.includes('Z') && dateStr.includes('T')) {
        dateStr = dateStr + 'Z';
      }

      const utcDate = new Date(dateStr);

      if (isNaN(utcDate.getTime())) {
        return 'N/A';
      }

      // Get current time in UTC
      const now = new Date();
      const nowUTC = new Date(now.toISOString());

      // Calculate difference in seconds
      const seconds = Math.floor((nowUTC.getTime() - utcDate.getTime()) / 1000);

      if (seconds < 0) return 'Just now';
      if (seconds < 60) return `${seconds}s ago`;
      if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
      if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
      return `${Math.floor(seconds / 86400)}d ago`;
    } catch {
      return 'N/A';
    }
  };

  const getFilteredMessages = () => {
    let filtered = [...allMessages];

    // Filter by unit ID
    if (selectedUnitIds.size > 0) {
      filtered = filtered.filter(msg => selectedUnitIds.has(msg.buoy_id));
    }

    // Filter by message type
    if (selectedMessageTypes.size > 0) {
      filtered = filtered.filter(msg => {
        const msgType = msg.type_ || msg.type;
        return msgType && selectedMessageTypes.has(msgType);
      });
    }

    return filtered;
  };

  const handleUnitIdToggle = (unitId: string) => {
    const newSet = new Set(selectedUnitIds);
    if (newSet.has(unitId)) {
      newSet.delete(unitId);
    } else {
      newSet.add(unitId);
    }
    setSelectedUnitIds(newSet);
  };

  const handleMessageTypeToggle = (type: string) => {
    const newSet = new Set(selectedMessageTypes);
    if (newSet.has(type)) {
      newSet.delete(type);
    } else {
      newSet.add(type);
    }
    setSelectedMessageTypes(newSet);
  };

  const handleClearFilters = () => {
    setSelectedUnitIds(new Set());
    setSelectedMessageTypes(new Set());
  };

  const formatValue = (value: any) => {
    if (value === null || value === undefined) {
      return <span className="text-slate-400">—</span>;
    }
    if (typeof value === 'number') {
      // Format numbers with appropriate decimals
      if (value.toString().includes('e') || Math.abs(value) < 0.0001) {
        return value.toExponential(4);
      }
      return value.toFixed(value % 1 === 0 ? 0 : 4);
    }
    return String(value);
  };

  const getChartData = () => {
    const filteredMessages = getFilteredMessages();

    // Create a map of unique unit/type combinations
    const categoryMap = new Map<string, number>();
    let categoryIndex = 0;

    return filteredMessages.map((msg, idx) => {
      const unitId = msg.buoy_id || 'Unknown';
      const msgType = msg.type_ || msg.type || 'Unknown';
      const key = `${unitId}|${msgType}`;

      if (!categoryMap.has(key)) {
        categoryMap.set(key, categoryIndex++);
      }

      // Parse timestamp
      let timestamp = 0;
      const timeValue = msg.time || msg.timestamp || msg.server_received_at;
      if (typeof timeValue === 'string') {
        let dateStr = timeValue.trim();
        if (dateStr.includes('T') && dateStr.includes('.')) {
          dateStr = dateStr.split('.')[0];
        }
        if (dateStr.includes('T') && !dateStr.includes('Z')) {
          dateStr = dateStr + 'Z';
        }
        const parsed = new Date(dateStr).getTime();
        timestamp = isNaN(parsed) ? 0 : parsed;
      } else if (typeof timeValue === 'number') {
        timestamp = isNaN(timeValue) ? 0 : timeValue;
      }

      return {
        x: timestamp,
        y: categoryMap.get(key) || 0,
        unitId,
        messageType: msgType,
        time: formatTime(timeValue),
        key: idx
      };
    });
  };

  const getCategoryLabels = () => {
    const filteredMessages = getFilteredMessages();
    const categoryMap = new Map<string, number>();
    let categoryIndex = 0;
    const labels: string[] = [];

    filteredMessages.forEach((msg) => {
      const unitId = msg.buoy_id || 'Unknown';
      const msgType = msg.type_ || msg.type || 'Unknown';
      const key = `${unitId}|${msgType}`;

      if (!categoryMap.has(key)) {
        categoryMap.set(key, categoryIndex);
        labels[categoryIndex] = `${unitId} - ${msgType}`;
        categoryIndex++;
      }
    });

    return labels;
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const testInfluxDBConnection = async () => {
    setTestingConnection(true);
    console.log('[AllLogs] Testing InfluxDB connection...');
    try {
      const response = await fetch('/api/influxdb/test');
      const data = await response.json();
      console.log('[AllLogs] Test result:', data);
      setConnectionTest(data);
    } catch (err) {
      console.error('[AllLogs] Connection test error:', err);
      setConnectionTest({
        status: 'error',
        message: 'Failed to test connection',
        error: err instanceof Error ? err.message : 'Unknown error',
      });
    } finally {
      setTestingConnection(false);
    }
  };

  const renderConnectionStatusCard = () => {
    if (!connectionTest) return null;

    const isSuccess = connectionTest.status === 'ok';
    const diagnostics = connectionTest.diagnostics || {};

    return (
      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className={`w-3 h-3 rounded-full ${isSuccess ? 'bg-green-500' : 'bg-red-500'}`} />
              <CardTitle>InfluxDB Connection Test</CardTitle>
            </div>
            <Button
              onClick={testInfluxDBConnection}
              disabled={testingConnection}
              variant="outline"
              size="sm"
            >
              <RefreshCw className={`w-4 h-4 mr-2 ${testingConnection ? 'animate-spin' : ''}`} />
              {testingConnection ? 'Testing...' : 'Retest'}
            </Button>
          </div>
          <CardDescription>
            {isSuccess ? 'InfluxDB is connected and responding' : 'Connection test failed - see details below'}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {!isSuccess && connectionTest.message && (
              <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded p-3">
                <p className="text-sm text-red-700 dark:text-red-300 font-medium">{connectionTest.message}</p>
                {connectionTest.error && (
                  <p className="text-xs text-red-600 dark:text-red-400 mt-1 font-mono">{connectionTest.error}</p>
                )}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="font-medium text-slate-600 dark:text-slate-400">URL Configured:</span>
                <span className={`ml-2 ${diagnostics.urlConfigured ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                  {diagnostics.urlConfigured ? '✓ Yes' : '✗ No'}
                </span>
              </div>
              <div>
                <span className="font-medium text-slate-600 dark:text-slate-400">Token Configured:</span>
                <span className={`ml-2 ${diagnostics.tokenConfigured ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                  {diagnostics.tokenConfigured ? '✓ Yes' : '✗ No'}
                </span>
              </div>
              <div>
                <span className="font-medium text-slate-600 dark:text-slate-400">Health Check:</span>
                <span className={`ml-2 ${diagnostics.healthCheckSuccessful ? 'text-green-600 dark:text-green-400' : diagnostics.healthCheckAttempted ? 'text-red-600 dark:text-red-400' : 'text-slate-400'}`}>
                  {diagnostics.healthCheckSuccessful ? '✓ Passed' : diagnostics.healthCheckAttempted ? '✗ Failed' : '— Not attempted'}
                </span>
              </div>
              <div>
                <span className="font-medium text-slate-600 dark:text-slate-400">SQL Test:</span>
                <span className={`ml-2 ${diagnostics.sqlTestSuccessful ? 'text-green-600 dark:text-green-400' : diagnostics.sqlTestAttempted ? 'text-red-600 dark:text-red-400' : 'text-slate-400'}`}>
                  {diagnostics.sqlTestSuccessful ? '✓ Passed' : diagnostics.sqlTestAttempted ? '✗ Failed' : '— Not attempted'}
                </span>
              </div>
            </div>

            {connectionTest.influxdbUrl && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Server URL:</p>
                <p className="text-xs text-slate-700 dark:text-slate-300 font-mono break-all">{connectionTest.influxdbUrl}</p>
              </div>
            )}

            {!isSuccess && diagnostics.errorMessage && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">Error Details:</p>
                <p className="text-xs text-slate-700 dark:text-slate-300 font-mono break-words">{diagnostics.errorMessage}</p>
              </div>
            )}

            {connectionTest.healthCheck?.duration && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-400">
                <p>Health check took {connectionTest.healthCheck.duration.toFixed(2)}ms</p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    );
  };

  const renderDebugPanel = () => {
    if (!results) return null;

    const debugInfo = {
      timestamp: lastFetchTime?.toISOString() || new Date().toISOString(),
      columns: results?.columns || [],
      rowCount: results?.values?.length || 0,
    };

    return (
      <div className="bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 rounded-lg p-4 mb-6">
        <div
          className="flex items-center justify-between cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800 p-2 -m-2 rounded"
          onClick={() => setDebugOpen(!debugOpen)}
        >
          <div className="flex items-center space-x-2">
            {debugOpen ? (
              <ChevronUp className="w-4 h-4 text-slate-600 dark:text-slate-400" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-600 dark:text-slate-400" />
            )}
            <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Query Debug Information
            </span>
          </div>
          <span className="text-xs bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 px-2 py-1 rounded">
            ✓ {debugInfo.rowCount} rows
          </span>
        </div>

        {debugOpen && (
          <div className="mt-4 space-y-3 pt-4 border-t border-slate-200 dark:border-slate-700">
            <div className="text-xs space-y-2">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="font-medium text-slate-600 dark:text-slate-400">Rows Returned:</span>
                  <span className="ml-2 text-slate-700 dark:text-slate-300">{debugInfo.rowCount}</span>
                </div>
                <div>
                  <span className="font-medium text-slate-600 dark:text-slate-400">Last Fetch:</span>
                  <span className="ml-2 text-slate-700 dark:text-slate-300">{lastFetchTime?.toLocaleTimeString() || '—'}</span>
                </div>
              </div>

              {results?.columns && results.columns.length > 0 && (
                <div className="mt-3">
                  <span className="font-medium text-slate-600 dark:text-slate-400">Columns ({results.columns.length}):</span>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {results.columns.map((col, i) => (
                      <span key={i} className="bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 px-2 py-1 rounded text-xs">
                        {col}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              <button
                onClick={() => copyToClipboard(JSON.stringify(debugInfo, null, 2))}
                className="mt-3 flex items-center space-x-1 text-xs text-blue-600 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300"
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3" />
                    <span>Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy Debug Info</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <AppLayout>
      <div className="bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800 flex-1 flex flex-col">
        <AppHeader
        title="All Logs"
        subtitle={`${allMessages.length} messages loaded ${lastFetchTime ? `(as of ${lastFetchTime.toLocaleTimeString()})` : ''}`}
        backTo="/"
        rightContent={
          <div className="flex items-center space-x-2">
            <Button
              onClick={testInfluxDBConnection}
              disabled={testingConnection}
              variant="outline"
              size="sm"
              className="flex items-center space-x-2"
              title="Test InfluxDB connection"
            >
              <RefreshCw className={`w-4 h-4 ${testingConnection ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Test Connection</span>
            </Button>
            <Button
              onClick={handleRefresh}
              disabled={loading}
              variant="outline"
              size="sm"
              className="flex items-center space-x-2"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </div>
        }
      />

      {/* Content */}
      <div className="max-w-7xl mx-auto px-6 py-8 pt-32 md:pt-20">
        {/* Connection Status */}
        {renderConnectionStatusCard()}

        {/* Debug Panel */}
        {renderDebugPanel()}

        {/* Error Display */}
        {error && (
          <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-6 mb-6">
            <div className="flex items-start space-x-3">
              <AlertCircle className="w-6 h-6 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
              <div>
                <h3 className="text-lg font-medium text-red-900 dark:text-red-100 mb-2">
                  Error Loading Messages
                </h3>
                <p className="text-red-700 dark:text-red-300 text-sm font-mono whitespace-pre-wrap break-words">
                  {error}
                </p>
                <Button
                  onClick={handleRefresh}
                  variant="outline"
                  size="sm"
                  className="mt-4"
                >
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Try Again
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* Loading State */}
        {loading && allMessages.length === 0 && (
          <div className="flex items-center justify-center py-12">
            <div className="flex items-center space-x-3">
              <RefreshCw className="w-6 h-6 animate-spin text-blue-600" />
              <span className="text-lg text-slate-600 dark:text-slate-400">Loading messages...</span>
            </div>
          </div>
        )}

        {/* Visualization Chart */}
        {showVisualization && allMessages.length > 0 && getFilteredMessages().length > 0 && (
          <Card className="mb-6">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Message Visualization</CardTitle>
                <Button
                  onClick={() => setShowVisualization(false)}
                  variant="ghost"
                  size="sm"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
              <CardDescription>
                Scatter plot showing {getFilteredMessages().length} messages over time
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="w-full h-96 bg-white dark:bg-slate-800 rounded-lg">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart
                    margin={{ top: 20, right: 20, bottom: 100, left: 60 }}
                    data={getChartData()}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis
                      type="number"
                      dataKey="x"
                      name="Time"
                      tickFormatter={(value) => {
                        const date = new Date(value);
                        return date.toLocaleTimeString('en-US', {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                          hour12: true
                        });
                      }}
                      angle={-45}
                      textAnchor="end"
                      height={100}
                      style={{ fontSize: '12px' }}
                    />
                    <YAxis
                      type="number"
                      dataKey="y"
                      name="Category"
                      domain={[0, Math.max(1, getChartData().length)]}
                      ticks={Array.from({ length: Math.min(getCategoryLabels().length, 10) }, (_, i) => i)}
                      tickFormatter={(value) => {
                        const labels = getCategoryLabels();
                        return labels[value] || '';
                      }}
                      width={180}
                      style={{ fontSize: '12px' }}
                    />
                    <Tooltip
                      cursor={{ strokeDasharray: '3 3' }}
                      content={({ active, payload }) => {
                        if (active && payload && payload.length > 0) {
                          const data = payload[0].payload;
                          return (
                            <div className="bg-slate-900 dark:bg-slate-100 text-slate-100 dark:text-slate-900 p-3 rounded border border-slate-700 dark:border-slate-300 text-xs">
                              <p><strong>Unit ID:</strong> {data.unitId}</p>
                              <p><strong>Type:</strong> {data.messageType}</p>
                              <p><strong>Time (EST):</strong> {data.time}</p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 text-xs text-slate-600 dark:text-slate-400">
                <p><strong>Categories displayed:</strong> {getCategoryLabels().join(' • ')}</p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Filter Panel and Messages Table */}
        {allMessages.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
            {/* Left Sidebar - Filter Panel */}
            <div className="lg:col-span-1">
              <Card className="bg-slate-50 dark:bg-slate-900/50 sticky top-32">
                <CardHeader>
                  <CardTitle className="text-base">Filter Messages</CardTitle>
                </CardHeader>
                <CardContent className="space-y-6">
                  {/* Time Range Filter */}
                  <div>
                    <label className="block text-sm font-medium text-slate-900 dark:text-slate-100 mb-2">
                      Time Range
                    </label>
                    <select
                      value={selectedTimeRange}
                      onChange={(e) => setSelectedTimeRange(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 dark:border-slate-700 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
                    >
                      {TIME_RANGE_OPTIONS.map(option => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Unit ID Filter */}
                  <div>
                    <label className="block text-sm font-medium text-slate-900 dark:text-slate-100 mb-2">
                      Unit ID ({selectedUnitIds.size > 0 ? `${selectedUnitIds.size} selected` : 'All'})
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {availableUnitIds.map(unitId => (
                        <button
                          key={unitId}
                          onClick={() => handleUnitIdToggle(unitId)}
                          className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                            selectedUnitIds.has(unitId)
                              ? 'bg-blue-600 text-white'
                              : 'bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-300 hover:border-blue-300'
                          }`}
                        >
                          {unitId}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Message Type Filter */}
                  <div>
                    <label className="block text-sm font-medium text-slate-900 dark:text-slate-100 mb-2">
                      Message Type ({selectedMessageTypes.size > 0 ? `${selectedMessageTypes.size} selected` : 'All'})
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {availableMessageTypes.map(type => (
                        <button
                          key={type}
                          onClick={() => handleMessageTypeToggle(type)}
                          className={`px-3 py-1.5 rounded-full text-xs font-medium transition-colors ${
                            selectedMessageTypes.has(type)
                              ? 'bg-green-600 text-white'
                              : 'bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-300 hover:border-green-300'
                          }`}
                        >
                          {type}
                        </button>
                      ))}
                    </div>
                  </div>

                  {(selectedUnitIds.size > 0 || selectedMessageTypes.size > 0) && (
                    <div className="space-y-2">
                      <Button
                        onClick={() => setShowVisualization(true)}
                        className="text-xs w-full bg-blue-600 hover:bg-blue-700"
                      >
                        <BarChart3 className="w-4 h-4 mr-2" />
                        Visualize
                      </Button>
                      <Button
                        onClick={handleClearFilters}
                        variant="outline"
                        size="sm"
                        className="text-xs w-full"
                      >
                        Clear All Filters
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Right Content - Messages Table */}
            <div className="lg:col-span-3">
              <Card>
                <CardHeader>
                  <CardTitle>Recent Messages</CardTitle>
                  <CardDescription>
                    Showing {getFilteredMessages().length} of {allMessages.length} messages
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto border border-slate-200 dark:border-slate-700 rounded-lg">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50">
                          <th className="px-4 py-3 text-left font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            Time (EST)
                          </th>
                          <th className="px-4 py-3 text-left font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            Time Since Received
                          </th>
                          <th className="px-4 py-3 text-left font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            Unit ID
                          </th>
                          <th className="px-4 py-3 text-left font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            Type
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                        {getFilteredMessages().map((row, idx) => (
                          <tr
                            key={idx}
                            onClick={() => setSelectedMessage(row)}
                            className="hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer transition-colors"
                          >
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300 text-xs whitespace-nowrap">
                              {formatTime(row.time)}
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300 text-xs font-semibold whitespace-nowrap">
                              <span className="inline-block px-2 py-1 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded">
                                {formatTimeAgo(row.time)}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300 font-medium">
                              {row.buoy_id || 'Unknown'}
                            </td>
                            <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                              <span className="inline-block px-2 py-1 bg-slate-100 dark:bg-slate-800 rounded text-xs font-medium">
                                {row.type_ || row.type || '—'}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {getFilteredMessages().length === 0 && (
                    <div className="text-center py-8">
                      <p className="text-slate-500 dark:text-slate-400">
                        No messages match the current filters.
                      </p>
                    </div>
                  )}

                  {/* Auto-refreshing indicator */}
                  {getFilteredMessages().length > 0 && (
                    <div className="flex justify-center pt-6">
                      <span className="text-sm text-slate-500 dark:text-slate-400 flex items-center space-x-2">
                        <span className={`inline-block w-2 h-2 rounded-full ${loading ? 'bg-blue-600 animate-pulse' : 'bg-green-600'}`}></span>
                        <span>{loading ? 'Refreshing...' : 'Auto-refreshing every 3 seconds'}</span>
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          </div>
        )}

        {/* Empty State */}
        {!loading && allMessages.length === 0 && !error && (
          <Card>
            <CardContent className="pt-12 pb-12">
              <div className="text-center space-y-4">
                <Database className="w-16 h-16 mx-auto text-slate-400" />
                <h3 className="text-lg font-medium text-slate-900 dark:text-slate-100">
                  No messages found
                </h3>
                <p className="text-slate-600 dark:text-slate-400 max-w-md mx-auto">
                  There are no messages in the database yet. Messages will appear here as units send data.
                </p>
                <Button
                  onClick={handleRefresh}
                  className="mt-4"
                >
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Refresh
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Message Detail Modal */}
        {selectedMessage && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <Card className="w-full max-w-2xl max-h-[80vh] overflow-y-auto">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Message Details</CardTitle>
                    <CardDescription>
                      {selectedMessage.buoy_id} • {selectedMessage.type_ || selectedMessage.type}
                    </CardDescription>
                  </div>
                  <button
                    onClick={() => setSelectedMessage(null)}
                    className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="bg-slate-50 dark:bg-slate-900 rounded-lg p-4 font-mono text-sm overflow-x-auto">
                  <pre>{JSON.stringify(selectedMessage, null, 2)}</pre>
                </div>
                <Button onClick={() => setSelectedMessage(null)} className="w-full">
                  Close
                </Button>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </div>
    </AppLayout>
  );
}
