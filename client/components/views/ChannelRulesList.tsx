import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Plus, Edit, Trash2, Power, ChevronUp, ChevronDown, RefreshCw } from 'lucide-react';

interface TransmissionRule {
  id: string;
  name: string;
  priority: number;
  enabled: boolean;
  target_comm: string;
  fallback_comm?: string | null;
  transmission_mode: 'stream' | 'average' | 'batch';
  transmission_config: Record<string, any>;
  schedule?: Record<string, any>;
}

interface ChannelRulesListProps {
  channels: string[];
  channelRules: Record<string, TransmissionRule[]>;
  loading?: boolean;
  onAddRule: (channel: string) => void;
  onEditRule: (channel: string, rule: TransmissionRule) => void;
  onDeleteRule: (channel: string, ruleId: string) => void;
  onToggleRule: (channel: string, ruleId: string) => void;
  onMoveRule: (channel: string, ruleIndex: number, direction: 'up' | 'down') => void;
  onRefresh?: () => void;
}

export function ChannelRulesList({
  channels,
  channelRules,
  loading = false,
  onAddRule,
  onEditRule,
  onDeleteRule,
  onToggleRule,
  onMoveRule,
  onRefresh,
}: ChannelRulesListProps) {
  if (loading) {
    return (
      <div className="flex items-center justify-center space-x-2 py-6">
        <RefreshCw className="w-5 h-5 animate-spin text-slate-500" />
        <p className="text-slate-500">Loading channels and rules...</p>
      </div>
    );
  }

  if (channels.length === 0) {
    return (
      <div className="flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-800 rounded-lg border border-dashed border-slate-300 dark:border-slate-600">
        <p className="text-slate-500 dark:text-slate-400 text-sm">No channels configured</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {channels.map((channel) => {
        const rules = channelRules[channel] || [];
        const sortedRules = [...rules].sort((a, b) => a.priority - b.priority);

        return (
          <Card key={channel}>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-base">{channel}</CardTitle>
                  <CardDescription className="text-xs">
                    {sortedRules.length} rule{sortedRules.length !== 1 ? 's' : ''}
                  </CardDescription>
                </div>
                <Button
                  onClick={() => onAddRule(channel)}
                  size="sm"
                  className="gap-2"
                >
                  <Plus className="w-4 h-4" />
                  Add Rule
                </Button>
              </div>
            </CardHeader>

            <CardContent className="pt-2">
              {sortedRules.length === 0 ? (
                <div className="flex items-center justify-center p-3 bg-slate-50 dark:bg-slate-800 rounded-lg border border-dashed border-slate-300 dark:border-slate-600">
                  <p className="text-slate-500 dark:text-slate-400 text-xs">No rules for this channel</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {sortedRules.map((rule, index) => (
                    <div
                      key={rule.id}
                      className={`p-3 rounded-lg border transition-all ${
                        rule.enabled
                          ? 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                          : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-600 opacity-60'
                      }`}
                    >
                      <div className="flex items-start justify-between mb-2">
                        <div className="flex-1">
                          <h3 className="font-semibold text-sm text-slate-900 dark:text-slate-100">
                            {rule.name}
                          </h3>
                          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                            {rule.transmission_mode} → {rule.target_comm}
                            {rule.fallback_comm && ` (fallback: ${rule.fallback_comm})`}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            onClick={() => onToggleRule(channel, rule.id)}
                            variant="ghost"
                            size="sm"
                            className="gap-1"
                          >
                            <Power className={`w-4 h-4 ${rule.enabled ? 'text-green-600' : 'text-slate-400'}`} />
                          </Button>
                          <Button
                            onClick={() => onEditRule(channel, rule)}
                            variant="ghost"
                            size="sm"
                          >
                            <Edit className="w-4 h-4" />
                          </Button>
                          <Button
                            onClick={() => onDeleteRule(channel, rule.id)}
                            variant="ghost"
                            size="sm"
                            className="text-red-600 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </Button>
                        </div>
                      </div>

                      <div className="text-xs mb-2 space-y-0.5 p-2 bg-slate-100 dark:bg-slate-900 rounded">
                        {rule.transmission_mode === 'stream' && (
                          <div className="flex justify-between">
                            <span className="text-slate-600 dark:text-slate-400">Send every:</span>
                            <span className="text-slate-900 dark:text-slate-100 font-medium">
                              {rule.transmission_config?.min_interval_seconds || 'N/A'} seconds
                            </span>
                          </div>
                        )}

                        {rule.transmission_mode === 'average' && (
                          <>
                            {rule.transmission_config?.trigger_on === 'time_only' && (
                              <div className="flex justify-between">
                                <span className="text-slate-600 dark:text-slate-400">Send every:</span>
                                <span className="text-slate-900 dark:text-slate-100 font-medium">
                                  {rule.transmission_config?.max_time_seconds || 'N/A'} seconds
                                  {rule.transmission_config?.max_time_seconds === 1800 && ' (30 min)'}
                                </span>
                              </div>
                            )}
                            {rule.transmission_config?.trigger_on === 'messages_only' && (
                              <div className="flex justify-between">
                                <span className="text-slate-600 dark:text-slate-400">Send after:</span>
                                <span className="text-slate-900 dark:text-slate-100 font-medium">
                                  {rule.transmission_config?.max_messages || 'N/A'} messages
                                </span>
                              </div>
                            )}
                            {rule.transmission_config?.trigger_on === 'whichever_first' && (
                              <>
                                <div className="flex justify-between">
                                  <span className="text-slate-600 dark:text-slate-400">Every:</span>
                                  <span className="text-slate-900 dark:text-slate-100 font-medium">
                                    {rule.transmission_config?.max_time_seconds || 'N/A'} sec
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-slate-600 dark:text-slate-400">OR after:</span>
                                  <span className="text-slate-900 dark:text-slate-100 font-medium">
                                    {rule.transmission_config?.max_messages || 'N/A'} messages
                                  </span>
                                </div>
                              </>
                            )}
                          </>
                        )}

                        {rule.transmission_mode === 'batch' && (
                          <>
                            {rule.transmission_config?.trigger_on === 'time_only' && (
                              <div className="flex justify-between">
                                <span className="text-slate-600 dark:text-slate-400">Send every:</span>
                                <span className="text-slate-900 dark:text-slate-100 font-medium">
                                  {rule.transmission_config?.max_time_seconds || 'N/A'} seconds
                                  {rule.transmission_config?.max_time_seconds === 300 && ' (5 min)'}
                                </span>
                              </div>
                            )}
                            {rule.transmission_config?.trigger_on === 'messages_only' && (
                              <div className="flex justify-between">
                                <span className="text-slate-600 dark:text-slate-400">Send after:</span>
                                <span className="text-slate-900 dark:text-slate-100 font-medium">
                                  {rule.transmission_config?.max_messages || 'N/A'} messages
                                </span>
                              </div>
                            )}
                            {rule.transmission_config?.trigger_on === 'whichever_first' && (
                              <>
                                <div className="flex justify-between">
                                  <span className="text-slate-600 dark:text-slate-400">Every:</span>
                                  <span className="text-slate-900 dark:text-slate-100 font-medium">
                                    {rule.transmission_config?.max_time_seconds || 'N/A'} sec
                                  </span>
                                </div>
                                <div className="flex justify-between">
                                  <span className="text-slate-600 dark:text-slate-400">OR after:</span>
                                  <span className="text-slate-900 dark:text-slate-100 font-medium">
                                    {rule.transmission_config?.max_messages || 'N/A'} messages
                                  </span>
                                </div>
                              </>
                            )}
                          </>
                        )}
                      </div>

                      {sortedRules.length > 1 && (
                        <div className="flex gap-1 mt-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                          <Button
                            onClick={() => onMoveRule(channel, index, 'up')}
                            disabled={index === 0}
                            variant="ghost"
                            size="sm"
                          >
                            <ChevronUp className="w-4 h-4" />
                          </Button>
                          <Button
                            onClick={() => onMoveRule(channel, index, 'down')}
                            disabled={index === sortedRules.length - 1}
                            variant="ghost"
                            size="sm"
                          >
                            <ChevronDown className="w-4 h-4" />
                          </Button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
