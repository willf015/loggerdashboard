import { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Edit, Trash2, Power, ChevronUp, ChevronDown, RefreshCw, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { messageSchedulerAPI, handleApiResponse } from '@/lib/api';
import { ChannelRuleEditDialog } from './ChannelRuleEditDialog';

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

interface ChannelRuleDisplayProps {
  channelName: string;
  unitIPConfig: any;
  commDevices?: string[];
}

export function ChannelRuleDisplay({
  channelName,
  unitIPConfig,
  commDevices = [],
}: ChannelRuleDisplayProps) {
  const [rules, setRules] = useState<TransmissionRule[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [selectedRule, setSelectedRule] = useState<TransmissionRule | null>(null);
  const [isNewRule, setIsNewRule] = useState(false);
  const [isApplying, setIsApplying] = useState(false);
  const [availableComms, setAvailableComms] = useState<string[]>(commDevices);

  const loadRules = async () => {
    setLoading(true);
    setError(null);

    try {
      const { ipAddress, port } = unitIPConfig;

      // Fetch rules for this channel
      const rulesResponse = await messageSchedulerAPI.getChannelRules(ipAddress, channelName, port);
      const rulesData = await handleApiResponse<{ channel: string; rules: TransmissionRule[] }>(rulesResponse);
      const sortedRules = (rulesData.rules || []).sort((a, b) => a.priority - b.priority);
      setRules(sortedRules);

      // Fetch comm devices if not provided
      if (availableComms.length === 0) {
        try {
          const commsResponse = await messageSchedulerAPI.getCommsRegistry(ipAddress, port);
          const commsData = await handleApiResponse<{ devices: Array<{ name: string }> }>(commsResponse);
          const devices = (commsData.devices || []).map(d => d.name);
          setAvailableComms(devices);
        } catch (err) {
          console.debug('Failed to fetch comm devices:', err);
        }
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : `Failed to fetch rules for ${channelName}`;
      setError(message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadRules();
  }, [channelName, unitIPConfig]);

  const handleOpenEditDialog = (rule: TransmissionRule) => {
    setSelectedRule(rule);
    setIsNewRule(false);
    setEditDialogOpen(true);
  };

  const handleOpenNewRuleDialog = () => {
    setSelectedRule(null);
    setIsNewRule(true);
    setEditDialogOpen(true);
  };

  const handleApplyRule = async (editedRule: Partial<TransmissionRule>) => {
    setIsApplying(true);
    try {
      const { ipAddress, port } = unitIPConfig;

      if (isNewRule) {
        const response = await messageSchedulerAPI.createChannelRule(
          ipAddress,
          channelName,
          editedRule,
          port
        );
        await handleApiResponse(response);
        toast.success('Success', { description: 'Rule created successfully' });
      } else if (selectedRule) {
        const response = await messageSchedulerAPI.updateChannelRule(
          ipAddress,
          channelName,
          selectedRule.id,
          editedRule,
          port
        );
        await handleApiResponse(response);
        toast.success('Success', { description: 'Rule updated successfully' });
      }

      setEditDialogOpen(false);
      setSelectedRule(null);
      loadRules();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to save rule';
      toast.error('Error', { description: message });
    } finally {
      setIsApplying(false);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    if (!confirm('Are you sure you want to delete this rule?')) return;

    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.deleteChannelRule(ipAddress, channelName, ruleId, port);
      await handleApiResponse(response);
      toast.success('Success', { description: 'Rule deleted' });
      loadRules();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete rule';
      toast.error('Error', { description: message });
    }
  };

  const handleToggleRule = async (ruleId: string) => {
    try {
      const { ipAddress, port } = unitIPConfig;
      const response = await messageSchedulerAPI.toggleChannelRule(ipAddress, channelName, ruleId, port);
      await handleApiResponse(response);
      loadRules();
      toast.success('Success', { description: 'Rule toggled' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to toggle rule';
      toast.error('Error', { description: message });
    }
  };

  const handleMoveRule = async (ruleIndex: number, direction: 'up' | 'down') => {
    const newIndex = direction === 'up' ? ruleIndex - 1 : ruleIndex + 1;
    if (newIndex < 0 || newIndex >= rules.length) return;

    try {
      const { ipAddress, port } = unitIPConfig;
      const ruleOrder = rules.map(r => r.id);
      [ruleOrder[ruleIndex], ruleOrder[newIndex]] = [ruleOrder[newIndex], ruleOrder[ruleIndex]];

      const response = await messageSchedulerAPI.reorderChannelRules(
        ipAddress,
        channelName,
        { rule_order: ruleOrder },
        port
      );
      await handleApiResponse(response);
      loadRules();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to reorder rules';
      toast.error('Error', { description: message });
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center space-x-2 py-4">
        <RefreshCw className="w-4 h-4 animate-spin text-slate-500" />
        <p className="text-xs text-slate-500">Loading channel rules...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-3 bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 rounded text-xs text-red-700 dark:text-red-400">
        {error}
      </div>
    );
  }

  return (
    <div className="mt-6 space-y-3 pt-4 border-t border-slate-200 dark:border-slate-700">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
          Channel Rules: {channelName}
        </h3>
        <div className="flex gap-2">
          <Button onClick={loadRules} variant="ghost" size="xs" className="h-6 px-2">
            <RefreshCw className="w-3 h-3" />
          </Button>
          <Button onClick={handleOpenNewRuleDialog} size="xs" className="h-6 px-2 gap-1">
            <Plus className="w-3 h-3" />
            <span className="text-xs">Add Rule</span>
          </Button>
        </div>
      </div>

      {rules.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-slate-400 italic">No rules configured for this channel</p>
      ) : (
        <div className="space-y-2">
          {rules.map((rule, index) => (
            <div
              key={rule.id}
              className={`p-2 rounded border text-xs transition-all ${
                rule.enabled
                  ? 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  : 'bg-slate-100 dark:bg-slate-900 border-slate-300 dark:border-slate-600 opacity-60'
              }`}
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <p className="font-medium text-slate-900 dark:text-slate-100">{rule.name}</p>
                  <p className="text-slate-600 dark:text-slate-400 mt-0.5">
                    {rule.transmission_mode} → {rule.target_comm}
                    {rule.fallback_comm && ` (fallback: ${rule.fallback_comm})`}
                  </p>
                </div>
                <div className="flex items-center gap-1 ml-2">
                  <Button
                    onClick={() => handleToggleRule(rule.id)}
                    variant="ghost"
                    size="xs"
                    className="h-5 w-5 p-0"
                  >
                    <Power className={`w-3 h-3 ${rule.enabled ? 'text-green-600' : 'text-slate-400'}`} />
                  </Button>
                  <Button
                    onClick={() => handleOpenEditDialog(rule)}
                    variant="ghost"
                    size="xs"
                    className="h-5 w-5 p-0"
                  >
                    <Edit className="w-3 h-3" />
                  </Button>
                  <Button
                    onClick={() => handleDeleteRule(rule.id)}
                    variant="ghost"
                    size="xs"
                    className="h-5 w-5 p-0 text-red-600 hover:text-red-700"
                  >
                    <Trash2 className="w-3 h-3" />
                  </Button>
                </div>
              </div>

              {rules.length > 1 && (
                <div className="flex gap-1 mt-1">
                  <Button
                    onClick={() => handleMoveRule(index, 'up')}
                    disabled={index === 0}
                    variant="ghost"
                    size="xs"
                    className="h-5 px-1"
                  >
                    <ChevronUp className="w-3 h-3" />
                  </Button>
                  <Button
                    onClick={() => handleMoveRule(index, 'down')}
                    disabled={index === rules.length - 1}
                    variant="ghost"
                    size="xs"
                    className="h-5 px-1"
                  >
                    <ChevronDown className="w-3 h-3" />
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <ChannelRuleEditDialog
        open={editDialogOpen}
        onOpenChange={setEditDialogOpen}
        channel={channelName}
        rule={selectedRule}
        isNewRule={isNewRule}
        commDevices={availableComms}
        isApplying={isApplying}
        onSave={handleApplyRule}
      />
    </div>
  );
}
