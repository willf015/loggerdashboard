import { useEffect, useState, useCallback, useRef } from "react";
import { AlertCircle, Database, RefreshCw, Pause, Play, X, Clock, Activity, Zap, Settings, MapPin, Cog } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { MapContainer, TileLayer, Marker, Popup, Polyline } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Link } from 'react-router-dom';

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
    [key: string]: any;
  };
}

interface UnitStatus {
  id: string;
  lastMessageTime: string;
  lastServerTime?: string; // Server timestamp for the same message
  messageCount: number;
  lastMessageType: string;
  type: 'buoy' | 'shore-station';
  recentTimeout?: number; // Custom timeout for recent status (in milliseconds)
  activeTimeout?: number; // Custom timeout for active status (in milliseconds)
  useServerTime?: boolean; // Whether to use server processing time instead of device GPS time
  colorFadeTimeout?: number; // Custom color fade timeout for this unit (in milliseconds)
}

// Helper functions for unit classification
const getUnitType = (unitId: string): 'buoy' | 'shore-station' => {
  return unitId.startsWith('2-') ? 'buoy' : 'shore-station';
};

const getUnitDisplayName = (unitId: string): string => {
  const type = getUnitType(unitId);
  return type === 'buoy' ? `Buoy ${unitId}` : `Shore ${unitId}`;
};

// Get unit-specific timeouts with fallback to default
const getUnitTimeouts = (unit: UnitStatus | undefined) => {
  const defaultRecentTimeout = 300000; // 5 minutes
  const defaultActiveTimeout = 900000; // 15 minutes

  return {
    recentTimeout: unit?.recentTimeout ?? defaultRecentTimeout,
    activeTimeout: unit?.activeTimeout ?? defaultActiveTimeout
  };
};


