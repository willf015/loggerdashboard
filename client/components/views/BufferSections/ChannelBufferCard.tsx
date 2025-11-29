import { ChannelBuffer, BufferDetail } from '@/system-view/types';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChevronDown, ChevronUp, Clock, RefreshCw, AlertCircle } from 'lucide-react';

interface ChannelBufferCardProps {
  buffer: ChannelBuffer;
  isExpanded: boolean;
  detail?: BufferDetail;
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

function formatDateTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleString();
  } catch {
    return isoString;
  }
}

function getProgressPercentage(current: number, max: number): number {
  if (max === 0) return 0;
  return Math.min((current / max) * 100, 100);
}

export function ChannelBufferCard({
  buffer,
  isExpanded,
  detail,
  isLoading = false,
  onToggleExpand,
}: ChannelBufferCardProps) {
  const { text: countdownText, color: countdownColor } = formatTimeUntilTransmission(
    buffer.time_until_transmission_seconds
  );

  const timeProgressPercent = detail?.transmission_config?.max_time_seconds
    ? getProgressPercentage(
        (detail.transmission_config.max_time_seconds - detail.buffer_state.time_until_transmission_seconds),
        detail.transmission_config.max_time_seconds
      )
    : 0;

  const messageProgressPercent = detail?.transmission_config?.max_messages
    ? getProgressPercentage(
        detail.buffer_state.message_count,
        detail.transmission_config.max_messages
      )
    : 0;

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-0">
        {/* Collapsed View */}
        <div
          className={`p-4 border-b border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors ${
            buffer.transmission_mode === 'stream'
              ? 'bg-blue-50 dark:bg-blue-950'
              : buffer.transmission_mode === 'average'
                ? 'bg-purple-50 dark:bg-purple-950'
                : 'bg-amber-50 dark:bg-amber-950'
          }`}
          onClick={onToggleExpand}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 mb-2">
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {buffer.rule_name}
                </h4>
                <span className="text-xs px-2 py-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded">
                  {buffer.transmission_mode}
                </span>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400 mb-3">
                Channel: <span className="font-mono">{buffer.channel}</span>
              </p>

              <div className="flex items-center gap-4 mb-2">
                <div>
                  <p className="text-xs text-slate-600 dark:text-slate-400">Messages</p>
                  <p className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {buffer.message_count}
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
                {/* Transmission Config */}
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                    Transmission Configuration
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {detail.transmission_config.max_messages && (
                      <div>
                        <span className="text-slate-600 dark:text-slate-400">Max Messages:</span>
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {detail.transmission_config.max_messages}
                        </p>
                      </div>
                    )}
                    {detail.transmission_config.max_time_seconds && (
                      <div>
                        <span className="text-slate-600 dark:text-slate-400">Max Time:</span>
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {detail.transmission_config.max_time_seconds}s
                        </p>
                      </div>
                    )}
                    {detail.transmission_config.trigger_on && (
                      <div className="col-span-2">
                        <span className="text-slate-600 dark:text-slate-400">Trigger:</span>
                        <p className="font-medium text-slate-900 dark:text-slate-100 capitalize">
                          {detail.transmission_config.trigger_on.replace(/_/g, ' ')}
                        </p>
                      </div>
                    )}
                  </div>
                </div>

                {/* Buffer State */}
                <div>
                  <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mb-2">
                    Buffer State
                  </p>
                  <div className="space-y-2 text-xs">
                    <div>
                      <p className="text-slate-600 dark:text-slate-400">First Message:</p>
                      <p className="text-slate-900 dark:text-slate-100">
                        {formatDateTime(detail.buffer_state.first_message_time)}
                      </p>
                    </div>

                    {detail.transmission_config.max_messages && (
                      <div>
                        <p className="text-slate-600 dark:text-slate-400 mb-1">
                          Message Progress: {detail.buffer_state.message_count} /{' '}
                          {detail.transmission_config.max_messages}
                        </p>
                        <div className="w-full bg-slate-300 dark:bg-slate-700 rounded-full h-2 overflow-hidden">
                          <div
                            className="h-full bg-blue-500 transition-all duration-300"
                            style={{ width: `${messageProgressPercent}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {detail.transmission_config.max_time_seconds && (
                      <div>
                        <p className="text-slate-600 dark:text-slate-400 mb-1">
                          Time Progress:{' '}
                          {Math.round(
                            detail.transmission_config.max_time_seconds -
                              detail.buffer_state.time_until_transmission_seconds
                          )}{' '}
                          / {detail.transmission_config.max_time_seconds}s
                        </p>
                        <div className="w-full bg-slate-300 dark:bg-slate-700 rounded-full h-2 overflow-hidden">
                          <div
                            className="h-full bg-green-500 transition-all duration-300"
                            style={{ width: `${timeProgressPercent}%` }}
                          />
                        </div>
                      </div>
                    )}

                    {detail.buffer_state.trigger_reason && (
                      <div>
                        <p className="text-slate-600 dark:text-slate-400">Trigger Reason:</p>
                        <p className="text-slate-900 dark:text-slate-100 font-medium capitalize">
                          {detail.buffer_state.trigger_reason.replace(/_/g, ' ')}
                        </p>
                      </div>
                    )}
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
