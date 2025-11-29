import { useState, useEffect } from 'react';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ChevronDown, ChevronUp, AlertCircle } from 'lucide-react';
import { ChannelBuffer, AggregateBuffer } from '@/system-view/types';
import { ChannelRuleDisplay } from '../ChannelRuleDisplay';

interface ChannelGatewaySectionProps {
  channelName: string;
  unitIPConfig: any;
  channelBuffers: ChannelBuffer[];
  aggregateBuffers: AggregateBuffer[];
}

function formatTimeUntilTransmission(seconds: number): string {
  if (seconds < 10) {
    return `${seconds.toFixed(1)}s`;
  } else if (seconds < 60) {
    return `${Math.round(seconds)}s`;
  } else {
    return `${Math.round(seconds / 60)}m`;
  }
}

export function ChannelGatewaySection({
  channelName,
  unitIPConfig,
  channelBuffers,
  aggregateBuffers,
}: ChannelGatewaySectionProps) {
  // Find buffers for this channel
  const channelBuffer = channelBuffers.find(b => b.channel === channelName);
  const relatedAggregateBuffers = aggregateBuffers.filter(b =>
    b.source_channels.includes(channelName)
  );

  // Determine if section should be expanded by default
  const hasActiveBuffer = channelBuffer || relatedAggregateBuffers.length > 0;
  const [isExpanded, setIsExpanded] = useState(hasActiveBuffer);

  // Update expanded state when buffer data changes
  useEffect(() => {
    if (hasActiveBuffer) {
      setIsExpanded(true);
    }
  }, [hasActiveBuffer]);

  const toggleExpanded = () => {
    setIsExpanded(!isExpanded);
  };

  return (
    <Card className="overflow-hidden">
      {/* Header */}
      <div
        onClick={toggleExpanded}
        className="w-full p-4 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 text-left cursor-pointer"
      >
        <div className="flex items-center justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {channelName}
              </h3>
              {hasActiveBuffer && (
                <span className="w-2 h-2 bg-green-500 rounded-full" title="Active buffer or rules" />
              )}
            </div>

            {/* Quick status */}
            {channelBuffer && (
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Buffer: {channelBuffer.message_count} messages, sends in{' '}
                {formatTimeUntilTransmission(channelBuffer.time_until_transmission_seconds)}
              </p>
            )}

            {relatedAggregateBuffers.length > 0 && (
              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
                Aggregate buffers: {relatedAggregateBuffers.length}
              </p>
            )}
          </div>

          <div className="flex-shrink-0 text-slate-600 dark:text-slate-400">
            {isExpanded ? (
              <ChevronUp className="w-5 h-5" />
            ) : (
              <ChevronDown className="w-5 h-5" />
            )}
          </div>
        </div>
      </div>

      {/* Expanded Content */}
      {isExpanded && (
        <div className="p-4 space-y-6 bg-white dark:bg-slate-900">
          {/* Gateway Rules Section */}
          <div>
            <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
              Gateway Rules
            </h4>
            <ChannelRuleDisplay
              channelName={channelName}
              unitIPConfig={unitIPConfig}
            />
          </div>

          {/* Channel Buffer Details */}
          {channelBuffer && (
            <div className="border-t border-slate-200 dark:border-slate-700 pt-4">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Channel Buffer Status
              </h4>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Messages:</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {channelBuffer.message_count}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Mode:</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100 capitalize">
                    {channelBuffer.transmission_mode}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Target:</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {channelBuffer.target_comm}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">Sends in:</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100">
                    {formatTimeUntilTransmission(channelBuffer.time_until_transmission_seconds)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600 dark:text-slate-400">First message:</span>
                  <span className="text-xs font-mono text-slate-900 dark:text-slate-100">
                    {new Date(channelBuffer.first_message_time).toLocaleString()}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Aggregate Buffers Section */}
          {relatedAggregateBuffers.length > 0 && (
            <div className="border-t border-slate-200 dark:border-slate-700 pt-4">
              <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                Related Aggregate Buffers
              </h4>
              <div className="space-y-2">
                {relatedAggregateBuffers.map(aggBuffer => (
                  <div
                    key={aggBuffer.rule_id}
                    className="p-3 bg-indigo-50 dark:bg-indigo-950 rounded-lg border border-indigo-200 dark:border-indigo-800"
                  >
                    <div className="flex items-start justify-between mb-2">
                      <h5 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {aggBuffer.rule_name}
                      </h5>
                      <span className="text-xs px-2 py-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded">
                        Aggregate
                      </span>
                    </div>
                    <div className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600 dark:text-slate-400">Channels:</span>
                        <span className="text-slate-900 dark:text-slate-100">
                          {aggBuffer.buffered_channels}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600 dark:text-slate-400">Target:</span>
                        <span className="text-slate-900 dark:text-slate-100">
                          {aggBuffer.target_comm}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600 dark:text-slate-400">Sends in:</span>
                        <span className="text-slate-900 dark:text-slate-100">
                          {formatTimeUntilTransmission(aggBuffer.time_until_transmission_seconds)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Empty State */}
          {!channelBuffer && relatedAggregateBuffers.length === 0 && (
            <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 flex items-center gap-2 text-slate-500 dark:text-slate-400">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <p className="text-sm">No active buffers for this channel</p>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