export default function Index() {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [isAutoRefreshActive, setIsAutoRefreshActive] = useState(true);
  const [reportedUnits, setReportedUnits] = useState<Map<string, UnitStatus>>(new Map());
  const [selectedUnit, setSelectedUnit] = useState<string | null>(null);
  const [timeSinceLastMessage, setTimeSinceLastMessage] = useState<number>(0);
  const [showSettings, setShowSettings] = useState(false);
  const [autoHideEnabled, setAutoHideEnabled] = useState(false);
  const [autoHideTimeout, setAutoHideTimeout] = useState(172800000); // 2 days default
  const [globalTimeSource, setGlobalTimeSource] = useState<'device' | 'server'>('device'); // Global preference for new units
  const [currentTime, setCurrentTime] = useState(Date.now()); // For real-time updates
  const [colorFadeTimeout, setColorFadeTimeout] = useState(600000); // Global color fade timeout (10 minutes default)
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'reconnecting' | 'error'>('connected'); // Flask server connection status
  // Voltage graph date range state
  const [voltageStartDate, setVoltageStartDate] = useState(() => {
    const now = new Date();
    now.setDate(now.getDate() - 7); // Default to 7 days ago
    return now.toISOString().split('T')[0];
  });
  const [voltageEndDate, setVoltageEndDate] = useState(() => {
    return new Date().toISOString().split('T')[0]; // Default to today
  });
  const [voltageData, setVoltageData] = useState<any[]>([]);
  const [voltageLoading, setVoltageLoading] = useState(false);

  // Helper function to interpolate between two colors
  const interpolateColor = (color1: [number, number, number], color2: [number, number, number], factor: number): string => {
    const r = Math.round(color1[0] + (color2[0] - color1[0]) * factor);
    const g = Math.round(color1[1] + (color2[1] - color1[1]) * factor);
    const b = Math.round(color1[2] + (color2[2] - color1[2]) * factor);
    return `rgb(${r}, ${g}, ${b})`;
  };

  // Calculate color fade factor (0 = fresh, 1 = fully faded)
  const calculateFadeFactor = (timeSinceLastMessage: number, fadeTimeout: number): number => {
    if (timeSinceLastMessage <= 0) return 0;
    if (timeSinceLastMessage >= fadeTimeout) return 1;
    return timeSinceLastMessage / fadeTimeout;
  };

  // Get dynamic colors for units based on fade factor
  const getUnitColors = (fadeFactor: number, unitType: 'buoy' | 'shore-station') => {
    const buoyColors = {
      fresh: [59, 130, 246] as [number, number, number], // blue-500
      freshBg: [219, 234, 254] as [number, number, number], // blue-100
      grey: [156, 163, 175] as [number, number, number], // gray-400
      greyBg: [243, 244, 246] as [number, number, number], // gray-100
    };

    const shoreColors = {
      fresh: [147, 51, 234] as [number, number, number], // purple-500
      freshBg: [237, 233, 254] as [number, number, number], // purple-100
      grey: [156, 163, 175] as [number, number, number], // gray-400
      greyBg: [243, 244, 246] as [number, number, number], // gray-100
    };

    const colors = unitType === 'buoy' ? buoyColors : shoreColors;

    return {
      borderColor: interpolateColor(colors.fresh, colors.grey, fadeFactor),
      backgroundColor: interpolateColor(colors.freshBg, colors.greyBg, fadeFactor),
      indicatorColor: interpolateColor(colors.fresh, colors.grey, fadeFactor), // Only indicator dot changes color
      // Text colors stay constant - always dark and readable
      textColorDark: '#1e293b', // slate-800 - consistent dark text
      textColorMedium: '#475569', // slate-600 - for secondary text
      opacity: Math.max(0.3, 1 - fadeFactor * 0.7), // Don't go completely transparent
      shadow: fadeFactor < 0.5 ? 'shadow-lg' : fadeFactor < 0.8 ? 'shadow-md' : 'shadow-sm'
    };
  };
  const [unitModalView, setUnitModalView] = useState<'logs' | 'settings'>('logs'); // Current view in unit modal
  const [clearTimestamp, setClearTimestamp] = useState<number>(Date.now()); // Track when data was last cleared
  const intervalRef = useRef<NodeJS.Timeout | null>(null);
  const modalTimerRef = useRef<NodeJS.Timeout | null>(null);
  const timeUpdateRef = useRef<NodeJS.Timeout | null>(null);
  const processedMessageIds = useRef<Set<string>>(new Set()); // Track processed messages

  // Function to format time duration
  const formatTimeDuration = useCallback((milliseconds: number) => {
    const seconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (days > 0) {
      return `${days}d ${hours % 24}h ${minutes % 60}m ${seconds % 60}s`;
    } else if (hours > 0) {
      return `${hours}h ${minutes % 60}m ${seconds % 60}s`;
    } else if (minutes > 0) {
      return `${minutes}m ${seconds % 60}s`;
    } else {
      return `${seconds}s`;
    }
  }, []);

  // Helper function to calculate time since last message
  const calculateTimeSinceLastMessage = useCallback((unit: UnitStatus, currentTime: number) => {
    try {
      // Choose timestamp based on unit preference, with fallback to device time
      let timeStr: string;
      let usingFallback = false;

      if (unit.useServerTime && unit.lastServerTime) {
        timeStr = unit.lastServerTime;
      } else if (unit.useServerTime && !unit.lastServerTime) {
        // Server time requested but not available, fall back to device time
        timeStr = unit.lastMessageTime;
        usingFallback = true;
      } else {
        timeStr = unit.lastMessageTime;
      }

      if (!timeStr) {
        console.warn(`No timestamp available for ${unit.id}`);
        return 'no time';
      }

      let lastMessageDate: Date;

      // Clean up timestamp to handle microseconds and timezone formats
      let cleanTimeStr = timeStr;

      // Handle microseconds - JavaScript only supports milliseconds (3 digits)
      if (cleanTimeStr.includes('.')) {
        const parts = cleanTimeStr.split('.');
        if (parts.length === 2) {
          const beforeDecimal = parts[0];
          const afterDecimal = parts[1];

          // Find where the timezone info starts (Z, +, or -)
          const timezoneMatch = afterDecimal.match(/([Z+\-].*)$/);
          const timezoneInfo = timezoneMatch ? timezoneMatch[1] : '';
          const decimalPart = timezoneMatch ? afterDecimal.replace(timezoneMatch[1], '') : afterDecimal;

          // Truncate to 3 digits (milliseconds) or pad with zeros
          const milliseconds = decimalPart.length > 3 ? decimalPart.substring(0, 3) : decimalPart.padEnd(3, '0');

          cleanTimeStr = `${beforeDecimal}.${milliseconds}${timezoneInfo}`;
        }
      }

      // Convert +00:00 timezone to Z for better compatibility
      cleanTimeStr = cleanTimeStr.replace(/\+00:00$/, 'Z');

      // Debug logging for troubleshooting (after cleaning)
      if (unit.id === '2-02' || unit.id === '2-04' || unit.id === '2-06') {
        console.log(`🔍 DEBUG ${unit.id}:`, {
          useServerTime: unit.useServerTime,
          lastMessageTime: unit.lastMessageTime,
          lastServerTime: unit.lastServerTime,
          timeStr: timeStr,
          cleanedTimeStr: cleanTimeStr,
          hasServerTime: !!unit.lastServerTime,
          usingFallback: usingFallback,
          // Add Flask timestamp analysis
          flaskTimestamp: unit.lastServerTime,
          flaskParsed: unit.lastServerTime ? new Date(unit.lastServerTime) : null,
          flaskValid: unit.lastServerTime ? !isNaN(new Date(unit.lastServerTime).getTime()) : false
        });
      }

      // Try parsing with cleaned timestamp
      lastMessageDate = new Date(cleanTimeStr);

      // If that fails, try more approaches
      if (isNaN(lastMessageDate.getTime())) {
        if (cleanTimeStr.includes('Z')) {
          lastMessageDate = new Date(cleanTimeStr);
        } else if (cleanTimeStr.includes('T')) {
          // Assume UTC if no timezone specified
          lastMessageDate = new Date(cleanTimeStr + 'Z');
        } else {
          // Fallback to standard parsing
          lastMessageDate = new Date(cleanTimeStr);
        }
      }

      if (isNaN(lastMessageDate.getTime())) {
        console.error(`Invalid timestamp for ${unit.id}:`, {
          original: timeStr,
          cleaned: cleanTimeStr,
          parsed: lastMessageDate
        });
        return 'invalid time';
      }

      const lastMessageTimestamp = lastMessageDate.getTime();
      const timeSince = currentTime - lastMessageTimestamp;

      // Enhanced debugging for tracked units
      const isTrackedUnit = ['2-04', '2-06', '2-02', '3-02'].includes(unit.id);
      if (isTrackedUnit) {
        console.log(`🔍 Unit ${unit.id} time calculation:`, {
          useServerTime: unit.useServerTime,
          deviceTime: unit.lastMessageTime,
          serverTime: unit.lastServerTime,
          timeUsed: timeStr,
          parsedDate: lastMessageDate.toISOString(),
          lastMessageTimestamp,
          currentTime,
          currentTimeISO: new Date(currentTime).toISOString(),
          timeSince,
          timeSinceMinutes: Math.round(timeSince / (1000 * 60)),
          timeSinceHours: Math.round(timeSince / (1000 * 60 * 60))
        });
      }

      // Handle future timestamps (server ahead of browser)
      if (timeSince < 0) {
        const absTimeSince = Math.abs(timeSince);
        if (absTimeSince < 6 * 60 * 60 * 1000) { // Less than 6 hours ahead
          return 'just now';
        } else {
          return `+${formatTimeDuration(absTimeSince)} future`;
        }
      }

      if (timeSince < 1000) {
        return 'just now';
      }
      return formatTimeDuration(timeSince) + ' ago';
    } catch (error) {
      console.error(`Time parsing error for ${unit.id}:`, error);
      return 'parse error';
    }
  }, [formatTimeDuration]);

  // Function to get logs for a specific unit
  const getUnitLogs = useCallback((unitId: string) => {
    return logs.filter(log => log.origin?.id === unitId);
  }, [logs]);

  // Function to group logs by message type
  const groupLogsByType = useCallback((unitLogs: LogEntry[]) => {
    const grouped: { [key: string]: LogEntry[] } = {};
    unitLogs.forEach(log => {
      const messageType = log.msg?.type_ || 'Unknown';
      if (!grouped[messageType]) {
        grouped[messageType] = [];
      }
      grouped[messageType].push(log);
    });
    return grouped;
  }, []);

  // Function to fetch more comprehensive voltage data from Flask server
  const fetchVoltageData = useCallback(async (unitId: string, startDate?: string, endDate?: string) => {
    try {
      console.log(`🔋 Fetching voltage data for ${unitId} from ${startDate} to ${endDate}`);

      // Use the same endpoint but we'll filter the data client-side for now
      // In a production environment, you'd want to add server-side filtering
      const response = await fetch("/api/external-logs");

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const allData = await response.json();
      console.log(`📊 Retrieved ${Array.isArray(allData) ? allData.length : 0} total logs for voltage analysis`);

      // Debug: Check what message types we have for this unit
      const unitMessages = Array.isArray(allData) ? allData.filter(log => log.origin?.id === unitId) : [];
      const messageTypes = [...new Set(unitMessages.map(log => log.msg?.type_))];
      console.log(`🔍 ${unitId} has ${unitMessages.length} total messages with types:`, messageTypes);

      // Filter for voltage messages from the specific unit
      const voltageMessages = Array.isArray(allData) ? allData.filter(log => {
        if (log.origin?.id !== unitId) return false;
        if (log.msg?.type_ !== 'VoltageMessage') return false;
        if (log.msg?.battery === undefined) return false;
        return true;
      }) : [];

      console.log(`🔋 Found ${voltageMessages.length} voltage messages for ${unitId}`);

      // Debug: Show date range of voltage messages if any exist
      if (voltageMessages.length > 0) {
        const dates = voltageMessages.map(m => new Date(m.time));
        const oldestDate = new Date(Math.min(...dates));
        const newestDate = new Date(Math.max(...dates));
        console.log(`📅 Voltage data spans from ${oldestDate.toLocaleString()} to ${newestDate.toLocaleString()}`);
      }

      const start = startDate ? new Date(startDate + 'T00:00:00Z').getTime() : 0;
      const end = endDate ? new Date(endDate + 'T23:59:59Z').getTime() : Date.now();

      console.log(`📅 Filtering voltage data for ${unitId} between ${new Date(start).toLocaleString()} and ${new Date(end).toLocaleString()}`);

      const filteredData = voltageMessages
        .filter(log => {
          const logTime = new Date(log.time).getTime();
          return logTime >= start && logTime <= end;
        });

      console.log(`🔋 After date filtering: ${filteredData.length} voltage messages for ${unitId}`);

      return filteredData
        .sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime()) // Sort by time ascending
        .map((log, index) => ({
          time: new Date(log.time).toLocaleString('en-US', {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
          }),
          fullTime: new Date(log.time).toLocaleString(),
          timestamp: new Date(log.time).getTime(),
          unitId: log.origin?.id || 'Unknown',
          battery: Number(log.msg?.battery || 0),
          solar: Number(log.msg?.solar || 0),
          system: Number(log.msg?.system || 0),
          index
        }));
    } catch (error) {
      console.error(`❌ Error fetching voltage data for ${unitId}:`, error);
      return [];
    }
  }, []);

  // Function to get voltage data for a specific unit with date range filtering (fallback to current logs)
  const getUnitVoltageData = useCallback((unitId: string, startDate?: string, endDate?: string) => {
    const start = startDate ? new Date(startDate + 'T00:00:00Z').getTime() : 0;
    const end = endDate ? new Date(endDate + 'T23:59:59Z').getTime() : Date.now();

    return logs
      .filter(log => {
        if (log.origin?.id !== unitId) return false;
        if (log.msg?.type_ !== 'VoltageMessage') return false;
        if (log.msg?.battery === undefined) return false;

        // Date range filtering
        const logTime = new Date(log.time).getTime();
        return logTime >= start && logTime <= end;
      })
      .sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime()) // Sort by time ascending
      .map((log, index) => ({
        time: new Date(log.time).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: '2-digit',
          minute: '2-digit'
        }),
        fullTime: new Date(log.time).toLocaleString(),
        timestamp: new Date(log.time).getTime(),
        unitId: log.origin?.id || 'Unknown',
        battery: Number(log.msg?.battery || 0),
        solar: Number(log.msg?.solar || 0),
        system: Number(log.msg?.system || 0),
        index
      }));
  }, [logs]);

  // Function to get GPS data for a specific unit
  const getUnitGpsData = useCallback((unitId: string) => {
    return logs
      .filter(log =>
        log.origin?.id === unitId && // Specific unit
        log.msg?.type_ === 'GpsMessage' &&
        log.msg?.latitude !== undefined &&
        log.msg?.longitude !== undefined
      )
      .sort((a, b) => new Date(a.time).getTime() - new Date(b.time).getTime()) // Sort by time ascending
      .slice(-50) // Last 50 GPS readings
      .map((log, index) => ({
        time: new Date(log.time).toLocaleTimeString(),
        timestamp: new Date(log.time).getTime(),
        latitude: Number(log.msg?.latitude || 0),
        longitude: Number(log.msg?.longitude || 0),
        altitude: Number(log.msg?.altitude || 0),
        satellites: Number(log.msg?.satellites || 0),
        accuracy: Number(log.msg?.accuracy || 0),
        index
      }));
  }, [logs]);

  // Function to load comprehensive voltage data
  const loadVoltageData = useCallback(async (unitId: string) => {
    setVoltageLoading(true);
    try {
      const data = await fetchVoltageData(unitId, voltageStartDate, voltageEndDate);
      setVoltageData(data);
      console.log(`✅ Loaded ${data.length} voltage data points for ${unitId}`);
    } catch (error) {
      console.error('Failed to load voltage data:', error);
      // Fallback to current logs
      const fallbackData = getUnitVoltageData(unitId, voltageStartDate, voltageEndDate);
      setVoltageData(fallbackData);
      console.log(`📋 Using fallback: ${fallbackData.length} voltage data points from current logs`);
    } finally {
      setVoltageLoading(false);
    }
  }, [fetchVoltageData, getUnitVoltageData, voltageStartDate, voltageEndDate]);

  // Function to handle unit click
  const handleUnitClick = useCallback((unitId: string) => {
    setSelectedUnit(unitId);
    setUnitModalView('logs'); // Reset to logs view when opening

    // Load voltage data if it's a buoy
    if (getUnitType(unitId) === 'buoy') {
      loadVoltageData(unitId);
    }

    // Get the last message time for this unit
    const unit = reportedUnits.get(unitId);
    if (unit) {
      const lastMessageTime = new Date(unit.lastMessageTime).getTime();

      // Start timer to update time since last message
      const updateTimer = () => {
        const now = Date.now();
        setTimeSinceLastMessage(now - lastMessageTime);
      };

      // Initial update
      updateTimer();

      // Set up interval to update every second
      modalTimerRef.current = setInterval(updateTimer, 1000);
    }
  }, [reportedUnits, loadVoltageData]);

  // Function to close unit detail modal
  const closeUnitModal = useCallback(() => {
    setSelectedUnit(null);
    setTimeSinceLastMessage(0);

    // Clear the timer
    if (modalTimerRef.current) {
      clearInterval(modalTimerRef.current);
      modalTimerRef.current = null;
    }
  }, []);

  // Function to update unit timeout configuration
  const updateUnitTimeouts = useCallback((unitId: string, recentTimeout: number, activeTimeout: number) => {
    setReportedUnits(prevUnits => {
      const updatedUnits = new Map(prevUnits);
      const existingUnit = updatedUnits.get(unitId);

      if (existingUnit) {
        updatedUnits.set(unitId, {
          ...existingUnit,
          recentTimeout,
          activeTimeout
        });
      }

      return updatedUnits;
    });
  }, []);

  // Function to filter units based on auto-hide settings
  const getVisibleUnits = useCallback(() => {
    if (!autoHideEnabled) {
      return Array.from(reportedUnits.values());
    }

    const now = Date.now();
    return Array.from(reportedUnits.values()).filter(unit => {
      const timeSinceLastMessage = now - new Date(unit.lastMessageTime).getTime();
      return timeSinceLastMessage <= autoHideTimeout;
    });
  }, [reportedUnits, autoHideEnabled, autoHideTimeout]);

  // Function to update unit tracking based on new logs
  const updateUnitTracking = useCallback((newLogs: LogEntry[]) => {
    console.log("🔄 updateUnitTracking called with", newLogs.length, "logs");

    setReportedUnits(prevUnits => {
      const updatedUnits = new Map(prevUnits);
      let newMessagesCount = 0;

      // Log all unit IDs being processed
      const unitIdsInBatch = [...new Set(newLogs.map(log => log.origin?.id).filter(Boolean))];
      console.log("🔄 Processing unit IDs:", unitIdsInBatch);

      newLogs.forEach(log => {
        if (log.origin?.id && (log.time || log.forwarder_processed_at)) {
          const unitId = log.origin.id;
          const existingUnit = updatedUnits.get(unitId);

          // Use either device time or server processing time based on per-unit setting
          // Always fallback to device time if server time is not available
          const unitPreferServerTime = existingUnit?.useServerTime || false;
          const timeToUse = unitPreferServerTime && log.server_received_at ? log.server_received_at : log.time;

          if (!timeToUse) {
            console.warn(`No valid timestamp for ${unitId}:`, { deviceTime: log.time, serverTime: log.server_received_at });
            return;
          }

          // Validate timestamp with UTC parsing
          const utcTimeStr = timeToUse + (timeToUse.includes('Z') ? '' : 'Z');
          const logTimestamp = new Date(utcTimeStr).getTime();
          if (isNaN(logTimestamp)) {
            console.warn(`Invalid timestamp for ${unitId}:`, timeToUse);
            return;
          }

          // Debug logging for message processing
          // Enhanced logging for tracked units (including GPS-less units)
          const isTrackedUnit = ['2-04', '2-06', '2-02', '3-02'].includes(unitId);

          // Log fallback for tracked units
          if (isTrackedUnit && unitPreferServerTime && !log.server_received_at) {
            console.log(`⚠️  ${unitId}: No server time available, using device time as fallback`);
          }

          if (isTrackedUnit) {
            console.log(`🎯 TRACKING ${unitId}:`, {
              deviceTime: log.time,
              serverTime: log.server_received_at,
              unitPreferServerTime,
              timeSource: unitPreferServerTime ? 'server' : 'device',
              timeUsed: timeToUse,
              logTimestamp: new Date(logTimestamp).toISOString(),
              clearTimestamp: new Date(clearTimestamp).toISOString(),
              isNewer: logTimestamp >= clearTimestamp,
              messageType: log.msg?.type_,
              currentTime: new Date().toISOString()
            });
          } else {
            console.log(`Processing message from ${unitId}:`, {
              deviceTime: log.time,
              serverTime: log.server_received_at,
              unitPreferServerTime,
              timeSource: unitPreferServerTime ? 'server' : 'device',
              timeUsed: timeToUse,
              logTimestamp: new Date(logTimestamp).toISOString(),
              clearTimestamp: new Date(clearTimestamp).toISOString(),
              isNewer: logTimestamp >= clearTimestamp,
              messageType: log.msg?.type_
            });
          }

          // Allow all messages to be tracked (no age filtering for unit display)

          // Create unique message ID to avoid duplicates within the same processing cycle
          // Use both device and server timestamps to ensure we don't miss updates when switching time sources
          const messageId = `${unitId}-${log.time}-${log.server_received_at || 'no-server'}-${log.msg?.type_}`;
          const isDuplicate = processedMessageIds.current.has(messageId);

          if (isDuplicate) {
            if (isTrackedUnit) {
              console.log(`🚫 DUPLICATE: Skipping already processed ${unitId} message: ${messageId}`);
            } else {
              console.log(`Skipping duplicate message: ${messageId}`);
            }
            // Skip unit tracking for duplicates, but still allow the log to appear in the display
            return;
          }

          processedMessageIds.current.add(messageId);
          newMessagesCount++;

          if (isTrackedUnit) {
            console.log(`✅ UPDATING: ${unitId} with ${log.msg?.type_} at ${log.time}`);
          } else {
            console.log(`✅ Updating unit ${unitId} with message type ${log.msg?.type_}`);
          }

          // Always update the unit if it's new, or if this message is newer
          // Also update if we have new server timestamp data that wasn't previously available
          let shouldUpdate = !existingUnit;

          if (existingUnit) {
            const existingTimestamp = new Date(existingUnit.lastMessageTime + (existingUnit.lastMessageTime.includes('Z') ? '' : 'Z')).getTime();
            const isNewer = logTimestamp > existingTimestamp;
            const hasNewServerTime = log.server_received_at && !existingUnit.lastServerTime;

            shouldUpdate = isNewer || hasNewServerTime;

            if (isTrackedUnit) {
              console.log(`📝 ${unitId} update decision:`, {
                isNewer,
                hasNewServerTime,
                shouldUpdate,
                existingTimestamp: new Date(existingTimestamp).toISOString(),
                newTimestamp: new Date(logTimestamp).toISOString()
              });
            }
          }

          if (shouldUpdate) {
            updatedUnits.set(unitId, {
              id: unitId,
              lastMessageTime: log.time, // Always store device time
              lastServerTime: log.server_received_at, // Store server time separately
              messageCount: existingUnit ? existingUnit.messageCount + 1 : 1,
              lastMessageType: log.msg?.type_ || 'Unknown',
              type: getUnitType(unitId),
              // Preserve existing custom settings or set defaults
              recentTimeout: existingUnit?.recentTimeout,
              activeTimeout: existingUnit?.activeTimeout,
              useServerTime: existingUnit?.useServerTime || false,
              colorFadeTimeout: existingUnit?.colorFadeTimeout || 600000 // Default 10 minutes
            });

            if (isTrackedUnit) {
              console.log(`✅ UPDATED ${unitId} to newer timestamp:`, {
                deviceTime: log.time,
                serverTime: log.server_received_at,
                timeUsed: timeToUse,
                hasServerTime: !!log.server_received_at
              });
            }
          } else {
            // Still count the message but don't update timestamp
            if (existingUnit) {
              updatedUnits.set(unitId, {
                ...existingUnit,
                messageCount: existingUnit.messageCount + 1
              });
            }
            if (isTrackedUnit) {
              console.log(`📊 COUNTED ${unitId} message but kept existing newer timestamp`);
            }
          }
        }
      });

      if (newMessagesCount > 0) {
        console.log(`📊 Processed ${newMessagesCount} new messages`);
      }

      const currentUnitIds = Array.from(updatedUnits.keys());
      console.log(`📊 Current tracked units (${currentUnitIds.length}):`, currentUnitIds);

      // Specifically check for 2-04
      if (updatedUnits.has('2-04')) {
        const unit204 = updatedUnits.get('2-04');
        console.log(`🔍 Unit 2-04 status:`, unit204);
      } else {
        console.log(`⚠️  Unit 2-04 not found in tracked units`);
      }

      return updatedUnits;
    });
  }, [clearTimestamp]);


  const fetchLogs = useCallback(async () => {
    console.log("🔄 Fetching logs at:", new Date().toLocaleTimeString());
    try {
      setError(null);
      setConnectionStatus('connected');

      // Fetch from external server with timeout and retries
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 10000); // 10 second timeout

      const response = await fetch("/api/external-logs", {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
        },
        signal: controller.signal
      });

      clearTimeout(timeoutId);

      if (!response.ok) {
        // Handle 502 Bad Gateway specifically
        if (response.status === 502) {
          const errorData = await response.json().catch(() => ({}));
          console.warn("⚠️ Flask server temporarily unavailable:", errorData.details || response.statusText);
          throw new Error(`Flask server temporarily unavailable: ${errorData.details || response.statusText}`);
        }
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      console.log("📊 Received logs:", Array.isArray(data) ? data.length : 0, "entries");

      // Debug: Check for logs with invalid timestamps
      if (Array.isArray(data) && data.length > 0) {
        const logsWithInvalidTimestamps = data.filter(log => isNaN(new Date(log.time).getTime()));
        if (logsWithInvalidTimestamps.length > 0) {
          console.warn("⚠️  Found logs with invalid timestamps:", logsWithInvalidTimestamps.length);
          logsWithInvalidTimestamps.forEach(log => {
            console.warn(`��️  Invalid timestamp for ${log.origin?.id}: "${log.time}"`);
          });
        }
      }

      // Debug: Log all unique unit IDs in received data
      if (Array.isArray(data) && data.length > 0) {
        const unitIds = [...new Set(data.map(log => log.origin?.id).filter(Boolean))];
        console.log("📊 Unique unit IDs in received data:", unitIds);

        // Check specifically for 2-02, 2-04 and 2-06
        const unit202Messages = data.filter(log => log.origin?.id === '2-02');
        const unit204Messages = data.filter(log => log.origin?.id === '2-04');
        const unit206Messages = data.filter(log => log.origin?.id === '2-06');

        console.log("���� Flask forwarded units check:");

        if (unit202Messages.length > 0) {
          console.log("🔍 Found 2-02 messages:", unit202Messages.length, "messages");
          console.log("🔍 Latest 2-02 message:", unit202Messages[0]);
          console.log("🔍 2-02 message time:", unit202Messages[0].time);
          console.log("🔍 2-02 parsed time:", new Date(unit202Messages[0].time));
        } else {
          console.log("⚠️  No 2-02 messages found in received data");
        }

        if (unit204Messages.length > 0) {
          console.log("🔍 Found 2-04 messages:", unit204Messages.length, "messages");
          console.log("🔍 Latest 2-04 message:", unit204Messages[0]);
          console.log("🔍 2-04 message time:", unit204Messages[0].time);
        } else {
          console.log("⚠️  No 2-04 messages found in received data");
        }

        if (unit206Messages.length > 0) {
          console.log("���� Found 2-06 messages:", unit206Messages.length, "messages");
          console.log("🔍 Latest 2-06 message:", unit206Messages[0]);
          console.log("🔍 2-06 message time:", unit206Messages[0].time);
        } else {
          console.log("⚠��  No 2-06 messages found in received data");
        }
      }

      // Sort by time (newest first) and limit to 50 entries
      const sortedLogs = Array.isArray(data)
        ? data
            .sort((a, b) => {
              const timeA = new Date(a.time).getTime();
              const timeB = new Date(b.time).getTime();

              // Handle invalid timestamps - put them at the end but still include them
              if (isNaN(timeA) && isNaN(timeB)) return 0;
              if (isNaN(timeA)) return 1; // a goes after b
              if (isNaN(timeB)) return -1; // b goes after a

              return timeB - timeA; // newest first
            })
            .slice(0, 50)
        : [];

      console.log("📊 After sorting and limiting, logs count:", sortedLogs.length);

      if (sortedLogs.length === 0 && Array.isArray(data) && data.length > 0) {
        console.error("❌ CRITICAL: Received", data.length, "logs but after sorting got 0 logs!");
        console.error("❌ First raw log:", data[0]);
        console.error("❌ Sample timestamps:", data.slice(0, 3).map(log => ({
          id: log.origin?.id,
          time: log.time,
          parsed: new Date(log.time),
          isValid: !isNaN(new Date(log.time).getTime())
        })));
      }

      // Debug: Check if 2-02, 2-04 and 2-06 made it through the sorting/limiting
      const unit202InSorted = sortedLogs.filter(log => log.origin?.id === '2-02');
      const unit204InSorted = sortedLogs.filter(log => log.origin?.id === '2-04');
      const unit206InSorted = sortedLogs.filter(log => log.origin?.id === '2-06');

      console.log("🔍 2-02 in sorted logs:", unit202InSorted.length,
                  unit202InSorted.length > 0 ? `latest: ${unit202InSorted[0].time}` : "none");
      console.log("🔍 2-04 in sorted logs:", unit204InSorted.length,
                  unit204InSorted.length > 0 ? `latest: ${unit204InSorted[0].time}` : "none");
      console.log("🔍 2-06 in sorted logs:", unit206InSorted.length,
                  unit206InSorted.length > 0 ? `latest: ${unit206InSorted[0].time}` : "none");

      setLogs(sortedLogs);

      // Clear processed messages before unit tracking to ensure fresh tracking
      // but preserve the logs display (logs array is independent of duplicate tracking)
      const previousProcessedCount = processedMessageIds.current.size;
      console.log("🔄 Clearing", previousProcessedCount, "previously processed message IDs");
      processedMessageIds.current.clear();

      // Update unit tracking for all received logs
      updateUnitTracking(sortedLogs);

      setLastUpdate(new Date());
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : "Failed to fetch logs";

      // Handle different types of errors with appropriate messaging
      if (err instanceof Error) {
        if (err.name === 'AbortError') {
          setError("Request timeout - Flask server is taking too long to respond. It may be processing data or restarting.");
          console.warn("⏱️ Request timeout - Flask server slow to respond");
        } else if (err.message.includes('Flask server temporarily unavailable')) {
          setError("Flask server temporarily unavailable - retrying automatically...");
          setConnectionStatus('reconnecting');
          console.warn("⚠️ Flask server temporarily unavailable, will retry");
          // Don't show this as a persistent error, it will retry automatically
          setTimeout(() => setError(null), 3000);
        } else {
          setError(errorMessage);
          setConnectionStatus('error');
          console.error("❌ Error fetching logs:", err);
        }
      } else {
        setError(errorMessage);
        setConnectionStatus('error');
        console.error("❌ Error fetching logs:", err);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  const toggleAutoRefresh = useCallback(() => {
    if (isAutoRefreshActive) {
      // Stop auto-refresh
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
      setIsAutoRefreshActive(false);
    } else {
      // Start auto-refresh
      intervalRef.current = setInterval(fetchLogs, 5000);
      setIsAutoRefreshActive(true);
    }
  }, [isAutoRefreshActive, fetchLogs]);


  // Initial fetch and setup auto-refresh
  useEffect(() => {
    fetchLogs();

    // Set up auto-refresh every 5 seconds for more responsive updates
    if (isAutoRefreshActive) {
      intervalRef.current = setInterval(fetchLogs, 5000);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [fetchLogs, isAutoRefreshActive]);

  // Update current time every second for real-time displays
  useEffect(() => {
    timeUpdateRef.current = setInterval(() => {
      setCurrentTime(Date.now());
    }, 1000);

    return () => {
      if (timeUpdateRef.current) {
        clearInterval(timeUpdateRef.current);
      }
    };
  }, []);

  // Cleanup modal timer on unmount
  useEffect(() => {
    return () => {
      if (modalTimerRef.current) {
        clearInterval(modalTimerRef.current);
      }
    };
  }, []);

  const formatTime = (timeStr: string) => {
    try {
      // Parse as UTC
      const utcDate = new Date(timeStr + (timeStr.includes('Z') ? '' : 'Z')); // Ensure UTC parsing

      // Format UTC time
      const utcFormatted = utcDate.toLocaleString('en-US', {
        timeZone: 'UTC',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit'
      });

      // Format EST time
      const estFormatted = utcDate.toLocaleString('en-US', {
        timeZone: 'America/New_York', // EST/EDT
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit'
      });

      return `${utcFormatted} UTC\n${estFormatted} EST`;
    } catch {
      return timeStr;
    }
  };

  const formatFlaskTime = (timeStr: string | undefined) => {
    if (!timeStr) return 'N/A';

    try {
      // Parse as UTC (Flask server provides ISO format)
      const utcDate = new Date(timeStr);

      if (isNaN(utcDate.getTime())) {
        return 'Invalid time';
      }

      // Format in EST
      return utcDate.toLocaleString('en-US', {
        timeZone: 'America/New_York', // EST/EDT
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit'
      });
    } catch {
      return timeStr;
    }
  };

  const formatMsgDetails = (msg: any) => {
    if (!msg) return "N/A";
    try {
      return JSON.stringify(msg, null, 2);
    } catch {
      return String(msg);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50">
      {/* Header */}
      <div className="bg-white/80 backdrop-blur-sm border-b border-slate-200/60 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center">
                <Database className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-xl font-semibold text-slate-900">Log Dashboard</h1>
                <p className="text-sm text-slate-500">Real-time monitoring</p>
              </div>
            </div>
            
            <div className="flex items-center space-x-4">
              {/* System Configuration Link */}
              <Link to="/system-config">
                <Button variant="outline" size="sm" className="flex items-center space-x-2">
                  <Cog className="w-4 h-4" />
                  <span>System Config</span>
                </Button>
              </Link>
              {/* Connection Status Indicator */}
              <div className="flex items-center space-x-2">
                <div className={`w-2 h-2 rounded-full ${
                  connectionStatus === 'connected' ? 'bg-green-500' :
                  connectionStatus === 'reconnecting' ? 'bg-yellow-500 animate-pulse' :
                  'bg-red-500'
                }`}></div>
                <span className="text-xs text-slate-500">
                  {connectionStatus === 'connected' ? 'Connected' :
                   connectionStatus === 'reconnecting' ? 'Reconnecting...' :
                   'Connection Error'}
                </span>
              </div>
              {lastUpdate && (
                <div className="text-sm text-slate-600">
                  Last update: {lastUpdate.toLocaleTimeString()}
                </div>
              )}
              <Button
                onClick={fetchLogs}
                disabled={loading}
                variant="outline"
                size="sm"
                className="flex items-center space-x-2"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </Button>
              <Button
                onClick={toggleAutoRefresh}
                variant="outline"
                size="sm"
                className="flex items-center space-x-2"
              >
                {isAutoRefreshActive ? (
                  <Pause className="w-4 h-4" />
                ) : (
                  <Play className="w-4 h-4" />
                )}
                <span>{isAutoRefreshActive ? 'Pause' : 'Resume'}</span>
              </Button>
              <Button
                onClick={() => {
                  console.log("🔧 Settings button clicked!");
                  setShowSettings(true);
                  console.log("🔧 setShowSettings(true) called");
                }}
                variant="outline"
                size="sm"
                className="flex items-center space-x-2"
              >
                <Settings className="w-4 h-4" />
                <span>Settings</span>
              </Button>
              <Button
                onClick={async () => {
                  console.log("🧹 Clearing all dashboard data...");

                  // Clear all frontend state
                  setLogs([]);
                  setReportedUnits(new Map());
                  setError(null);
                  setSelectedUnit(null);
                  setTimeSinceLastMessage(0);
                  setLastUpdate(null);
                  setClearTimestamp(Date.now());
                  processedMessageIds.current.clear();

                  // Try to clear server data if possible
                  try {
                    const response = await fetch('/api/external-logs/clear', { method: 'POST' });
                    if (response.ok) {
                      console.log("✅ Server data cleared");
                    } else {
                      console.log("⚠️ Server clear not available - filtering old messages");
                    }
                  } catch (error) {
                    console.log("⚠️ Server clear failed - filtering old messages");
                  }

                  console.log("🧹 Dashboard cleared - units will only appear with NEW messages");
                }}
                variant="outline"
                size="sm"
                className="flex items-center space-x-2 text-red-600 border-red-200 hover:bg-red-50"
              >
                <X className="w-4 h-4" />
                <span>Clear Data</span>
              </Button>
              <div className="flex items-center space-x-1">
                <div className={`w-2 h-2 rounded-full ${isAutoRefreshActive ? 'bg-green-500 animate-pulse' : 'bg-gray-400'}`}></div>
                <RefreshCw className={`w-4 h-4 text-slate-400 ${loading ? 'animate-spin' : ''}`} />
                <span className="text-xs text-slate-500">Auto-refresh: 5s {isAutoRefreshActive ? '(Active)' : '(Paused)'}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {error && (
          <div className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 text-red-500 mr-3" />
              <div>
                <h3 className="text-sm font-medium text-red-800">Connection Error</h3>
                <p className="text-sm text-red-700 mt-1">{error}</p>
              </div>
            </div>
          </div>
        )}

        {/* Unit Status Display */}
        {reportedUnits.size > 0 && (
          <div className="mb-6 bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200/60">
              <h2 className="text-lg font-medium text-slate-900">
                Unit Status ({(() => {
                  const visibleUnits = getVisibleUnits();
                  const totalHidden = reportedUnits.size - visibleUnits.length;
                  return `${visibleUnits.length} units visible${totalHidden > 0 ? `, ${totalHidden} hidden` : ''}`;
                })()})
              </h2>
              <div className="flex items-center justify-between mt-2">
                <div className="flex items-center space-x-6">
                  <div className="flex items-center space-x-2">
                    <div className="w-3 h-3 rounded-full bg-blue-500"></div>
                    <span className="text-sm text-slate-600">
                      Buoys ({getVisibleUnits().filter(u => u.type === 'buoy').length})
                    </span>
                  </div>
                  <div className="flex items-center space-x-2">
                    <div className="w-3 h-3 rounded-full bg-purple-500"></div>
                    <span className="text-sm text-slate-600">
                      Shore Stations ({getVisibleUnits().filter(u => u.type === 'shore-station').length})
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Buoys Section */}
            {getVisibleUnits().filter(u => u.type === 'buoy').length > 0 && (
              <div className="px-6 py-4 border-b border-slate-100">
                <h3 className="text-md font-medium text-blue-700 mb-3 flex items-center">
                  <div className="w-4 h-4 rounded-full bg-blue-500 mr-2"></div>
                  Buoys
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3">
                  {getVisibleUnits()
                    .filter(unit => unit.type === 'buoy')
                    .sort((a, b) => a.id.localeCompare(b.id))
                    .map((unit) => {
                      // Use appropriate timestamp based on unit preference
                      const timeToCheck = unit.useServerTime && unit.lastServerTime ? unit.lastServerTime : unit.lastMessageTime;

                      // Clean timestamp using same logic as calculateTimeSinceLastMessage
                      let cleanTimeStr = timeToCheck;
                      if (cleanTimeStr.includes('.')) {
                        const parts = cleanTimeStr.split('.');
                        if (parts.length === 2) {
                          const beforeDecimal = parts[0];
                          const afterDecimal = parts[1];
                          const timezoneMatch = afterDecimal.match(/([Z+\-].*)$/);
                          const timezoneInfo = timezoneMatch ? timezoneMatch[1] : '';
                          const decimalPart = timezoneMatch ? afterDecimal.replace(timezoneMatch[1], '') : afterDecimal;
                          const milliseconds = decimalPart.length > 3 ? decimalPart.substring(0, 3) : decimalPart.padEnd(3, '0');
                          cleanTimeStr = `${beforeDecimal}.${milliseconds}${timezoneInfo}`;
                        }
                      }
                      cleanTimeStr = cleanTimeStr.replace(/\+00:00$/, 'Z');

                      const timeDate = new Date(cleanTimeStr);
                      const timeSinceLastMessage = Date.now() - timeDate.getTime();
                      // Use unit-specific color fade timeout (default 10 minutes)
                      const unitColorFadeTimeout = unit.colorFadeTimeout || 600000;
                      const fadeFactor = calculateFadeFactor(timeSinceLastMessage, unitColorFadeTimeout);
                      const colors = getUnitColors(fadeFactor, 'buoy');

                      // Debug color calculation for problematic units
                      if (unit.id === '2-04' || unit.id === '2-06') {
                        console.log(`🎨 COLOR DEBUG ${unit.id}:`, {
                          rawTimestamp: unit.useServerTime ? unit.lastServerTime : unit.lastMessageTime,
                          cleanedTimestamp: cleanTimeStr,
                          parsedDate: timeDate,
                          timeSinceLastMessage: timeSinceLastMessage,
                          timeSinceMinutes: Math.round(timeSinceLastMessage / 60000),
                          unitColorFadeTimeout: unitColorFadeTimeout,
                          fadeTimeoutMinutes: Math.round(unitColorFadeTimeout / 60000),
                          fadeFactor: fadeFactor,
                          backgroundColor: colors.backgroundColor,
                          borderColor: colors.borderColor
                        });
                      }

                      return (
                        <div
                          key={unit.id}
                          onClick={() => handleUnitClick(unit.id)}
                          className={`p-3 rounded-lg border-2 transition-all duration-500 cursor-pointer hover:shadow-lg hover:scale-105 ${colors.shadow}`}
                          style={{
                            borderColor: colors.borderColor,
                            backgroundColor: colors.backgroundColor,
                            opacity: colors.opacity
                          }}
                        >
                          <div className="text-center">
                            <div
                              className="text-xs font-medium mb-1"
                              style={{ color: colors.textColorDark }}
                            >
                              BUOY
                            </div>
                            <div
                              className="text-sm font-bold"
                              style={{ color: colors.textColorDark }}
                            >
                              {unit.id}
                            </div>
                            <div
                              className={`w-3 h-3 rounded-full mx-auto mt-1 transition-all duration-500 ${
                                fadeFactor < 0.5 ? 'animate-pulse shadow-md' : ''
                              }`}
                              style={{ backgroundColor: colors.indicatorColor }}
                            ></div>
                            <div
                              className="text-xs mt-1"
                              style={{ color: colors.textColorMedium }}
                            >
                              {unit.messageCount} msgs
                            </div>
                            <div
                              className="text-xs"
                              style={{ color: colors.textColorMedium }}
                            >
                              {calculateTimeSinceLastMessage(unit, currentTime)}
                            </div>
                            <div
                              className="text-xs truncate"
                              style={{ color: colors.textColorMedium }}
                              title={unit.lastMessageType}
                            >
                              {unit.lastMessageType}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}

            {/* Shore Stations Section */}
            {getVisibleUnits().filter(u => u.type === 'shore-station').length > 0 && (
              <div className="px-6 py-4">
                <h3 className="text-md font-medium text-purple-700 mb-3 flex items-center">
                  <div className="w-4 h-4 rounded-full bg-purple-500 mr-2"></div>
                  Shore Stations
                </h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3">
                  {getVisibleUnits()
                    .filter(unit => unit.type === 'shore-station')
                    .sort((a, b) => a.id.localeCompare(b.id))
                    .map((unit) => {
                      // Use appropriate timestamp based on unit preference
                      const timeToCheck = unit.useServerTime && unit.lastServerTime ? unit.lastServerTime : unit.lastMessageTime;

                      // Clean timestamp using same logic as calculateTimeSinceLastMessage
                      let cleanTimeStr = timeToCheck;
                      if (cleanTimeStr.includes('.')) {
                        const parts = cleanTimeStr.split('.');
                        if (parts.length === 2) {
                          const beforeDecimal = parts[0];
                          const afterDecimal = parts[1];
                          const timezoneMatch = afterDecimal.match(/([Z+\-].*)$/);
                          const timezoneInfo = timezoneMatch ? timezoneMatch[1] : '';
                          const decimalPart = timezoneMatch ? afterDecimal.replace(timezoneMatch[1], '') : afterDecimal;
                          const milliseconds = decimalPart.length > 3 ? decimalPart.substring(0, 3) : decimalPart.padEnd(3, '0');
                          cleanTimeStr = `${beforeDecimal}.${milliseconds}${timezoneInfo}`;
                        }
                      }
                      cleanTimeStr = cleanTimeStr.replace(/\+00:00$/, 'Z');

                      const timeDate = new Date(cleanTimeStr);
                      const timeSinceLastMessage = Date.now() - timeDate.getTime();
                      // Use unit-specific color fade timeout (default 10 minutes)
                      const unitColorFadeTimeout = unit.colorFadeTimeout || 600000;
                      const fadeFactor = calculateFadeFactor(timeSinceLastMessage, unitColorFadeTimeout);
                      const colors = getUnitColors(fadeFactor, 'shore-station');

                      // Debug color calculation for problematic units
                      if (unit.id === '2-04' || unit.id === '2-06') {
                        console.log(`🎨 COLOR DEBUG ${unit.id}:`, {
                          rawTimestamp: unit.useServerTime ? unit.lastServerTime : unit.lastMessageTime,
                          cleanedTimestamp: cleanTimeStr,
                          parsedDate: timeDate,
                          timeSinceLastMessage: timeSinceLastMessage,
                          timeSinceMinutes: Math.round(timeSinceLastMessage / 60000),
                          unitColorFadeTimeout: unitColorFadeTimeout,
                          fadeTimeoutMinutes: Math.round(unitColorFadeTimeout / 60000),
                          fadeFactor: fadeFactor,
                          backgroundColor: colors.backgroundColor,
                          borderColor: colors.borderColor
                        });
                      }

                      return (
                        <div
                          key={unit.id}
                          onClick={() => handleUnitClick(unit.id)}
                          className={`p-3 rounded-lg border-2 transition-all duration-500 cursor-pointer hover:shadow-lg hover:scale-105 ${colors.shadow}`}
                          style={{
                            borderColor: colors.borderColor,
                            backgroundColor: colors.backgroundColor,
                            opacity: colors.opacity
                          }}
                        >
                          <div className="text-center">
                            <div
                              className="text-xs font-medium mb-1"
                              style={{ color: colors.textColorDark }}
                            >
                              SHORE
                            </div>
                            <div
                              className="text-sm font-bold"
                              style={{ color: colors.textColorDark }}
                            >
                              {unit.id}
                            </div>
                            <div
                              className={`w-3 h-3 rounded-full mx-auto mt-1 transition-all duration-500 ${
                                fadeFactor < 0.5 ? 'animate-pulse shadow-md' : ''
                              }`}
                              style={{ backgroundColor: colors.indicatorColor }}
                            ></div>
                            <div
                              className="text-xs mt-1"
                              style={{ color: colors.textColorMedium }}
                            >
                              {unit.messageCount} msgs
                            </div>
                            <div
                              className="text-xs"
                              style={{ color: colors.textColorMedium }}
                            >
                              {calculateTimeSinceLastMessage(unit, currentTime)}
                            </div>
                            <div
                              className="text-xs truncate"
                              style={{ color: colors.textColorMedium }}
                              title={unit.lastMessageType}
                            >
                              {unit.lastMessageType}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                </div>
              </div>
            )}
          </div>
        )}


        <div className="bg-white rounded-xl shadow-sm border border-slate-200/60 overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200/60">
            <h2 className="text-lg font-medium text-slate-900">
              System Logs ({logs.length} of last 50 entries)
            </h2>
            <p className="text-sm text-slate-500 mt-1">
              Live feed from http://127.0.0.1:3000/logs (via proxy) - newest first
            </p>
          </div>

          <div className="overflow-x-auto">
            {loading && logs.length === 0 ? (
              <div className="flex items-center justify-center py-12">
                <RefreshCw className="w-6 h-6 text-slate-400 animate-spin mr-3" />
                <span className="text-slate-600">Loading logs...</span>
              </div>
            ) : logs.length === 0 ? (
              <div className="flex items-center justify-center py-12">
                <div className="text-center">
                  <Database className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                  <p className="text-slate-500">No log entries found</p>
                </div>
              </div>
            ) : (
              <table className="w-full">
                <thead className="bg-slate-50">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Time
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Origin ID
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Message Type
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Message Details
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Time on Flask
                    </th>
                  </tr>
                </thead>
                <tbody className="bg-white divide-y divide-slate-200">
                  {logs.map((log, index) => (
                    <tr key={index} className="hover:bg-slate-50 transition-colors">
                      <td className="px-6 py-4 text-sm text-slate-900">
                        <div className="whitespace-pre-line font-mono text-xs leading-tight">
                          {formatTime(log.time)}
                        </div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                        {log.origin?.id || "N/A"}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                          {log.msg?.type_ || "N/A"}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-600 max-w-md">
                        <details className="cursor-pointer">
                          <summary className="text-blue-600 hover:text-blue-800 font-medium">
                            View JSON
                          </summary>
                          <pre className="mt-2 text-xs bg-slate-100 p-3 rounded-lg overflow-x-auto whitespace-pre-wrap">
                            {formatMsgDetails(log.msg)}
                          </pre>
                        </details>
                      </td>
                      <td className="px-6 py-4 text-sm text-slate-600">
                        <div className="whitespace-nowrap font-mono text-xs">
                          {formatFlaskTime(log.server_received_at)}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Settings Modal */}
      {showSettings && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-6xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <Settings className="w-6 h-6 text-indigo-500" />
                <h2 className="text-2xl font-bold text-slate-900">Dashboard Settings</h2>
              </div>
              <Button
                onClick={() => setShowSettings(false)}
                variant="ghost"
                size="sm"
                className="text-slate-500 hover:text-slate-700"
              >
                <X className="w-5 h-5" />
              </Button>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-6">
              <div className="space-y-6">
                {/* Auto-hide Configuration */}
                <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-lg font-semibold text-slate-900">Auto-Hide Inactive Units</h3>
                      <p className="text-sm text-slate-600 mt-1">
                        Automatically hide units that haven't reported in a specified time period
                      </p>
                    </div>
                    <div className="flex items-center">
                      <input
                        type="checkbox"
                        checked={autoHideEnabled}
                        onChange={(e) => setAutoHideEnabled(e.target.checked)}
                        className="w-4 h-4 text-indigo-600 bg-gray-100 border-gray-300 rounded focus:ring-indigo-500 focus:ring-2"
                      />
                      <label className="ml-2 text-sm font-medium text-slate-700">
                        {autoHideEnabled ? 'Enabled' : 'Disabled'}
                      </label>
                    </div>
                  </div>

                  {autoHideEnabled && (
                    <div className="mt-4 space-y-4">
                      <div>
                        <div className="flex justify-between items-center mb-2">
                          <label className="text-sm font-medium text-slate-700">
                            Hide units after: {(() => {
                              const hours = autoHideTimeout / 3600000;
                              if (hours < 24) {
                                return `${hours.toFixed(1)} hours`;
                              } else {
                                const days = hours / 24;
                                return `${days.toFixed(1)} days`;
                              }
                            })()}
                          </label>
                        </div>
                        <input
                          type="range"
                          min="3600000"
                          max="604800000"
                          step="3600000"
                          value={autoHideTimeout}
                          onChange={(e) => setAutoHideTimeout(parseInt(e.target.value))}
                          className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer"
                          style={{
                            background: `linear-gradient(to right, #ef4444 0%, #ef4444 ${((autoHideTimeout - 3600000) / (604800000 - 3600000)) * 100}%, #e2e8f0 ${((autoHideTimeout - 3600000) / (604800000 - 3600000)) * 100}%, #e2e8f0 100%)`
                          }}
                        />
                        <div className="flex justify-between text-xs text-slate-500 mt-1">
                          <span>1 hour</span>
                          <span>7 days</span>
                        </div>
                      </div>

                      {/* Quick preset buttons */}
                      <div className="flex flex-wrap gap-2">
                        <button
                          onClick={() => setAutoHideTimeout(3600000)}
                          className="px-3 py-1 text-xs bg-red-100 text-red-700 rounded hover:bg-red-200 transition-colors"
                        >
                          1 hour
                        </button>
                        <button
                          onClick={() => setAutoHideTimeout(43200000)}
                          className="px-3 py-1 text-xs bg-orange-100 text-orange-700 rounded hover:bg-orange-200 transition-colors"
                        >
                          12 hours
                        </button>
                        <button
                          onClick={() => setAutoHideTimeout(86400000)}
                          className="px-3 py-1 text-xs bg-yellow-100 text-yellow-700 rounded hover:bg-yellow-200 transition-colors"
                        >
                          1 day
                        </button>
                        <button
                          onClick={() => setAutoHideTimeout(172800000)}
                          className="px-3 py-1 text-xs bg-green-100 text-green-700 rounded hover:bg-green-200 transition-colors"
                        >
                          2 days
                        </button>
                        <button
                          onClick={() => setAutoHideTimeout(604800000)}
                          className="px-3 py-1 text-xs bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition-colors"
                        >
                          7 days
                        </button>
                      </div>

                      {/* Status display */}
                      <div className="bg-white rounded p-3 border border-slate-200">
                        <div className="text-sm text-slate-600">
                          <strong>Status:</strong> {reportedUnits.size - getVisibleUnits().length} of {reportedUnits.size} units currently hidden
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                  <div className="flex items-center mb-4">
                    <div className="w-5 h-5 bg-blue-500 rounded mr-3"></div>
                    <h3 className="text-lg font-semibold text-slate-900">Color Fade Settings</h3>
                  </div>
                  <p className="text-sm text-slate-600 mb-4">
                    Set how long units stay colorful before fading to grey
                  </p>

                  <div className="space-y-4">
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <label className="text-sm font-medium text-slate-700">
                          Fade to grey after: {(() => {
                            const minutes = colorFadeTimeout / 60000;
                            if (minutes < 60) {
                              return `${minutes} min`;
                            } else {
                              const hours = minutes / 60;
                              return `${hours.toFixed(1)} hours`;
                            }
                          })()}
                        </label>
                      </div>

                      <div className="flex items-center space-x-4">
                        {/* Time input field */}
                        <div className="flex items-center space-x-2 flex-1">
                          <input
                            type="number"
                            min="1"
                            max="1440"
                            value={Math.round(colorFadeTimeout / 60000)}
                            onChange={(e) => {
                              const minutes = parseInt(e.target.value) || 5;
                              setColorFadeTimeout(minutes * 60000);
                            }}
                            className="w-20 px-3 py-1 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                          />
                          <span className="text-sm text-slate-600">minutes</span>
                        </div>

                        {/* Quick preset buttons */}
                        <div className="flex space-x-2">
                          <button
                            onClick={() => setColorFadeTimeout(600000)} // 10 min
                            className="px-2 py-1 text-xs bg-green-100 text-green-700 rounded hover:bg-green-200 transition-colors"
                          >
                            5m
                          </button>
                          <button
                            onClick={() => setColorFadeTimeout(900000)} // 15 min
                            className="px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition-colors"
                          >
                            15m
                          </button>
                          <button
                            onClick={() => setColorFadeTimeout(1800000)} // 30 min
                            className="px-2 py-1 text-xs bg-purple-100 text-purple-700 rounded hover:bg-purple-200 transition-colors"
                          >
                            30m
                          </button>
                          <button
                            onClick={() => setColorFadeTimeout(3600000)} // 1 hour
                            className="px-2 py-1 text-xs bg-orange-100 text-orange-700 rounded hover:bg-orange-200 transition-colors"
                          >
                            1h
                          </button>
                        </div>
                      </div>

                      {/* Status display */}
                      <div className="mt-3 bg-white rounded p-3 border border-slate-200">
                        <div className="text-sm text-slate-600">
                          <strong>Current setting:</strong> Units will fade to grey after {Math.round(colorFadeTimeout / 60000)} minutes of inactivity
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Unit Detail Modal */}
      {selectedUnit && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <div className={`w-4 h-4 rounded-full ${getUnitType(selectedUnit) === 'buoy' ? 'bg-blue-500' : 'bg-purple-500'}`}></div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">
                    {getUnitType(selectedUnit) === 'buoy' ? 'Buoy' : 'Shore Station'} {selectedUnit}
                  </h2>
                  <div className="flex items-center space-x-4 text-sm text-slate-500">
                    <span>{getUnitLogs(selectedUnit).length} total messages</span>
                    <span>•</span>
                    <div className="flex items-center space-x-1">
                      <Clock className="w-4 h-4" />
                      <span className="font-medium">
                        Time since last: {formatTimeDuration(timeSinceLastMessage)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex items-center space-x-2">
                <Button
                  onClick={() => {
                    console.log("🔧 Settings button clicked, setting unitModalView to 'settings'");
                    setUnitModalView('settings');
                    console.log("🔧 unitModalView should now be: settings");
                  }}
                  variant="outline"
                  size="sm"
                  className="text-slate-600 hover:text-slate-800"
                >
                  <Settings className="w-4 h-4 mr-1" />
                  Settings
                </Button>
                <Button
                  onClick={closeUnitModal}
                  variant="ghost"
                  size="sm"
                  className="text-slate-500 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </Button>
              </div>
            </div>

            {/* Tabs */}
            <div className="border-b border-slate-200 px-6">
              <div className="flex space-x-1">
                <button
                  onClick={() => setUnitModalView('logs')}
                  className={`px-4 py-2 text-sm font-medium rounded-t-lg ${
                    unitModalView === 'logs'
                      ? 'bg-white text-indigo-600 border-b-2 border-indigo-600'
                      : 'text-slate-600 hover:text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  Logs
                </button>
                <button
                  onClick={() => {
                    console.log("����� Settings tab clicked");
                    setUnitModalView('settings');
                  }}
                  className={`px-4 py-2 text-sm font-medium rounded-t-lg ${
                    unitModalView === 'settings'
                      ? 'bg-white text-indigo-600 border-b-2 border-indigo-600'
                      : 'text-slate-600 hover:text-slate-800 hover:bg-slate-50'
                  }`}
                >
                  Settings
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-6">
              {unitModalView === 'settings' ? (
                /* Settings View */
                <div className="space-y-6">
                  <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                    <div className="flex items-center mb-4">
                      <Settings className="w-5 h-5 text-indigo-500 mr-3" />
                      <h3 className="text-lg font-semibold text-slate-900">
                        Settings for {getUnitType(selectedUnit) === 'buoy' ? 'Buoy' : 'Shore Station'} {selectedUnit}
                      </h3>
                    </div>

                    {/* Time Source Setting */}
                    <div className="mb-6">
                      <h4 className="text-sm font-medium text-slate-900 mb-3">Time Source</h4>
                      <div className="space-y-3">
                        <label className="flex items-center">
                          <input
                            type="radio"
                            name={`timeSource-${selectedUnit}`}
                            checked={!reportedUnits.get(selectedUnit)?.useServerTime}
                            onChange={() => {
                              const currentUnit = reportedUnits.get(selectedUnit);
                              if (currentUnit) {
                                setReportedUnits(prevUnits => {
                                  const updatedUnits = new Map(prevUnits);
                                  updatedUnits.set(selectedUnit, {
                                    ...currentUnit,
                                    useServerTime: false
                                  });
                                  return updatedUnits;
                                });
                                // Force immediate UI refresh when switching time sources
                                console.log(`🔄 ${selectedUnit}: Switched to device GPS time`);
                                setCurrentTime(Date.now());
                                // Force a double refresh to ensure React updates
                                setTimeout(() => {
                                  setCurrentTime(Date.now());
                                  console.log(`🔄 ${selectedUnit}: Forced UI refresh for GPS time switch`);
                                }, 10);
                              }
                            }}
                            className="w-4 h-4 text-indigo-600 border-gray-300 focus:ring-indigo-500"
                          />
                          <span className="ml-2 text-sm text-slate-700">Device GPS Time</span>
                        </label>
                        <label className="flex items-center">
                          <input
                            type="radio"
                            name={`timeSource-${selectedUnit}`}
                            checked={reportedUnits.get(selectedUnit)?.useServerTime || false}
                            onChange={() => {
                              const currentUnit = reportedUnits.get(selectedUnit);
                              if (currentUnit) {
                                setReportedUnits(prevUnits => {
                                  const updatedUnits = new Map(prevUnits);
                                  updatedUnits.set(selectedUnit, {
                                    ...currentUnit,
                                    useServerTime: true
                                  });
                                  return updatedUnits;
                                });
                                // Force immediate UI refresh when switching time sources
                                console.log(`🔄 ${selectedUnit}: Switched to Flask server time`);
                                setCurrentTime(Date.now());
                                // Force a double refresh to ensure React updates
                                setTimeout(() => {
                                  setCurrentTime(Date.now());
                                  console.log(`🔄 ${selectedUnit}: Forced UI refresh for server time switch`);
                                }, 10);
                              }
                            }}
                            className="w-4 h-4 text-indigo-600 border-gray-300 focus:ring-indigo-500"
                          />
                          <span className="ml-2 text-sm text-slate-700">Flask Server Time</span>
                        </label>
                      </div>
                      <div className="mt-3 text-xs text-slate-500 bg-slate-50 p-3 rounded border">
                        <strong>Current:</strong> {reportedUnits.get(selectedUnit)?.useServerTime ? 'Using Flask server processing time (more reliable for indoor units)' : 'Using device GPS time (may be unreliable for indoor units)'}
                      </div>
                    </div>

                    {/* Color Fade Setting for this unit */}
                    <div className="mb-6">
                      <h4 className="text-sm font-medium text-slate-900 mb-3">Color Fade Setting</h4>
                      <p className="text-xs text-slate-600 mb-3">
                        Set how long this unit stays colorful before fading to grey
                      </p>

                      <div className="flex items-center space-x-3">
                        <label className="text-sm font-medium text-slate-700">
                          Fade to grey after:
                        </label>
                        <input
                          type="number"
                          min="1"
                          max="1440"
                          value={Math.round((reportedUnits.get(selectedUnit)?.colorFadeTimeout || 600000) / 60000)}
                          onChange={(e) => {
                            const minutes = parseInt(e.target.value) || 5;
                            const currentUnit = reportedUnits.get(selectedUnit);
                            if (currentUnit) {
                              setReportedUnits(prevUnits => {
                                const updatedUnits = new Map(prevUnits);
                                updatedUnits.set(selectedUnit, {
                                  ...currentUnit,
                                  colorFadeTimeout: minutes * 60000
                                });
                                return updatedUnits;
                              });
                            }
                          }}
                          className="w-20 px-3 py-1 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                        />
                        <span className="text-sm text-slate-600">minutes</span>
                      </div>

                      <div className="mt-2 text-xs text-slate-500">
                        Current: This unit fades to grey {Math.round((reportedUnits.get(selectedUnit)?.colorFadeTimeout || 600000) / 60000)} minutes after its last message
                      </div>
                    </div>

                    {/* Unit-specific settings placeholder */}
                    <div className="text-sm text-slate-600">
                      <strong>Note:</strong> Additional unit-specific settings can be added here in the future.
                    </div>
                  </div>
                </div>
              ) : (() => {
                const unitLogs = getUnitLogs(selectedUnit);
                const groupedLogs = groupLogsByType(unitLogs);
                const messageTypes = Object.keys(groupedLogs).sort();

                if (unitLogs.length === 0) {
                  return (
                    <div className="text-center py-12">
                      <Activity className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                      <p className="text-slate-500">No messages found for this unit</p>
                    </div>
                  );
                }

                return (
                  <div className="space-y-6">
                    {/* Voltage Monitoring Chart for Buoys */}
                    {(() => {
                      const isBuoy = getUnitType(selectedUnit) === 'buoy';

                      return isBuoy && (
                        <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                          <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center">
                              <Zap className="w-5 h-5 text-yellow-500 mr-2" />
                              <h3 className="text-lg font-semibold text-slate-900">
                                Voltage Monitoring
                              </h3>
                            </div>
                            <div className="flex items-center space-x-3">
                              <div className="text-sm text-slate-600">
                                {voltageLoading ? 'Loading...' : `${voltageData.length} readings`}
                              </div>
                              <Button
                                onClick={() => selectedUnit && loadVoltageData(selectedUnit)}
                                disabled={voltageLoading}
                                variant="outline"
                                size="sm"
                                className="flex items-center space-x-1"
                              >
                                <RefreshCw className={`w-3 h-3 ${voltageLoading ? 'animate-spin' : ''}`} />
                                <span className="text-xs">Reload</span>
                              </Button>
                            </div>
                          </div>

                          {/* Date Range Controls */}
                          <div className="mb-4 p-3 bg-white rounded-lg border border-slate-200">
                            <div className="flex items-center space-x-4 flex-wrap gap-2">
                              <div className="flex items-center space-x-2">
                                <label className="text-sm font-medium text-slate-700">From:</label>
                                <input
                                  type="date"
                                  value={voltageStartDate}
                                  onChange={(e) => {
                                    setVoltageStartDate(e.target.value);
                                    // Auto-reload data when date changes
                                    if (selectedUnit && getUnitType(selectedUnit) === 'buoy') {
                                      setTimeout(() => loadVoltageData(selectedUnit), 100);
                                    }
                                  }}
                                  className="px-2 py-1 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                />
                              </div>
                              <div className="flex items-center space-x-2">
                                <label className="text-sm font-medium text-slate-700">To:</label>
                                <input
                                  type="date"
                                  value={voltageEndDate}
                                  onChange={(e) => {
                                    setVoltageEndDate(e.target.value);
                                    // Auto-reload data when date changes
                                    if (selectedUnit && getUnitType(selectedUnit) === 'buoy') {
                                      setTimeout(() => loadVoltageData(selectedUnit), 100);
                                    }
                                  }}
                                  className="px-2 py-1 text-sm border border-slate-300 rounded focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                                />
                              </div>
                              <div className="flex space-x-1">
                                <button
                                  onClick={() => {
                                    const now = new Date();
                                    setVoltageEndDate(now.toISOString().split('T')[0]);
                                    now.setDate(now.getDate() - 1);
                                    setVoltageStartDate(now.toISOString().split('T')[0]);
                                    // Reload data with new range
                                    if (selectedUnit && getUnitType(selectedUnit) === 'buoy') {
                                      setTimeout(() => loadVoltageData(selectedUnit), 100);
                                    }
                                  }}
                                  className="px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition-colors"
                                >
                                  24h
                                </button>
                                <button
                                  onClick={() => {
                                    const now = new Date();
                                    setVoltageEndDate(now.toISOString().split('T')[0]);
                                    now.setDate(now.getDate() - 7);
                                    setVoltageStartDate(now.toISOString().split('T')[0]);
                                    // Reload data with new range
                                    if (selectedUnit && getUnitType(selectedUnit) === 'buoy') {
                                      setTimeout(() => loadVoltageData(selectedUnit), 100);
                                    }
                                  }}
                                  className="px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition-colors"
                                >
                                  7d
                                </button>
                                <button
                                  onClick={() => {
                                    const now = new Date();
                                    setVoltageEndDate(now.toISOString().split('T')[0]);
                                    now.setDate(now.getDate() - 30);
                                    setVoltageStartDate(now.toISOString().split('T')[0]);
                                    // Reload data with new range
                                    if (selectedUnit && getUnitType(selectedUnit) === 'buoy') {
                                      setTimeout(() => loadVoltageData(selectedUnit), 100);
                                    }
                                  }}
                                  className="px-2 py-1 text-xs bg-blue-100 text-blue-700 rounded hover:bg-blue-200 transition-colors"
                                >
                                  30d
                                </button>
                              </div>
                            </div>
                          </div>

                          {/* Diagnostic Information */}
                          <div className="mb-4 p-3 bg-blue-50 rounded-lg border border-blue-200">
                            <div className="text-xs text-blue-800">
                              <strong>Diagnostic Info:</strong> Check the browser console for detailed voltage data analysis.
                              <div className="mt-1">
                                Selected range: {voltageStartDate} to {voltageEndDate} |
                                Status: {voltageLoading ? 'Loading...' : `${voltageData.length} voltage readings found`}
                              </div>
                              {voltageData.length === 0 && !voltageLoading && (
                                <div className="mt-2 text-blue-700">
                                  <strong>Troubleshooting:</strong>
                                  <ul className="list-disc list-inside mt-1 space-y-1">
                                    <li>Try extending the date range (use 30d button)</li>
                                    <li>Check if this buoy sends VoltageMessage types</li>
                                    <li>Look at browser console for detailed message type analysis</li>
                                  </ul>
                                  <div className="mt-2">
                                    <button
                                      onClick={() => {
                                        // Try a much wider date range - last 90 days
                                        const now = new Date();
                                        setVoltageEndDate(now.toISOString().split('T')[0]);
                                        now.setDate(now.getDate() - 90);
                                        setVoltageStartDate(now.toISOString().split('T')[0]);
                                        if (selectedUnit && getUnitType(selectedUnit) === 'buoy') {
                                          setTimeout(() => loadVoltageData(selectedUnit), 100);
                                        }
                                      }}
                                      className="px-3 py-1 text-xs bg-yellow-100 text-yellow-800 rounded hover:bg-yellow-200 transition-colors"
                                    >
                                      🔍 Try Last 90 Days
                                    </button>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="h-64 mb-4">
                            {voltageData.length > 0 ? (
                              <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={voltageData}>
                                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                                  <XAxis
                                    dataKey="time"
                                    stroke="#64748b"
                                    fontSize={10}
                                    tick={{ fill: '#64748b' }}
                                  />
                                  <YAxis
                                    stroke="#64748b"
                                    fontSize={10}
                                    tick={{ fill: '#64748b' }}
                                    domain={[9, 15]}
                                    label={{ value: 'Voltage (V)', angle: -90, position: 'insideLeft' }}
                                  />
                                  <Tooltip
                                    contentStyle={{
                                      backgroundColor: '#ffffff',
                                      border: '1px solid #e2e8f0',
                                      borderRadius: '8px',
                                      boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                                    }}
                                    formatter={(value: any, name: string) => [
                                      `${Number(value).toFixed(3)}V`,
                                      name.charAt(0).toUpperCase() + name.slice(1)
                                    ]}
                                    labelFormatter={(label, payload) => {
                                      const dataPoint = payload?.[0]?.payload;
                                      return dataPoint?.fullTime ? `Time: ${dataPoint.fullTime}` : `Time: ${label}`;
                                    }}
                                  />
                                  <Legend />
                                  <Line
                                    type="monotone"
                                    dataKey="battery"
                                    stroke="#ef4444"
                                    strokeWidth={2}
                                    dot={{ fill: '#ef4444', strokeWidth: 1, r: 2 }}
                                    name="Battery"
                                  />
                                  <Line
                                    type="monotone"
                                    dataKey="solar"
                                    stroke="#f59e0b"
                                    strokeWidth={2}
                                    dot={{ fill: '#f59e0b', strokeWidth: 1, r: 2 }}
                                    name="Solar"
                                  />
                                  <Line
                                    type="monotone"
                                    dataKey="system"
                                    stroke="#10b981"
                                    strokeWidth={2}
                                    dot={{ fill: '#10b981', strokeWidth: 1, r: 2 }}
                                    name="System"
                                  />
                                </LineChart>
                              </ResponsiveContainer>
                            ) : (
                              <div className="flex items-center justify-center h-full bg-slate-100 rounded-lg border-2 border-dashed border-slate-300">
                                <div className="text-center text-slate-500">
                                  <Zap className="w-12 h-12 mx-auto mb-2 text-slate-400" />
                                  <p className="text-sm font-medium">No voltage data found</p>
                                  <p className="text-xs mt-1">for the selected date range</p>
                                  <p className="text-xs mt-1 text-slate-400">
                                    {voltageStartDate} to {voltageEndDate}
                                  </p>
                                </div>
                              </div>
                            )}
                          </div>

                          {/* Latest Voltage Readings */}
                          {(() => {
                            const latest = voltageData[voltageData.length - 1];
                            return latest && (
                              <div className="grid grid-cols-3 gap-3">
                                <div className="bg-red-50 border border-red-200 rounded p-3 text-center">
                                  <div className="text-xs text-red-600 font-medium">BATTERY</div>
                                  <div className="text-lg font-bold text-red-800">
                                    {latest.battery.toFixed(2)}V
                                  </div>
                                </div>
                                <div className="bg-amber-50 border border-amber-200 rounded p-3 text-center">
                                  <div className="text-xs text-amber-600 font-medium">SOLAR</div>
                                  <div className="text-lg font-bold text-amber-800">
                                    {latest.solar.toFixed(2)}V
                                  </div>
                                </div>
                                <div className="bg-emerald-50 border border-emerald-200 rounded p-3 text-center">
                                  <div className="text-xs text-emerald-600 font-medium">SYSTEM</div>
                                  <div className="text-lg font-bold text-emerald-800">
                                    {latest.system.toFixed(2)}V
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })()}

                    {/* GPS Position Map */}
                    {(() => {
                      const gpsData = getUnitGpsData(selectedUnit);

                      return gpsData.length > 0 && (
                        <div className="bg-slate-50 rounded-lg p-4 border border-slate-200">
                          <div className="flex items-center mb-4">
                            <MapPin className="w-5 h-5 text-green-500 mr-2" />
                            <h3 className="text-lg font-semibold text-slate-900">
                              GPS Position Tracking
                            </h3>
                          </div>

                          <div className="h-48 rounded-lg overflow-hidden border border-slate-300">
                            {(() => {
                              try {
                                const center = gpsData.length > 0
                                  ? [gpsData[gpsData.length - 1].latitude, gpsData[gpsData.length - 1].longitude] as [number, number]
                                  : [32.7767, -79.9311] as [number, number]; // Charleston, SC default

                                // Function to interpolate color based on time
                                const getColorForTime = (timestamp: number, oldest: number, newest: number) => {
                                  if (oldest === newest) return '#ef4444'; // Red for single point
                                  const ratio = (timestamp - oldest) / (newest - oldest);
                                  // Color gradient from blue (old) to red (new)
                                  const red = Math.floor(239 * ratio + 59 * (1 - ratio));
                                  const green = Math.floor(68 * ratio + 130 * (1 - ratio));
                                  const blue = Math.floor(68 * ratio + 246 * (1 - ratio));
                                  return `rgb(${red}, ${green}, ${blue})`;
                                };

                                const oldestTime = gpsData.length > 0 ? gpsData[0].timestamp : 0;
                                const newestTime = gpsData.length > 0 ? gpsData[gpsData.length - 1].timestamp : 0;

                                return (
                                  <MapContainer
                                    center={center}
                                    zoom={16}
                                    style={{ height: '100%', width: '100%' }}
                                    key={`map-${selectedUnit}-${gpsData.length}`}
                                  >
                                    <TileLayer
                                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                                      url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                                      className="grayscale-[50%] brightness-110"
                                    />

                                    {/* Track line showing movement */}
                                    {gpsData.length > 1 && (
                                      <Polyline
                                        positions={gpsData.map(point => [point.latitude, point.longitude] as [number, number])}
                                        color={getUnitType(selectedUnit) === 'buoy' ? '#64748b' : '#64748b'}
                                        weight={2}
                                        opacity={0.5}
                                      />
                                    )}

                                    {/* All GPS points with time-based color gradient */}
                                    {gpsData.map((point, index) => {
                                      const color = getColorForTime(point.timestamp, oldestTime, newestTime);
                                      const isNewest = index === gpsData.length - 1;
                                      const isOldest = index === 0;

                                      // Create custom icon for each point
                                      const customIcon = L.divIcon({
                                        className: 'custom-marker',
                                        html: `<div style="
                                          width: ${isNewest ? '12px' : '8px'};
                                          height: ${isNewest ? '12px' : '8px'};
                                          background-color: ${color};
                                          border: 2px solid white;
                                          border-radius: 50%;
                                          box-shadow: 0 2px 4px rgba(0,0,0,0.3);
                                          ${isNewest ? 'animation: pulse 2s infinite;' : ''}
                                        "></div>`,
                                        iconSize: [isNewest ? 16 : 12, isNewest ? 16 : 12],
                                        iconAnchor: [isNewest ? 8 : 6, isNewest ? 8 : 6]
                                      });

                                      return (
                                        <Marker
                                          key={`point-${index}`}
                                          position={[point.latitude, point.longitude] as [number, number]}
                                          icon={customIcon}
                                        >
                                          <Popup>
                                            <div className="text-xs">
                                              <strong>{isNewest ? 'Latest' : isOldest ? 'Oldest' : 'Position'}</strong><br/>
                                              {selectedUnit}<br/>
                                              Time: {point.time}<br/>
                                              Lat: {point.latitude.toFixed(6)}<br/>
                                              Lng: {point.longitude.toFixed(6)}<br/>
                                              Alt: {point.altitude}m<br/>
                                              Satellites: {point.satellites}<br/>
                                              Accuracy: {point.accuracy}m
                                            </div>
                                          </Popup>
                                        </Marker>
                                      );
                                    })}
                                  </MapContainer>
                                );
                              } catch (error) {
                                console.error('Map rendering error:', error);
                                return (
                                  <div className="flex items-center justify-center h-full bg-slate-100">
                                    <div className="text-center text-slate-600">
                                      <MapPin className="w-8 h-8 mx-auto mb-2 text-slate-400" />
                                      <p className="text-sm">Map temporarily unavailable</p>
                                      <p className="text-xs">GPS data: {gpsData.length} points</p>
                                    </div>
                                  </div>
                                );
                              }
                            })()}
                          </div>

                          {/* Color Gradient Legend */}
                          {gpsData.length > 1 && (
                            <div className="mt-3 p-2 bg-white rounded border border-slate-200">
                              <div className="flex items-center justify-between text-xs text-slate-600">
                                <div className="flex items-center space-x-2">
                                  <div className="w-3 h-3 rounded-full bg-blue-500"></div>
                                  <span>Oldest</span>
                                </div>
                                <div className="flex-1 mx-3 h-1 bg-gradient-to-r from-blue-500 to-red-500 rounded"></div>
                                <div className="flex items-center space-x-2">
                                  <div className="w-3 h-3 rounded-full bg-red-500 animate-pulse"></div>
                                  <span>Latest</span>
                                </div>
                              </div>
                              <div className="text-center text-xs text-slate-500 mt-1">
                                {gpsData.length} GPS points • Time-based color gradient
                              </div>
                            </div>
                          )}

                          {/* GPS Statistics */}
                          {(() => {
                            const latest = gpsData[gpsData.length - 1];
                            const first = gpsData[0];

                            // Calculate drift distance if we have multiple positions
                            const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
                              const R = 6371e3; // Earth's radius in meters
                              const phi1 = lat1 * Math.PI/180;
                              const phi2 = lat2 * Math.PI/180;
                              const deltaPhi = (lat2-lat1) * Math.PI/180;
                              const deltaLambda = (lon2-lon1) * Math.PI/180;

                              const a = Math.sin(deltaPhi/2) * Math.sin(deltaPhi/2) +
                                      Math.cos(phi1) * Math.cos(phi2) *
                                      Math.sin(deltaLambda/2) * Math.sin(deltaLambda/2);
                              const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

                              return R * c;
                            };

                            const driftDistance = gpsData.length > 1 ?
                              calculateDistance(first.latitude, first.longitude, latest.latitude, latest.longitude) : 0;

                            return latest && (
                              <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3">
                                <div className="bg-green-50 border border-green-200 rounded p-3 text-center">
                                  <div className="text-xs text-green-600 font-medium">POSITION</div>
                                  <div className="text-sm font-bold text-green-800">
                                    {latest.latitude.toFixed(6)}<br/>
                                    {latest.longitude.toFixed(6)}
                                  </div>
                                </div>
                                <div className="bg-blue-50 border border-blue-200 rounded p-3 text-center">
                                  <div className="text-xs text-blue-600 font-medium">ALTITUDE</div>
                                  <div className="text-lg font-bold text-blue-800">
                                    {latest.altitude.toFixed(1)}m
                                  </div>
                                </div>
                                <div className="bg-purple-50 border border-purple-200 rounded p-3 text-center">
                                  <div className="text-xs text-purple-600 font-medium">SATELLITES</div>
                                  <div className="text-lg font-bold text-purple-800">
                                    {latest.satellites}
                                  </div>
                                </div>
                                <div className="bg-orange-50 border border-orange-200 rounded p-3 text-center">
                                  <div className="text-xs text-orange-600 font-medium">DRIFT</div>
                                  <div className="text-lg font-bold text-orange-800">
                                    {driftDistance.toFixed(1)}m
                                  </div>
                                </div>
                              </div>
                            );
                          })()}
                        </div>
                      );
                    })()}

                    {messageTypes.map(messageType => {
                      const typeLogs = groupedLogs[messageType];
                      const typeColor = messageType === 'GpsMessage' ? 'green' :
                                       messageType === 'VoltageMessage' ? 'blue' :
                                       messageType === 'rx-live' ? 'purple' : 'gray';

                      return (
                        <div key={messageType} className="bg-slate-50 rounded-lg p-4">
                          <div className="flex items-center justify-between mb-3">
                            <h3 className={`text-lg font-semibold text-${typeColor}-700 flex items-center`}>
                              <div className={`w-3 h-3 rounded-full bg-${typeColor}-500 mr-2`}></div>
                              {messageType}
                            </h3>
                            <span className={`text-sm text-${typeColor}-600 bg-${typeColor}-100 px-2 py-1 rounded`}>
                              {typeLogs.length} messages
                            </span>
                          </div>

                          <div className="space-y-2 max-h-64 overflow-y-auto">
                            {typeLogs
                              .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime())
                              .slice(0, 10) // Show last 10 messages of this type
                              .map((log, index) => (
                                <div key={index} className="bg-white p-3 rounded border border-slate-200">
                                  <div className="flex items-center justify-between mb-2">
                                    <div className="text-xs text-slate-500 flex items-start">
                                      <Clock className="w-3 h-3 mr-1 mt-0.5 flex-shrink-0" />
                                      <span className="whitespace-pre-line font-mono leading-tight">
                                        {formatTime(log.time)}
                                      </span>
                                    </div>
                                  </div>
                                  <details className="cursor-pointer">
                                    <summary className={`text-${typeColor}-600 hover:text-${typeColor}-800 font-medium text-sm`}>
                                      View Message Data
                                    </summary>
                                    <pre className="mt-2 text-xs bg-slate-100 p-2 rounded overflow-x-auto whitespace-pre-wrap">
                                      {formatMsgDetails(log.msg)}
                                    </pre>
                                  </details>
                                </div>
                              ))
                            }
                            {typeLogs.length > 10 && (
                              <div className="text-center text-sm text-slate-500 py-2">
                                ... and {typeLogs.length - 10} more messages
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>

            {/* Timeout Configuration at Bottom */}
            <div className="border-t border-slate-200 p-4 bg-slate-50">
              {(() => {
                const unit = reportedUnits.get(selectedUnit);
                const { recentTimeout, activeTimeout } = getUnitTimeouts(unit);

                return null; // Color fade settings removed from sticky bar
              })()}

            </div>
          </div>
        </div>
      )}
    </div>
  );
}
