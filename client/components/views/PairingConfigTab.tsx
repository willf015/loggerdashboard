import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';
import { AlertCircle, RefreshCw, Plus, Edit, Trash2, Power, ChevronUp, ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { messageSchedulerAPI, handleApiResponse } from '@/lib/api';
import type { UnitIPConfig } from 'system-view';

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

interface ChannelRulesResponse {
  channel: string;
  rules: TransmissionRule[];
}

interface PairingConfigTabProps {
  unitId: string;
  unitIPConfig: UnitIPConfig | null;
}

export function PairingConfigTab({ unitId, unitIPConfig }: PairingConfigTabProps) {
  const [loading, setLoading] = useState(true);
  const [channels, setChannels] = useState<string[]>([]);
  const [channelRules, setChannelRules] = useState<Record<string, TransmissionRule[]>>({});
  const [commDevices, setCommDevices] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedChannel, setSelectedChannel] = useState<string | null>(null);
  const [selectedRule, setSelectedRule] = useState<TransmissionRule | null>(null);
  const [isNewRule, setIsNewRule] = useState(false);
  const [editingRule, setEditingRule] = useState<Partial<TransmissionRule> | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  if (!unitIPConfig || !unitIPConfig.ipAddress) {
    return (
      <div className="flex items-center space-x-3 p-6 bg-yellow-50 dark:bg-yellow-950 border border-yellow-200 dark:border-yellow-800 rounded-lg">
        <AlertCircle className="w-6 h-6 text-yellow-600 dark:text-yellow-400 flex-shrink-0" />
        <div>
          <p className="text-sm font-medium text-yellow-800 dark:text-yellow-300">
            REST API Configuration Required
          </p>
          <p className="text-sm text-yellow-700 dark:text-yellow-400 mt-1">
            Please configure the REST API connection in Unit Settings.
          </p>
        </div>
      </div>
    );
  }

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const { ipAddress, port } = unitIPConfig;

      // Get gateway config to extract channels
      const configResponse = await messageSchedulerAPI.getGatewayChannels(ipAddress, port);
      const configData = await handleApiResponse<Record<string, any>>(configResponse);
      const channelNames = Object.keys(configData);
      setChannels(channelNames);

      // Get rules for each channel
      const rulesMap: Record<string, TransmissionRule[]> = {};
      for (const channel of channelNames) {
        try {
          const rulesResponse = await messageSchedulerAPI.getChannelRules(ipAddress, channel, port);
          const rulesData = await handleApiResponse<ChannelRulesResponse>(rulesResponse);
          rulesMap[channel] = rulesData.rules || [];
        } catch (err) {
          console.debug(`Failed to fetch rules for channel ${channel}:`, err);
          rulesMap[channel] = [];
        }
      }
      setChannelRules(rulesMap);

      // Get available comm devices
      try {
        const commsResponse = await messageSchedulerAPI.getCommsRegistry(ipAddress, port);
        const commsData = await handleApiResponse<{ devices: Array<{ name: string }> }>(commsResponse);
        const devices = (commsData.devices || []).map(d => d.name);
        setCommDevices(devices);
      } catch (err) {
        console.debug('Failed to fetch comm devices:', err);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to fetch configuration';
      setError(message);
      toast.error('Error', { description: message });
    } finally {
      setLoading(false);
    }
  }, [unitIPConfig]);

  useEffect(() => {
    if (unitIPConfig?.ipAddress) {
      fetchData();
    }
  }, [unitIPConfig?.ipAddress, unitIPConfig?.port, fetchData]);

  const handleOpenEditDialog = (channel: string, rule: TransmissionRule) => {
    setSelectedChannel(channel);
    setSelectedRule(rule);
    setIsNewRule(false);
    setEditingRule(JSON.parse(JSON.stringify(rule)));
    setEditDialogOpen(true);
  };

  const handleOpenNewRuleDialog = (channel: string) => {
    setSelectedChannel(channel);
    setSelectedRule(null);
    setIsNewRule(true);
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
    setEditDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setEditDialogOpen(false);
    setSelectedChannel(null);
    setSelectedRule(null);
    setEditingRule(null);
  };

  const handleApplyRule = async () => {
    if (!selectedChannel || !editingRule) return;

    setIsApplying(true);
    try {
      const { ipAddress, port } = unitIPConfig;

      if (isNewRule) {
        const response = await messageSchedulerAPI.createChannelRule(
          ipAddress,
          selectedChannel,
          editingRule,
          port
        );
        await handleApiResponse(response);
        toast.success('Success', { description: 'Rule created successfully' });
      } else {
        const response = await messageSchedulerAPI.updateChannelRule(
          ipAddress,
          selectedChannel,
          editingRule.id!,
          editingRule,
          port
        );
        await handleApiResponse(response);
        toast.success('Success', { description: 'Rule updated successfully' });
      }

      handleCloseDialog();
      fetchData();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save rule';
      toast.error('Error', { description: message });
    } finally {
      setIsApplying(false);
    }
  };

  const handleDeleteRule = async (channel: string, ruleId: string) => {
    if (!confirm('Are you sure you want to delete this rule?')) return;

    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.deleteChannelRule(ipAddress, channel, ruleId, port);
      await handleApiResponse(response);
      toast.success('Success', { description: 'Rule deleted' });
      fetchData();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete rule';
      toast.error('Error', { description: message });
    }
  };

  const handleToggleRule = async (channel: string, ruleId: string) => {
    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.toggleChannelRule(ipAddress, channel, ruleId, port);
      await handleApiResponse(response);
      fetchData();
      toast.success('Success', { description: 'Rule toggled' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to toggle rule';
      toast.error('Error', { description: message });
    }
  };

  const handleMoveRule = async (channel: string, ruleIndex: number, direction: 'up' | 'down') => {
    const rules = channelRules[channel];
    if (!rules) return;

    const newIndex = direction === 'up' ? ruleIndex - 1 : ruleIndex + 1;
    if (newIndex < 0 || newIndex >= rules.length) return;

    try {
      const { ipAddress, port } = unitIPConfig;
      const ruleOrder = rules.map(r => r.id);
      [ruleOrder[ruleIndex], ruleOrder[newIndex]] = [ruleOrder[newIndex], ruleOrder[ruleIndex]];

      const response = await messageSchedulerAPI.reorderChannelRules(
        ipAddress,
        channel,
        { rule_order: ruleOrder },
        port
      );
      await handleApiResponse(response);
      fetchData();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to reorder rules';
      toast.error('Error', { description: message });
    }
  };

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

  return (
    <div className="space-y-6">
      {/* Error Display */}
      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-lg flex items-start space-x-3">
          <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-red-800 dark:text-red-300">Error</p>
            <p className="text-sm text-red-700 dark:text-red-400 mt-1">{error}</p>
          </div>
        </div>
      )}

      {/* Channel Rules Section */}
      {loading ? (
        <div className="flex items-center justify-center space-x-2 py-6">
          <RefreshCw className="w-5 h-5 animate-spin text-slate-500" />
          <p className="text-slate-500">Loading channels and rules...</p>
        </div>
      ) : channels.length === 0 ? (
        <div className="flex items-center justify-center p-4 bg-slate-50 dark:bg-slate-800 rounded-lg border border-dashed border-slate-300 dark:border-slate-600">
          <p className="text-slate-500 dark:text-slate-400 text-sm">No channels configured</p>
        </div>
      ) : (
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
                      onClick={() => handleOpenNewRuleDialog(channel)}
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
                                onClick={() => handleToggleRule(channel, rule.id)}
                                variant="ghost"
                                size="sm"
                                className="gap-1"
                              >
                                <Power className={`w-4 h-4 ${rule.enabled ? 'text-green-600' : 'text-slate-400'}`} />
                              </Button>
                              <Button
                                onClick={() => handleOpenEditDialog(channel, rule)}
                                variant="ghost"
                                size="sm"
                              >
                                <Edit className="w-4 h-4" />
                              </Button>
                              <Button
                                onClick={() => handleDeleteRule(channel, rule.id)}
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
                                onClick={() => handleMoveRule(channel, index, 'up')}
                                disabled={index === 0}
                                variant="ghost"
                                size="sm"
                              >
                                <ChevronUp className="w-4 h-4" />
                              </Button>
                              <Button
                                onClick={() => handleMoveRule(channel, index, 'down')}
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
      )}

      {/* Refresh Button */}
      <div className="flex gap-2 mt-3">
        <Button onClick={fetchData} disabled={loading} variant="outline" size="sm">
          <RefreshCw className="w-4 h-4 mr-2" />
          Refresh
        </Button>
      </div>

      {/* Edit Rule Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>
              {isNewRule ? 'Create New Rule' : 'Edit Rule'}
            </DialogTitle>
            <DialogDescription>
              {selectedChannel}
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
                          value={editingRule.transmission_config?.max_messages ?? 100}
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
            <Button onClick={handleCloseDialog} disabled={isApplying} variant="outline">
              Cancel
            </Button>
            <Button
              onClick={handleApplyRule}
              disabled={isApplying || !editingRule?.name || !editingRule?.target_comm}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {isApplying ? 'Saving...' : 'Save Rule'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Info Box */}
      <Card className="bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800 mt-3">
        <CardContent className="pt-3">
          <div className="flex gap-2">
            <AlertCircle className="w-4 h-4 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
            <div className="text-xs">
              <p className="font-medium text-blue-900 dark:text-blue-200">
                Channel Rules Management
              </p>
              <p className="text-blue-800 dark:text-blue-300 mt-0.5">
                Configure transmission rules for each channel. Rules are processed in priority order.
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
