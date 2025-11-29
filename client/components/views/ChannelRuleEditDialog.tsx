import { useState, useEffect } from 'react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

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

interface ChannelRuleEditDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  channel: string | null;
  rule: TransmissionRule | null;
  isNewRule: boolean;
  commDevices: string[];
  isApplying?: boolean;
  onSave: (editingRule: Partial<TransmissionRule>) => void;
}

export function ChannelRuleEditDialog({
  open,
  onOpenChange,
  channel,
  rule,
  isNewRule,
  commDevices,
  isApplying = false,
  onSave,
}: ChannelRuleEditDialogProps) {
  const [editingRule, setEditingRule] = useState<Partial<TransmissionRule> | null>(null);

  useEffect(() => {
    if (rule) {
      setEditingRule(JSON.parse(JSON.stringify(rule)));
    } else if (isNewRule) {
      setEditingRule({
        name: '',
        enabled: true,
        target_comm: commDevices[0] || '',
        fallback_comm: null,
        transmission_mode: 'stream',
        transmission_config: {
          min_interval_seconds: 5,
        },
      });
    }
  }, [rule, isNewRule, commDevices]);

  const updateRuleField = (key: string, value: any) => {
    if (editingRule) {
      if (key.startsWith('transmission_config.')) {
        const configKey = key.replace('transmission_config.', '');
        setEditingRule({
          ...editingRule,
          transmission_config: {
            ...editingRule.transmission_config,
            [configKey]: value,
          },
        });
      } else {
        setEditingRule({
          ...editingRule,
          [key]: value,
        });
      }
    }
  };

  const handleClose = () => {
    setEditingRule(null);
    onOpenChange(false);
  };

  const handleApply = () => {
    if (editingRule) {
      onSave(editingRule);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {isNewRule ? 'Create New Rule' : 'Edit Rule'}
          </DialogTitle>
          <DialogDescription>
            {channel}
          </DialogDescription>
        </DialogHeader>

        {editingRule && (
          <div className="space-y-4 py-4 max-h-[60vh] overflow-y-auto">
            <div>
              <label className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Rule Name
              </label>
              <input
                type="text"
                value={editingRule.name || ''}
                onChange={(e) => updateRuleField('name', e.target.value)}
                placeholder="e.g., Stream to LTE"
                className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Target Device
                </label>
                <select
                  value={editingRule.target_comm || ''}
                  onChange={(e) => updateRuleField('target_comm', e.target.value)}
                  className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100"
                >
                  <option value="">Select device...</option>
                  {commDevices.map(device => (
                    <option key={device} value={device}>
                      {device}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Fallback Device
                </label>
                <select
                  value={editingRule.fallback_comm || ''}
                  onChange={(e) => updateRuleField('fallback_comm', e.target.value || null)}
                  className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100"
                >
                  <option value="">None</option>
                  {commDevices.map(device => (
                    <option key={device} value={device}>
                      {device}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                Transmission Mode
              </label>
              <select
                value={editingRule.transmission_mode || 'stream'}
                onChange={(e) => {
                  const mode = e.target.value as 'stream' | 'average' | 'batch';
                  updateRuleField('transmission_mode', mode);

                  // Reset transmission config based on mode
                  const defaultConfig: Record<string, any> = {};
                  if (mode === 'stream') {
                    defaultConfig.min_interval_seconds = 5;
                  } else if (mode === 'average') {
                    defaultConfig.max_time_seconds = 1800;
                    defaultConfig.trigger_on = 'time_only';
                  } else if (mode === 'batch') {
                    defaultConfig.max_messages = 100;
                    defaultConfig.max_time_seconds = 300;
                    defaultConfig.trigger_on = 'whichever_first';
                  }
                  updateRuleField('transmission_config', defaultConfig);
                }}
                className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100"
              >
                <option value="stream">Stream (Real-time)</option>
                <option value="average">Average (Compressed)</option>
                <option value="batch">Batch (Bundle)</option>
              </select>
            </div>

            {/* Stream Mode Configuration */}
            {editingRule.transmission_mode === 'stream' && (
              <div className="space-y-3 p-4 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700">
                <p className="text-sm text-slate-700 dark:text-slate-300 font-medium">
                  Send most recent message immediately, respecting minimum interval
                </p>
                <div>
                  <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    Min Interval (seconds)
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={editingRule.transmission_config?.min_interval_seconds ?? 5}
                    onChange={(e) => updateRuleField('transmission_config.min_interval_seconds', Number(e.target.value))}
                    className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm"
                  />
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Example: 5 seconds → send every 5 seconds
                  </p>
                </div>
              </div>
            )}

            {/* Average Mode Configuration */}
            {editingRule.transmission_mode === 'average' && (
              <div className="space-y-3 p-4 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700">
                <p className="text-sm text-slate-700 dark:text-slate-300 font-medium">
                  Aggregate messages with min/max/avg compression
                </p>
                <div>
                  <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    When to Send
                  </label>
                  <select
                    value={editingRule.transmission_config?.trigger_on ?? 'time_only'}
                    onChange={(e) => updateRuleField('transmission_config.trigger_on', e.target.value)}
                    className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm"
                  >
                    <option value="time_only">Send every X seconds</option>
                    <option value="messages_only">Send after X messages</option>
                    <option value="whichever_first">Send every X seconds OR after Y messages (whichever first)</option>
                  </select>
                </div>

                {editingRule.transmission_config?.trigger_on === 'time_only' && (
                  <div>
                    <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Send Every (seconds)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={editingRule.transmission_config?.max_time_seconds ?? 1800}
                      onChange={(e) => updateRuleField('transmission_config.max_time_seconds', Number(e.target.value))}
                      className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm"
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      1800 = every 30 minutes
                    </p>
                  </div>
                )}

                {editingRule.transmission_config?.trigger_on === 'messages_only' && (
                  <div>
                    <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Send After (messages)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={editingRule.transmission_config?.max_messages ?? 50}
                      onChange={(e) => updateRuleField('transmission_config.max_messages', Number(e.target.value))}
                      className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm"
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Ignores time, only waits for message count
                    </p>
                  </div>
                )}

                {editingRule.transmission_config?.trigger_on === 'whichever_first' && (
                  <>
                    <div>
                      <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        OR every (seconds)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={editingRule.transmission_config?.max_time_seconds ?? 1800}
                        onChange={(e) => updateRuleField('transmission_config.max_time_seconds', Number(e.target.value))}
                        className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm"
                      />
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        1800 = every 30 minutes
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        OR after (messages)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={editingRule.transmission_config?.max_messages ?? 500}
                        onChange={(e) => updateRuleField('transmission_config.max_messages', Number(e.target.value))}
                        className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm"
                      />
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Whichever arrives first triggers send
                      </p>
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Batch Mode Configuration */}
            {editingRule.transmission_mode === 'batch' && (
              <div className="space-y-3 p-4 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-700">
                <p className="text-sm text-slate-700 dark:text-slate-300 font-medium">
                  Send all messages as a bundle when triggered
                </p>
                <div>
                  <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    When to Send
                  </label>
                  <select
                    value={editingRule.transmission_config?.trigger_on ?? 'whichever_first'}
                    onChange={(e) => updateRuleField('transmission_config.trigger_on', e.target.value)}
                    className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm"
                  >
                    <option value="whichever_first">Send every X seconds OR after Y messages (whichever first)</option>
                    <option value="messages_only">Send after X messages</option>
                    <option value="time_only">Send every X seconds</option>
                  </select>
                </div>

                {editingRule.transmission_config?.trigger_on === 'time_only' && (
                  <div>
                    <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Send Every (seconds)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={editingRule.transmission_config?.max_time_seconds ?? 300}
                      onChange={(e) => updateRuleField('transmission_config.max_time_seconds', Number(e.target.value))}
                      className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm"
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      300 = every 5 minutes
                    </p>
                  </div>
                )}

                {editingRule.transmission_config?.trigger_on === 'messages_only' && (
                  <div>
                    <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                      Send After (messages)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={editingRule.transmission_config?.max_messages ?? 100}
                      onChange={(e) => updateRuleField('transmission_config.max_messages', Number(e.target.value))}
                      className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm"
                    />
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                      Ignores time, only waits for message count
                    </p>
                  </div>
                )}

                {editingRule.transmission_config?.trigger_on === 'whichever_first' && (
                  <>
                    <div>
                      <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        OR every (seconds)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={editingRule.transmission_config?.max_time_seconds ?? 300}
                        onChange={(e) => updateRuleField('transmission_config.max_time_seconds', Number(e.target.value))}
                        className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm"
                      />
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        300 = every 5 minutes
                      </p>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                        OR after (messages)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={editingRule.transmission_config?.max_messages ?? 1000}
                        onChange={(e) => updateRuleField('transmission_config.max_messages', Number(e.target.value))}
                        className="w-full mt-2 px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-700 text-slate-900 dark:text-slate-100 text-sm"
                      />
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Whichever arrives first triggers send
                      </p>
                    </div>
                  </>
                )}
              </div>
            )}

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="enabled"
                checked={editingRule.enabled || false}
                onChange={(e) => updateRuleField('enabled', e.target.checked)}
                className="rounded"
              />
              <label htmlFor="enabled" className="text-sm font-medium text-slate-900 dark:text-slate-100">
                Enabled
              </label>
            </div>
          </div>
        )}

        <DialogFooter className="gap-2">
          <Button onClick={handleClose} disabled={isApplying} variant="outline">
            Cancel
          </Button>
          <Button
            onClick={handleApply}
            disabled={isApplying || !editingRule?.name || !editingRule?.target_comm}
            className="bg-blue-600 hover:bg-blue-700 text-white"
          >
            {isApplying ? 'Saving...' : 'Save Rule'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
