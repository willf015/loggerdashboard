import { useMemo, useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Clock, TrendingUp, AlertCircle } from 'lucide-react';

interface Message {
  time?: string;
  server_received_at?: string;
  timestamp?: number;
  msg?: {
    type_?: string;
  };
  type_?: string;
  type?: string;
  buoy_id?: string;
}

interface TimelineMessage {
  timestamp: number;
  timeString: string;
  type?: string;
}

interface FrequencyStats {
  averageIntervalMs: number;
  averageIntervalStr: string;
  nextExpectedTime: number;
  nextExpectedTimeStr: string;
  messageCount: number;
  messageRate: string;
  isRegular: boolean;
  predictedDelay: number;
}

interface MessageTimelineProps {
  messages?: Message[];
  unitId?: string;
}

// Convert UTC timestamp to EST
function formatTimeInEST(timestamp: number | string | null | undefined): string {
  try {
    if (!timestamp) {
      return '--:--:-- --';
    }

    let utcDate: Date | null = null;

    // If it's a number, treat it as milliseconds
    if (typeof timestamp === 'number') {
      utcDate = new Date(timestamp);
    } else {
      // Parse string timestamps
      let dateStr = String(timestamp).trim();

      // Handle empty string
      if (!dateStr) {
        return '--:--:-- --';
      }

      // Truncate nanoseconds if present: "2025-11-17T20:37:39.118629888" -> "2025-11-17T20:37:39"
      if (dateStr.includes('T') && dateStr.includes('.')) {
        const parts = dateStr.split('.');
        dateStr = parts[0];
      }

      // Ensure it's treated as UTC by adding 'Z' if not present
      if (dateStr.includes('T') && !dateStr.includes('Z')) {
        dateStr = dateStr + 'Z';
      }

      utcDate = new Date(dateStr);
    }

    // Check if parsing was successful
    if (!utcDate || isNaN(utcDate.getTime())) {
      return '--:--:-- --';
    }

    // Manually convert UTC to EST (UTC-5)
    const estDate = new Date(utcDate.getTime() - (5 * 60 * 60 * 1000));

    let hours = estDate.getUTCHours();
    const minutes = String(estDate.getUTCMinutes()).padStart(2, '0');
    const seconds = String(estDate.getUTCSeconds()).padStart(2, '0');

    const isPM = hours >= 12;
    const hours12 = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
    const hoursStr = String(hours12).padStart(2, '0');
    const ampm = isPM ? 'PM' : 'AM';

    return `${hoursStr}:${minutes}:${seconds} ${ampm}`;
  } catch {
    return '--:--:-- --';
  }
}

type TimeRange = '1h' | '2h' | '4h' | '6h' | '12h' | '24h';

const timeRangeOptions: { label: string; value: TimeRange; hours: number }[] = [
  { label: 'Last 1 hour', value: '1h', hours: 1 },
  { label: 'Last 2 hours', value: '2h', hours: 2 },
  { label: 'Last 4 hours', value: '4h', hours: 4 },
  { label: 'Last 6 hours', value: '6h', hours: 6 },
  { label: 'Last 12 hours', value: '12h', hours: 12 },
  { label: 'Last 24 hours', value: '24h', hours: 24 },
];

