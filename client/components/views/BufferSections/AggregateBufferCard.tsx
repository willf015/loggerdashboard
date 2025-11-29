import { AggregateBuffer, AggregateBufferDetail } from '@/system-view/types';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChevronDown, ChevronUp, RefreshCw, AlertCircle, CheckCircle } from 'lucide-react';

interface AggregateBufferCardProps {
  buffer: AggregateBuffer;
  isExpanded: boolean;
  detail?: AggregateBufferDetail;
  isLoading?: boolean;
  onToggleExpand: () => void;
}

function formatTimeUntilTransmission(seconds: number): { text: string; color: string } {
  if (seconds < 10) {
    return { text: `${seconds.toFixed(1)}s`, color: 'text-green-600 dark:text-green-400' };
  } else if (seconds < 30) {
    return { text: `${seconds.toFixed(1)}s`, color: 'text-yellow-600 dark:text-yellow-400' };
  } else {
    return { text: `${Math.round(seconds)}s`, color: 'text-slate-600 dark:text-slate-400' };
  }
}

function formatDateTime(isoString: string | null | undefined): string {
  if (!isoString) return 'Never';
  try {
    const date = new Date(isoString);
    return date.toLocaleString();
  } catch {
    return isoString;
  }
}

function getReadyStatus(bufferedChannels: number, requiredChannels: number): {
  text: string;
  color: string;
  isReady: boolean;
} {
  const isReady = bufferedChannels >= requiredChannels;
  return {
    text: `${bufferedChannels}/${requiredChannels} ready`,
    color: isReady
      ? 'text-green-600 dark:text-green-400'
      : 'text-amber-600 dark:text-amber-400',
    isReady,
  };
}

export function AggregateBufferCard({
  buffer,
  isExpanded,
  detail,
  isLoading = false,
  onToggleExpand,
}: AggregateBufferCardProps) {
  const { text: countdownText, color: countdownColor } = formatTimeUntilTransmission(
    buffer.time_until_transmission_seconds
  );

  const readyStatus = detail ? getReadyStatus(
    detail.buffer_state.buffered_channels,
    detail.buffer_state.required_channels
  ) : null;

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-0">
        {/* Collapsed View */}
        <div
          className={`p-4 border-b border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors bg-indigo-50 dark:bg-indigo-950`}
          onClick={onToggleExpand}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {buffer.rule_name}
                </h4>
                <span className="text-xs px-2 py-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded">
                  Aggregate
                </span>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 mb-3">
                Combining {buffer.source_channels.length} channels
              </p>

              <div className="flex items-center gap-4 mb-2">
                <div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">Channels</p>
                  <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {buffer.buffered_channels}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">Sends in</p>
                  <p className={`text-lg font-semibold ${countdownColor}`}>{countdownText}</p>
                </div>
                <div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">Target</p>
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {buffer.target_comm}
                  </p>
                </div>
              </div>

              {/* Source channels as chips */}
              <div className="flex flex-wrap gap-1 mt-2">
                {buffer.source_channels.map(channel => (
                  <span
                    key={channel}
                    className="text-xs px-2 py-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded"
                  >
                    {channel}
                  </span>
                ))}
              </div>
            </div>

            <Button
              onClick={e => {
                e.stopPropagation();
                onToggleExpand();
              }}
              variant="ghost"
              size="sm"
              className="flex-shrink-0"
            >
              {isExpanded ? (
                <ChevronUp className="w-5 h-5" />
              ) : (
                <ChevronDown className="w-5 h-5" />
              )}
            </Button>
          </div>
        </div>

        {/* Expanded View */}
        {isExpanded && (
          <div className="p-4 bg-slate-50 dark:bg-slate-800 space-y-4">
            {isLoading ? (
              <div className="flex items-center justify-center space-x-2 py-4">
                <RefreshCw className="w-4 h-4 animate-spin text-slate-500" />
                <p className="text-sm text-slate-500">Loading details...</p>
              </div>
            ) : detail ? (
              <>
                {/* Buffer State Summary */}
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                    Buffer State
                  </p>
                  <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-slate-600 dark:text-slate-400">Channels Ready:</span>
                      <div className="flex items-center gap-1">
                        {readyStatus.isReady ? (
                          <CheckCircle className="w-4 h-4 text-green-600 dark:text-green-400" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                        )}
                        <span className={`font-semibold ${readyStatus.color}`}>
                          {readyStatus.text}
                        </span>
                      </div>
                    </div>

                    <div>
                      <span className="text-slate-600 dark:text-slate-400">Require All:</span>
                      <span className="ml-2 font-medium text-slate-900 dark:text-slate-100">
                        {detail.buffer_state.require_all ? 'Yes' : 'No'}
                      </span>
                    </div>

                    {detail.buffer_state.min_interval_seconds && (
                      <div>
                        <span className="text-slate-600 dark:text-slate-400">Min Interval:</span>
                        <span className="ml-2 font-medium text-slate-900 dark:text-slate-100">
                          {detail.buffer_state.min_interval_seconds}s
                        </span>
                      </div>
                    )}

                    {detail.buffer_state.last_send && (
                      <div>
                        <span className="text-slate-600 dark:text-slate-400">Last Send:</span>
                        <p className="text-slate-900 dark:text-slate-100">
                          {formatDateTime(detail.buffer_state.last_send)}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Per-Channel Data */}
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                    Channel Data
                  </p>
                  <div className="space-y-2">
                    {Object.entries(detail.channel_data).map(([channel, data]) => (
                      <div
                        key={channel}
                        className="p-2 bg-white dark:bg-slate-700 rounded border border-slate-200 dark:border-slate-600"
                      >
                        <div className="flex items-center gap-2 mb-1">
                          {data.has_data ? (
                            <CheckCircle className="w-4 h-4 text-green-600 dark:text-green-400 flex-shrink-0" />
                          ) : (
                            <AlertCircle className="w-4 h-4 text-slate-400 dark:text-slate-600 flex-shrink-0" />
                          )}
                          <p className="text-xs font-medium text-slate-900 dark:text-slate-100">
                            {channel}
                          </p>
                        </div>
                        {data.last_message_time && (
                          <p className="text-xs text-slate-600 dark:text-slate-400 ml-6">
                            Last message: {formatDateTime(data.last_message_time)}
                          </p>
                        )}
                        {!data.has_data && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 ml-6 italic">
                            No data yet
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex items-center space-x-2 text-sm text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950 p-2 rounded">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <p>Failed to load buffer details</p>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