export function MessageTimeline({ messages = [], unitId = '' }: MessageTimelineProps) {
  const [now, setNow] = useState(new Date().getTime());
  const [timeRange, setTimeRange] = useState<TimeRange>('1h');

  // Get hours for current time range
  const timeRangeHours = timeRangeOptions.find(t => t.value === timeRange)?.hours || 1;

  // Update current time every second for real-time updates
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date().getTime());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const { timelineMessages, stats } = useMemo(() => {
    const timeRangeMs = timeRangeHours * 60 * 60 * 1000;
    const rangeStart = now - timeRangeMs;

    // Parse and filter messages from the past hour
    const parsedMessages: TimelineMessage[] = messages
      .map(msg => {
        const timeValue = msg.timestamp || msg.server_received_at || msg.time;
        let timestamp = 0;

        // Parse timestamp - handle both ISO strings and numbers
        if (typeof timeValue === 'string') {
          let dateStr = timeValue.trim();
          // Truncate nanoseconds if present
          if (dateStr.includes('T') && dateStr.includes('.')) {
            dateStr = dateStr.split('.')[0];
          }
          // Ensure it's treated as UTC
          if (dateStr.includes('T') && !dateStr.includes('Z')) {
            dateStr = dateStr + 'Z';
          }
          const parsed = new Date(dateStr).getTime();
          timestamp = isNaN(parsed) ? 0 : parsed;
        } else if (typeof timeValue === 'number') {
          timestamp = isNaN(timeValue) ? 0 : timeValue;
        }

        // Handle both message formats: nested msg object or direct type_ field
        const messageType = msg.msg?.type_ || msg.type_ || msg.type || 'Unknown';
        return {
          timestamp,
          timeString: timestamp > 0 ? formatTimeInEST(timestamp) : '--:--:-- --',
          type: messageType
        };
      })
      .filter(msg => msg.timestamp > 0 && msg.timestamp >= rangeStart && msg.timestamp <= now)
      .sort((a, b) => a.timestamp - b.timestamp);

    // Calculate frequency statistics
    let stats: FrequencyStats = {
      averageIntervalMs: 0,
      averageIntervalStr: 'N/A',
      nextExpectedTime: now,
      nextExpectedTimeStr: 'N/A',
      messageCount: parsedMessages.length,
      messageRate: 'N/A',
      isRegular: false,
      predictedDelay: 0
    };

    if (parsedMessages.length > 1) {
      // Calculate intervals between consecutive messages
      const intervals: number[] = [];
      for (let i = 1; i < parsedMessages.length; i++) {
        intervals.push(parsedMessages[i].timestamp - parsedMessages[i - 1].timestamp);
      }

      // Calculate average interval
      const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length;

      // Calculate standard deviation to determine regularity
      const variance = intervals.reduce((sum, interval) => {
        return sum + Math.pow(interval - avgInterval, 2);
      }, 0) / intervals.length;
      const stdDev = Math.sqrt(variance);
      const coefficientOfVariation = stdDev / avgInterval;

      // Messages are "regular" if coefficient of variation < 0.3 (30%)
      const isRegular = coefficientOfVariation < 0.3;

      // Calculate next expected message time
      const nextExpected = parsedMessages[parsedMessages.length - 1].timestamp + avgInterval;
      const predictedDelay = Math.max(0, now - nextExpected);

      // Format average interval
      const avgIntervalSec = avgInterval / 1000;
      let avgIntervalStr: string;
      if (avgIntervalSec < 60) {
        avgIntervalStr = `${Math.round(avgIntervalSec)}s`;
      } else {
        avgIntervalStr = `${(avgIntervalSec / 60).toFixed(1)}m`;
      }

      // Calculate message rate (messages per hour)
      const messageRate = (parsedMessages.length / (timeRangeMs / 3600000)).toFixed(1);

      // Format next expected time in EST
      const nextExpectedTimeStr = formatTimeInEST(nextExpected);

      stats = {
        averageIntervalMs: avgInterval,
        averageIntervalStr: avgIntervalStr,
        nextExpectedTime: nextExpected,
        nextExpectedTimeStr: nextExpectedTimeStr,
        messageCount: parsedMessages.length,
        messageRate: `${messageRate} msg/hr`,
        isRegular: isRegular,
        predictedDelay: predictedDelay
      };
    } else if (parsedMessages.length === 1) {
      stats.messageCount = 1;
      stats.messageRate = 'Insufficient data';
      const timeSinceLastMsg = now - parsedMessages[0].timestamp;
      const nextExpected = parsedMessages[0].timestamp + (60 * 1000); // Assume 60s for single message
      stats.nextExpectedTime = nextExpected;
      stats.nextExpectedTimeStr = formatTimeInEST(nextExpected);
    }

    return { timelineMessages: parsedMessages, stats };
  }, [messages, now, timeRangeHours]);

  // Create visual timeline points
  const timelinePoints = useMemo(() => {
    const timeRangeMs = timeRangeHours * 60 * 60 * 1000;
    const rangeStart = now - timeRangeMs;

    return timelineMessages.map(msg => ({
      ...msg,
      position: ((msg.timestamp - rangeStart) / timeRangeMs) * 100
    }));
  }, [timelineMessages, now, timeRangeHours]);

  const getMessageTypeColor = (type?: string): string => {
    switch (type) {
      case 'GpsMessage':
        return '#3b82f6'; // blue
      case 'VoltageMessage':
        return '#10b981'; // green
      case 'RxLiveStatusMessage':
        return '#a855f7'; // purple
      case 'MaximetMessage':
        return '#f59e0b'; // amber
      case 'SystemMessage':
        return '#6366f1'; // indigo
      case 'AlertMessage':
        return '#ef4444'; // red
      default:
        return '#64748b'; // slate
    }
  };

  const getStatusIcon = () => {
    if (stats.messageCount === 0) {
      return <AlertCircle className="w-5 h-5 text-yellow-600 dark:text-yellow-400" />;
    }
    if (stats.isRegular) {
      return <TrendingUp className="w-5 h-5 text-green-600 dark:text-green-400" />;
    }
    return <Clock className="w-5 h-5 text-blue-600 dark:text-blue-400" />;
  };

  const getStatusText = () => {
    if (stats.messageCount === 0) {
      const timeLabel = timeRangeOptions.find(t => t.value === timeRange)?.label.toLowerCase() || 'the past hour';
      return `No messages in ${timeLabel}`;
    }
    if (stats.isRegular) {
      return `Regular pattern detected (±${(stats.averageIntervalMs * 0.3 / 1000).toFixed(0)}s)`;
    }
    return 'Irregular message pattern';
  };

  const isMessageOverdue = stats.messageCount > 0 && stats.predictedDelay > stats.averageIntervalMs * 0.5;

  return (
    <Card>
      <CardHeader className="space-y-3">
        <div className="flex items-center justify-between">
          <CardTitle className="flex items-center space-x-2">
            <Clock className="w-5 h-5" />
            <span>Message Timeline</span>
          </CardTitle>
          <select
            value={timeRange}
            onChange={(e) => setTimeRange(e.target.value as TimeRange)}
            className="px-3 py-1 text-sm border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100"
          >
            {timeRangeOptions.map(option => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center space-x-2">
          {getStatusIcon()}
          <span className="text-sm text-muted-foreground">{getStatusText()}</span>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Stats Cards */}
        {stats.messageCount > 0 && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
              <div className="text-xs text-slate-600 dark:text-slate-400 mb-1">Total Messages</div>
              <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                {stats.messageCount}
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
              <div className="text-xs text-slate-600 dark:text-slate-400 mb-1">Message Rate</div>
              <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {stats.messageRate}
              </div>
            </div>

            <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
              <div className="text-xs text-slate-600 dark:text-slate-400 mb-1">Avg. Interval</div>
              <div className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {stats.averageIntervalStr}
              </div>
            </div>

            <div className={`rounded-lg p-3 border ${isMessageOverdue
              ? 'bg-yellow-50 dark:bg-yellow-950 border-yellow-200 dark:border-yellow-800'
              : 'bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800'
              }`}>
              <div className={`text-xs mb-1 ${isMessageOverdue
                ? 'text-yellow-600 dark:text-yellow-400'
                : 'text-green-600 dark:text-green-400'
                }`}>
                Next Expected
              </div>
              <div className={`text-lg font-bold ${isMessageOverdue
                ? 'text-yellow-900 dark:text-yellow-100'
                : 'text-green-900 dark:text-green-100'
                }`}>
                {stats.nextExpectedTimeStr}
              </div>
            </div>
          </div>
        )}

        {/* Timeline Visualization */}
        {stats.messageCount > 0 ? (
          <div className="space-y-4">
            <div className="relative h-24 bg-gradient-to-r from-slate-50 to-slate-100 dark:from-slate-800 dark:to-slate-700 rounded-lg border border-slate-200 dark:border-slate-600 overflow-hidden">
              {/* Hour markers */}
              <div className="absolute inset-0 flex">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={`marker-${i}`}
                    className="flex-1 border-r border-slate-300 dark:border-slate-500 opacity-50 last:border-r-0"
                  />
                ))}
              </div>

              {/* Time labels */}
              <div className="absolute inset-x-0 top-1 text-xs text-slate-600 dark:text-slate-400 flex justify-between px-2">
                {[0, 1, 2, 3].map((i) => {
                  const markerInterval = (timeRangeHours * 60 * 60 * 1000) / 4;
                  const timestamp = now - (3 - i) * markerInterval;
                  return (
                    <span key={`time-${i}`}>
                      {formatTimeInEST(timestamp)}
                    </span>
                  );
                })}
                <span className="absolute right-2 top-1 text-xs text-slate-500 dark:text-slate-500">EST</span>
              </div>

              {/* Message dots */}
              <div className="absolute inset-0 flex items-center">
                {timelinePoints.map((point, index) => (
                  <div
                    key={`msg-${index}`}
                    className="absolute transform -translate-x-1/2"
                    style={{
                      left: `${point.position}%`,
                      top: '50%'
                    }}
                    title={`${point.type} at ${point.timeString}`}
                  >
                    <div className="relative flex flex-col items-center">
                      {/* Main dot */}
                      <div
                        className="w-3 h-3 rounded-full border-2 border-white dark:border-slate-800 shadow-md hover:w-4 hover:h-4 transition-all cursor-pointer"
                        style={{
                          backgroundColor: getMessageTypeColor(point.type),
                          top: '-6px'
                        }}
                      />
                      {/* Hover tooltip */}
                      <div className="opacity-0 hover:opacity-100 absolute top-6 left-1/2 transform -translate-x-1/2 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs rounded px-2 py-1 whitespace-nowrap pointer-events-none transition-opacity z-10">
                        {point.timeString}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Current time indicator */}
              <div
                className="absolute top-0 bottom-0 w-0.5 bg-red-500 opacity-70"
                style={{
                  left: '100%',
                  transform: 'translateX(-2px)'
                }}
                title="Current time"
              />
            </div>

            {/* Legend */}
            <div className="flex flex-wrap gap-3 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center space-x-2">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: getMessageTypeColor('GpsMessage') }} />
                <span>GPS</span>
              </div>
              <div className="flex items-center space-x-2">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: getMessageTypeColor('VoltageMessage') }} />
                <span>Voltage</span>
              </div>
              <div className="flex items-center space-x-2">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: getMessageTypeColor('RxLiveStatusMessage') }} />
                <span>Sensors</span>
              </div>
              <div className="flex items-center space-x-2">
                <div className="w-2 h-2 rounded-full" style={{ backgroundColor: getMessageTypeColor('MaximetMessage') }} />
                <span>Weather</span>
              </div>
              <div className="flex items-center space-x-2">
                <div className="w-0.5 h-3 bg-red-500" />
                <span>Now</span>
              </div>
            </div>

            {/* Message list */}
            <div className="space-y-2">
              <div className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Messages (newest first)
              </div>
              <div className="max-h-40 overflow-y-auto space-y-1">
                {[...timelinePoints].reverse().map((point, index) => (
                  <div
                    key={`list-${index}`}
                    className="flex items-center space-x-2 px-3 py-2 bg-slate-50 dark:bg-slate-800 rounded text-xs"
                  >
                    <div
                      className="w-2 h-2 rounded-full flex-shrink-0"
                      style={{ backgroundColor: getMessageTypeColor(point.type) }}
                    />
                    <div className="font-mono text-slate-600 dark:text-slate-300 min-w-max">
                      {point.timeString}
                    </div>
                    <div className="text-slate-500 dark:text-slate-400">—</div>
                    <div className="text-slate-600 dark:text-slate-300 font-medium">
                      {point.type}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center justify-center py-12 text-slate-600 dark:text-slate-400">
            <AlertCircle className="w-12 h-12 mb-3 opacity-50" />
            <p className="text-sm">{`No messages received in the ${timeRangeOptions.find(t => t.value === timeRange)?.label.toLowerCase() || 'past hour'}`}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
