import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  Settings as SettingsIcon,
  ArrowLeft,
  Moon,
  Sun,
  AlertCircle,
  Users,
  Plus,
  Minus,
  Eye,
  EyeOff,
  Battery,
  MessageSquare,
  Copy,
  Check,
  RefreshCw,
  Lock
} from 'lucide-react';
import { useDarkModeContext } from '@/contexts/DarkModeContext';
import { DashboardConfig, DEFAULT_DASHBOARD_CONFIG, UnitGroupConfig } from '@/types/dashboard-config';
import { ChangePassword } from '@/components/auth/ChangePassword';
import { authenticatedGet, handleApiResponse } from '@/lib/api';

// Helper functions to convert Tailwind classes to actual colors for preview
const getColorFromClass = (className: string): string => {
  const colorMap: { [key: string]: string } = {
    'bg-green-50 dark:bg-green-900/20': '#f0fdf4',
    'bg-green-100 dark:bg-green-900/30': '#dcfce7',
    'bg-blue-50 dark:bg-blue-900/20': '#eff6ff',
    'bg-blue-100 dark:bg-blue-900/30': '#dbeafe',
    'bg-purple-50 dark:bg-purple-900/20': '#faf5ff',
    'bg-purple-100 dark:bg-purple-900/30': '#f3e8ff',
    'bg-red-50 dark:bg-red-900/20': '#fef2f2',
    'bg-red-100 dark:bg-red-900/30': '#fee2e2',
    'bg-orange-50 dark:bg-orange-900/20': '#fff7ed',
    'bg-orange-100 dark:bg-orange-900/30': '#ffedd5',
    'bg-yellow-50 dark:bg-yellow-900/20': '#fefce8',
    'bg-yellow-100 dark:bg-yellow-900/30': '#fef3c7',
    'bg-pink-50 dark:bg-pink-900/20': '#fdf2f8',
    'bg-pink-100 dark:bg-pink-900/30': '#fce7f3',
    'bg-cyan-50 dark:bg-cyan-900/20': '#ecfeff',
    'bg-cyan-100 dark:bg-cyan-900/30': '#cffafe',
    'bg-emerald-50 dark:bg-emerald-900/20': '#ecfdf5',
    'bg-emerald-100 dark:bg-emerald-900/30': '#d1fae5',
    'bg-slate-50 dark:bg-slate-900/20': '#f8fafc',
    'bg-slate-100 dark:bg-slate-900/30': '#f1f5f9',
  };
  return colorMap[className] || '#f8fafc';
};


export default function Settings() {
  const { isDarkMode, toggleDarkMode } = useDarkModeContext();
  const navigate = useNavigate();

  // Get tab from URL parameter
  const urlParams = new URLSearchParams(window.location.search);
  const tabFromUrl = urlParams.get('tab');
  const [activeTab, setActiveTab] = useState(tabFromUrl || 'general');
  const [dashboardConfig, setDashboardConfig] = useState<DashboardConfig>(DEFAULT_DASHBOARD_CONFIG);
  const [logs, setLogs] = useState<any[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [copiedItem, setCopiedItem] = useState<string | null>(null);

  // Helper function to migrate old color configurations to hex
  const migrateColorConfig = (config: DashboardConfig): DashboardConfig => {
    const migratedGroups = config.unitGroups.map(group => ({
      ...group,
      colors: {
        ...group.colors,
        background: typeof group.colors.background === 'string' && group.colors.background.startsWith('#')
          ? group.colors.background
          : group.icon.backgroundColor, // Use icon color as fallback for old configs
        border: group.colors.border.startsWith('#')
          ? group.colors.border
          : group.icon.backgroundColor, // Use icon color as fallback
      }
    }));

    return {
      ...config,
      unitGroups: migratedGroups
    };
  };

  // Load dashboard configuration from localStorage
  useEffect(() => {
    const savedConfig = localStorage.getItem('dashboardConfig');
    if (savedConfig) {
      try {
        const parsedConfig = JSON.parse(savedConfig);
        const baseConfig = {
          ...DEFAULT_DASHBOARD_CONFIG,
          ...parsedConfig,
          unitGroups: parsedConfig.unitGroups || DEFAULT_DASHBOARD_CONFIG.unitGroups,
          globalFadeSettings: {
            ...DEFAULT_DASHBOARD_CONFIG.globalFadeSettings,
            ...parsedConfig.globalFadeSettings
          },
          activityTimeoutConfig: {
            ...DEFAULT_DASHBOARD_CONFIG.activityTimeoutConfig,
            ...parsedConfig.activityTimeoutConfig
          }
        };

        // Migrate colors to hex format
        const migratedConfig = migrateColorConfig(baseConfig);
        setDashboardConfig(migratedConfig);
      } catch (error) {
        console.error('Failed to parse dashboard config from localStorage:', error);
      }
    }
  }, []);

  // Save dashboard configuration to localStorage when it changes
  useEffect(() => {
    localStorage.setItem('dashboardConfig', JSON.stringify(dashboardConfig));
  }, [dashboardConfig]);

  const updateConfig = (updates: Partial<DashboardConfig>) => {
    setDashboardConfig(prev => ({ ...prev, ...updates }));
  };

  const updateUnitGroup = (groupId: string, updates: Partial<UnitGroupConfig>) => {
    const updatedGroups = dashboardConfig.unitGroups.map(group =>
      group.id === groupId ? { ...group, ...updates } : group
    );
    updateConfig({ unitGroups: updatedGroups });
  };

  const addUnitGroup = () => {
    const newGroup: UnitGroupConfig = {
      id: `custom-${Date.now()}`,
      name: 'New Group',
      enabled: true,
      unitPatterns: ['*'],
      colors: {
        background: 'bg-gray-50 dark:bg-gray-900/20',
        border: 'border-gray-200 dark:border-gray-700',
        indicator: 'bg-gray-500',
        text: 'text-slate-600 dark:text-slate-300',
      },
      icon: {
        letter: 'N',
        backgroundColor: '#6b7280',
      },
      fadeColors: {
        startColor: '#6b7280',
        endColor: '#9ca3af',
      },
    };
    updateConfig({ unitGroups: [...dashboardConfig.unitGroups, newGroup] });
  };

  const removeUnitGroup = (groupId: string) => {
    const updatedGroups = dashboardConfig.unitGroups.filter(group => group.id !== groupId);
    updateConfig({ unitGroups: updatedGroups });
  };

  // Fetch logs for Messages tab
  const fetchLogs = async () => {
    setLoadingLogs(true);
    try {
      const response = await authenticatedGet("/api/external-logs", { headers: { 'X-Silent': '1' } });
      const data = await handleApiResponse<any[]>(response);
      setLogs(Array.isArray(data) ? data : []);
    } catch (error) {
      console.error('Failed to fetch logs:', error);
    } finally {
      setLoadingLogs(false);
    }
  };

  // Copy to clipboard functionality
  const copyToClipboard = async (text: string, itemId: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedItem(itemId);
      setTimeout(() => setCopiedItem(null), 2000);
    } catch (error) {
      console.error('Failed to copy to clipboard:', error);
    }
  };

  // Fetch logs when Messages tab becomes active
  useEffect(() => {
    if (activeTab === 'messages' && logs.length === 0) {
      fetchLogs();
    }
  }, [activeTab]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800">
      {/* Header */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm border-b border-slate-200/60 dark:border-slate-700/60 sticky top-0 z-40">
        <div className="max-w-5xl mx-auto px-4 py-3">
          <div className="flex items-center space-x-3">
            <Link to="/">
              <Button variant="ghost" size="sm" className="text-xs">
                <ArrowLeft className="w-3 h-3 mr-1" />
                Back
              </Button>
            </Link>
            <SettingsIcon className="w-5 h-5 text-blue-500" />
            <h1 className="text-lg font-bold text-slate-900 dark:text-slate-100">Settings</h1>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <div className="max-w-5xl mx-auto px-4 py-4">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-3">
          <TabsList className="grid w-auto grid-cols-5 h-8">
            <TabsTrigger value="general" className="text-xs px-3">
              <SettingsIcon className="w-3 h-3 mr-1" />
              General
            </TabsTrigger>
            <TabsTrigger value="security" className="text-xs px-3">
              <Lock className="w-3 h-3 mr-1" />
              Security
            </TabsTrigger>
            <TabsTrigger value="groups" className="text-xs px-3">
              <Users className="w-3 h-3 mr-1" />
              Groups
            </TabsTrigger>
            <TabsTrigger value="battery" className="text-xs px-3">
              <Battery className="w-3 h-3 mr-1" />
              Battery
            </TabsTrigger>
            <TabsTrigger value="messages" className="text-xs px-3">
              <MessageSquare className="w-3 h-3 mr-1" />
              Messages
            </TabsTrigger>
          </TabsList>

          {/* General Settings Tab */}
          <TabsContent value="general" className="space-y-3">
            {/* Night Mode Toggle */}
            <Card className="p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  {isDarkMode ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
                  <div>
                    <Label className="text-sm font-medium">Appearance</Label>
                    <p className="text-xs text-muted-foreground">
                      {isDarkMode ? 'Dark theme' : 'Light theme'}
                    </p>
                  </div>
                </div>
                <Switch checked={isDarkMode} onCheckedChange={toggleDarkMode} />
              </div>
            </Card>

            {/* Unit Fade Timeout */}
            <Card className="p-3">
              <div className="space-y-2">
                <div className="flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4" />
                  <Label className="text-sm font-medium">Activity Timeout</Label>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground">1 min</span>
                  <span className="font-medium">{dashboardConfig.fadeTimeoutMinutes} min</span>
                  <span className="text-muted-foreground">60 min</span>
                </div>
                <input
                  type="range"
                  min="1"
                  max="60"
                  value={dashboardConfig.fadeTimeoutMinutes}
                  onChange={(e) => updateConfig({ fadeTimeoutMinutes: parseInt(e.target.value, 10) })}
                  className="w-full h-1 bg-slate-200 dark:bg-slate-600 rounded-lg appearance-none cursor-pointer"
                />
              </div>
            </Card>

            {/* Logs to Fetch */}
            <Card className="p-3">
              <div className="space-y-2">
                <div className="flex items-center space-x-2">
                  <RefreshCw className="w-4 h-4" />
                  <Label className="text-sm font-medium">Logs to Fetch</Label>
                </div>
                <div className="flex items-center space-x-2">
                  <Input
                    type="number"
                    min={100}
                    max={50000}
                    step={100}
                    value={dashboardConfig.logsConfig?.fetchLimit ?? 2000}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10);
                      if (!isNaN(v)) updateConfig({ logsConfig: { fetchLimit: Math.max(100, Math.min(50000, v)) } });
                    }}
                    className="h-8 w-36"
                  />
                  <span className="text-xs text-muted-foreground">Number of latest logs to process in the dashboard</span>
                </div>
              </div>
            </Card>

            {/* Activity Color Thresholds */}
            <Card className="p-3">
              <div className="space-y-3">
                <div className="flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4" />
                  <Label className="text-sm font-medium">Activity Color Settings</Label>
                </div>
                <p className="text-xs text-muted-foreground">
                  Configure when unit status colors change based on time since last message
                </p>

                {/* Warning Threshold */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-medium text-amber-600 dark:text-amber-400">Yellow Warning After</Label>
                    <span className="text-xs font-medium">{dashboardConfig.activityTimeoutConfig?.yellowThresholdMinutes || 15} min</span>
                  </div>
                  <input
                    type="range"
                    min="5"
                    max="120"
                    value={dashboardConfig.activityTimeoutConfig?.yellowThresholdMinutes || 15}
                    onChange={(e) => updateConfig({
                      activityTimeoutConfig: {
                        ...dashboardConfig.activityTimeoutConfig,
                        yellowThresholdMinutes: parseInt(e.target.value, 10)
                      }
                    })}
                    className="w-full h-1 bg-amber-200 dark:bg-amber-600 rounded-lg appearance-none cursor-pointer"
                  />
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>5 min</span>
                    <span>120 min</span>
                  </div>
                </div>

                {/* Inactive Threshold */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs font-medium text-red-600 dark:text-red-400">Red Inactive After</Label>
                    <span className="text-xs font-medium">{dashboardConfig.activityTimeoutConfig?.redThresholdMinutes || 30} min</span>
                  </div>
                  <input
                    type="range"
                    min="10"
                    max="180"
                    value={dashboardConfig.activityTimeoutConfig?.redThresholdMinutes || 30}
                    onChange={(e) => updateConfig({
                      activityTimeoutConfig: {
                        ...dashboardConfig.activityTimeoutConfig,
                        redThresholdMinutes: parseInt(e.target.value, 10)
                      }
                    })}
                    className="w-full h-1 bg-red-200 dark:bg-red-600 rounded-lg appearance-none cursor-pointer"
                  />
                  <div className="flex justify-between text-xs text-muted-foreground">
                    <span>10 min</span>
                    <span>180 min</span>
                  </div>
                </div>

                {/* Color Preview */}
                <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-700">
                  <div className="flex items-center space-x-3">
                    <div className="flex items-center space-x-1">
                      <div className="w-3 h-3 rounded-full bg-green-500"></div>
                      <span className="text-xs">Active</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <div className="w-3 h-3 rounded-full bg-amber-500"></div>
                      <span className="text-xs">Warning</span>
                    </div>
                    <div className="flex items-center space-x-1">
                      <div className="w-3 h-3 rounded-full bg-red-500"></div>
                      <span className="text-xs">Inactive</span>
                    </div>
                  </div>
                </div>
              </div>
            </Card>

          </TabsContent>

          {/* Security Tab */}
          <TabsContent value="security" className="space-y-3">
            <div>
              <h3 className="text-base font-semibold">Account Security</h3>
              <p className="text-xs text-muted-foreground">Manage your account password and security settings</p>
            </div>

            <div className="flex justify-center">
              <ChangePassword />
            </div>
          </TabsContent>

          {/* Unit Groups Tab */}
          <TabsContent value="groups" className="space-y-3">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="text-base font-semibold">Unit Groups</h3>
                <p className="text-xs text-muted-foreground">Configure unit groupings and colors</p>
              </div>
              <Button onClick={addUnitGroup} size="sm" className="text-xs">
                <Plus className="w-3 h-3 mr-1" />Add
              </Button>
            </div>

            <div className="space-y-2">
              {dashboardConfig.unitGroups.map((group) => (
                <Card key={group.id} className="p-3">
                  <div className="space-y-3">
                    {/* Header */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center space-x-2">
                        <div
                          className="w-6 h-6 rounded flex items-center justify-center text-white font-bold text-xs"
                          style={{ backgroundColor: group.icon.backgroundColor }}
                        >
                          {group.icon.letter}
                        </div>
                        <div>
                          <div className="text-sm font-medium">{group.name}</div>
                          <div className="text-xs text-muted-foreground">{group.unitPatterns.join(', ')}</div>
                        </div>
                      </div>
                      <div className="flex items-center space-x-1">
                        <Button
                          onClick={() => updateUnitGroup(group.id, { enabled: !group.enabled })}
                          variant="ghost"
                          size="sm"
                          className="w-6 h-6 p-0"
                        >
                          {group.enabled ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        </Button>
                        <Button
                          onClick={() => removeUnitGroup(group.id)}
                          variant="ghost"
                          size="sm"
                          className="w-6 h-6 p-0 text-red-600 hover:text-red-700"
                        >
                          <Minus className="w-3 h-3" />
                        </Button>
                      </div>
                    </div>

                    {/* Compact Settings */}
                    <div className="grid grid-cols-2 gap-2 text-xs">
                      <Input
                        value={group.name}
                        onChange={(e) => updateUnitGroup(group.id, { name: e.target.value })}
                        placeholder="Group Name"
                        className="h-7"
                      />
                      <Input
                        value={group.icon.letter}
                        onChange={(e) => updateUnitGroup(group.id, {
                          icon: { ...group.icon, letter: e.target.value.charAt(0).toUpperCase() }
                        })}
                        maxLength={1}
                        placeholder="Icon"
                        className="h-7"
                      />
                    </div>

                    <Input
                      value={group.unitPatterns.join(', ')}
                      onChange={(e) => updateUnitGroup(group.id, {
                        unitPatterns: e.target.value.split(',').map(p => p.trim()).filter(Boolean)
                      })}
                      placeholder="Unit patterns (e.g., 1-*, 2-01)"
                      className="h-7 text-xs"
                    />

                    {/* Compact Color Controls */}
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium">Colors:</span>
                      <div className="flex items-center space-x-2">
                        {/* Background Color */}
                        <div className="flex items-center space-x-1">
                          <span className="text-xs text-muted-foreground">BG</span>
                          <input
                            type="color"
                            value={typeof group.colors.background === 'string' && group.colors.background.startsWith('#')
                              ? group.colors.background
                              : group.icon.backgroundColor}
                            onChange={(e) => updateUnitGroup(group.id, {
                              colors: { ...group.colors, background: e.target.value },
                              fadeColors: { ...group.fadeColors, startColor: e.target.value }
                            })}
                            className="w-6 h-6 rounded border cursor-pointer"
                          />
                        </div>

                        {/* Border Color */}
                        <div className="flex items-center space-x-1">
                          <span className="text-xs text-muted-foreground">Border</span>
                          <input
                            type="color"
                            value={group.colors.border.startsWith('#') ? group.colors.border : '#6b7280'}
                            onChange={(e) => updateUnitGroup(group.id, {
                              colors: { ...group.colors, border: e.target.value }
                            })}
                            className="w-6 h-6 rounded border cursor-pointer"
                          />
                        </div>

                        {/* Icon Color */}
                        <div className="flex items-center space-x-1">
                          <span className="text-xs text-muted-foreground">Icon</span>
                          <input
                            type="color"
                            value={group.icon.backgroundColor}
                            onChange={(e) => updateUnitGroup(group.id, {
                              icon: { ...group.icon, backgroundColor: e.target.value }
                            })}
                            className="w-6 h-6 rounded border cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Color Preview */}
                    <div className="mt-3 p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                      <span className="text-xs font-medium mb-2 block">Preview:</span>
                      <div
                        className="relative overflow-hidden rounded-xl border backdrop-blur-sm h-16 w-32"
                        style={{
                          background: `linear-gradient(135deg, ${
                            typeof group.colors.background === 'string' && group.colors.background.startsWith('#')
                              ? group.colors.background + '35'
                              : group.icon.backgroundColor + '35'
                          } 0%, ${
                            typeof group.colors.background === 'string' && group.colors.background.startsWith('#')
                              ? group.colors.background + '20'
                              : group.icon.backgroundColor + '20'
                          } 50%, ${
                            typeof group.colors.background === 'string' && group.colors.background.startsWith('#')
                              ? group.colors.background + '10'
                              : group.icon.backgroundColor + '10'
                          } 100%)`,
                          borderColor: (group.colors.border.startsWith('#') ? group.colors.border : group.icon.backgroundColor) + '60'
                        }}
                      >
                        <div className="absolute top-0 left-0 right-0 h-0.5 bg-green-500"></div>
                        <div className="p-2">
                          <div className="text-xs font-bold text-slate-900 dark:text-slate-100">
                            {group.unitPatterns[0].replace('*', '01')}
                          </div>
                          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            Sample Unit
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* Battery Configuration Tab */}
          <TabsContent value="battery" className="space-y-6">
            <div>
              <h3 className="text-lg font-semibold">Battery Percentage Configuration</h3>
              <p className="text-sm text-muted-foreground">
                Configure voltage ranges for battery percentage calculation (applies to buoys)
              </p>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Battery className="w-5 h-5" />
                  <span>Battery Calculation Settings</span>
                </CardTitle>
                <CardDescription>
                  Enable and configure battery percentage calculation based on voltage readings
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Enable/Disable Battery Calculation */}
                <div className="flex items-center justify-between">
                  <div>
                    <Label className="font-medium">Enable Battery Percentage Display</Label>
                    <p className="text-sm text-muted-foreground">
                      Show battery percentage based on voltage readings for buoys
                    </p>
                  </div>
                  <Switch
                    checked={dashboardConfig.batteryConfig.enabled}
                    onCheckedChange={(checked) => updateConfig({
                      batteryConfig: {
                        ...dashboardConfig.batteryConfig,
                        enabled: checked
                      }
                    })}
                  />
                </div>

                {/* Voltage Range Configuration */}
                {dashboardConfig.batteryConfig.enabled && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {/* 100% Range */}
                      <div className="space-y-2 p-4 bg-green-50 dark:bg-green-900/20 rounded-lg border border-green-200 dark:border-green-700">
                        <Label className="text-sm font-medium text-green-800 dark:text-green-200">100% (Full)</Label>
                        <div className="space-y-2">
                          <div className="flex space-x-2">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="20"
                              value={dashboardConfig.batteryConfig.voltageRanges.full.min}
                              onChange={(e) => {
                                const value = parseFloat(e.target.value);
                                if (!isNaN(value)) {
                                  updateConfig({
                                    batteryConfig: {
                                      ...dashboardConfig.batteryConfig,
                                      voltageRanges: {
                                        ...dashboardConfig.batteryConfig.voltageRanges,
                                        full: { ...dashboardConfig.batteryConfig.voltageRanges.full, min: value }
                                      }
                                    }
                                  });
                                }
                              }}
                              className="flex-1 px-2 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded"
                              placeholder="Min"
                            />
                            <span className="text-xs self-center">-</span>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="20"
                              value={dashboardConfig.batteryConfig.voltageRanges.full.max}
                              onChange={(e) => {
                                const value = parseFloat(e.target.value);
                                if (!isNaN(value)) {
                                  updateConfig({
                                    batteryConfig: {
                                      ...dashboardConfig.batteryConfig,
                                      voltageRanges: {
                                        ...dashboardConfig.batteryConfig.voltageRanges,
                                        full: { ...dashboardConfig.batteryConfig.voltageRanges.full, max: value }
                                      }
                                    }
                                  });
                                }
                              }}
                              className="flex-1 px-2 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded"
                              placeholder="Max"
                            />
                            <span className="text-xs self-center">V</span>
                          </div>
                        </div>
                      </div>

                      {/* 75% Range */}
                      <div className="space-y-2 p-4 bg-yellow-50 dark:bg-yellow-900/20 rounded-lg border border-yellow-200 dark:border-yellow-700">
                        <Label className="text-sm font-medium text-yellow-800 dark:text-yellow-200">~75%</Label>
                        <div className="space-y-2">
                          <div className="flex space-x-2">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="20"
                              value={dashboardConfig.batteryConfig.voltageRanges.high.min}
                              onChange={(e) => {
                                const value = parseFloat(e.target.value);
                                if (!isNaN(value)) {
                                  updateConfig({
                                    batteryConfig: {
                                      ...dashboardConfig.batteryConfig,
                                      voltageRanges: {
                                        ...dashboardConfig.batteryConfig.voltageRanges,
                                        high: { ...dashboardConfig.batteryConfig.voltageRanges.high, min: value }
                                      }
                                    }
                                  });
                                }
                              }}
                              className="flex-1 px-2 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded"
                              placeholder="Min"
                            />
                            <span className="text-xs self-center">-</span>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="20"
                              value={dashboardConfig.batteryConfig.voltageRanges.high.max}
                              onChange={(e) => {
                                const value = parseFloat(e.target.value);
                                if (!isNaN(value)) {
                                  updateConfig({
                                    batteryConfig: {
                                      ...dashboardConfig.batteryConfig,
                                      voltageRanges: {
                                        ...dashboardConfig.batteryConfig.voltageRanges,
                                        high: { ...dashboardConfig.batteryConfig.voltageRanges.high, max: value }
                                      }
                                    }
                                  });
                                }
                              }}
                              className="flex-1 px-2 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded"
                              placeholder="Max"
                            />
                            <span className="text-xs self-center">V</span>
                          </div>
                        </div>
                      </div>

                      {/* 50% Range */}
                      <div className="space-y-2 p-4 bg-orange-50 dark:bg-orange-900/20 rounded-lg border border-orange-200 dark:border-orange-700">
                        <Label className="text-sm font-medium text-orange-800 dark:text-orange-200">~50%</Label>
                        <div className="space-y-2">
                          <div className="flex space-x-2">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="20"
                              value={dashboardConfig.batteryConfig.voltageRanges.medium.min}
                              onChange={(e) => {
                                const value = parseFloat(e.target.value);
                                if (!isNaN(value)) {
                                  updateConfig({
                                    batteryConfig: {
                                      ...dashboardConfig.batteryConfig,
                                      voltageRanges: {
                                        ...dashboardConfig.batteryConfig.voltageRanges,
                                        medium: { ...dashboardConfig.batteryConfig.voltageRanges.medium, min: value }
                                      }
                                    }
                                  });
                                }
                              }}
                              className="flex-1 px-2 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded"
                              placeholder="Min"
                            />
                            <span className="text-xs self-center">-</span>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="20"
                              value={dashboardConfig.batteryConfig.voltageRanges.medium.max}
                              onChange={(e) => {
                                const value = parseFloat(e.target.value);
                                if (!isNaN(value)) {
                                  updateConfig({
                                    batteryConfig: {
                                      ...dashboardConfig.batteryConfig,
                                      voltageRanges: {
                                        ...dashboardConfig.batteryConfig.voltageRanges,
                                        medium: { ...dashboardConfig.batteryConfig.voltageRanges.medium, max: value }
                                      }
                                    }
                                  });
                                }
                              }}
                              className="flex-1 px-2 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded"
                              placeholder="Max"
                            />
                            <span className="text-xs self-center">V</span>
                          </div>
                        </div>
                      </div>

                      {/* 25% Range */}
                      <div className="space-y-2 p-4 bg-red-50 dark:bg-red-900/20 rounded-lg border border-red-200 dark:border-red-700">
                        <Label className="text-sm font-medium text-red-800 dark:text-red-200">~25%</Label>
                        <div className="space-y-2">
                          <div className="flex space-x-2">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="20"
                              value={dashboardConfig.batteryConfig.voltageRanges.low.min}
                              onChange={(e) => {
                                const value = parseFloat(e.target.value);
                                if (!isNaN(value)) {
                                  updateConfig({
                                    batteryConfig: {
                                      ...dashboardConfig.batteryConfig,
                                      voltageRanges: {
                                        ...dashboardConfig.batteryConfig.voltageRanges,
                                        low: { ...dashboardConfig.batteryConfig.voltageRanges.low, min: value }
                                      }
                                    }
                                  });
                                }
                              }}
                              className="flex-1 px-2 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded"
                              placeholder="Min"
                            />
                            <span className="text-xs self-center">-</span>
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="20"
                              value={dashboardConfig.batteryConfig.voltageRanges.low.max}
                              onChange={(e) => {
                                const value = parseFloat(e.target.value);
                                if (!isNaN(value)) {
                                  updateConfig({
                                    batteryConfig: {
                                      ...dashboardConfig.batteryConfig,
                                      voltageRanges: {
                                        ...dashboardConfig.batteryConfig.voltageRanges,
                                        low: { ...dashboardConfig.batteryConfig.voltageRanges.low, max: value }
                                      }
                                    }
                                  });
                                }
                              }}
                              className="flex-1 px-2 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded"
                              placeholder="Max"
                            />
                            <span className="text-xs self-center">V</span>
                          </div>
                        </div>
                      </div>

                      {/* 0% (Critical) Range */}
                      <div className="space-y-2 p-4 bg-slate-50 dark:bg-slate-900/20 rounded-lg border border-slate-200 dark:border-slate-700">
                        <Label className="text-sm font-medium text-slate-800 dark:text-slate-200">0% (Drained)</Label>
                        <div className="space-y-2">
                          <div className="flex space-x-2">
                            <input
                              type="number"
                              step="0.1"
                              min="0"
                              max="20"
                              value={dashboardConfig.batteryConfig.voltageRanges.critical.max}
                              onChange={(e) => {
                                const value = parseFloat(e.target.value);
                                if (!isNaN(value)) {
                                  updateConfig({
                                    batteryConfig: {
                                      ...dashboardConfig.batteryConfig,
                                      voltageRanges: {
                                        ...dashboardConfig.batteryConfig.voltageRanges,
                                        critical: { ...dashboardConfig.batteryConfig.voltageRanges.critical, max: value }
                                      }
                                    }
                                  });
                                }
                              }}
                              className="flex-1 px-2 py-1 text-xs bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded"
                              placeholder="Max"
                            />
                            <span className="text-xs self-center">V or lower</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="mt-4 p-3 bg-blue-50 dark:bg-blue-900/20 rounded border border-blue-200 dark:border-blue-700">
                      <p className="text-sm text-blue-800 dark:text-blue-200">
                        <strong>Note:</strong> These voltage ranges apply to buoy battery voltage readings.
                        The system will automatically calculate battery percentage based on these ranges and display it in the voltage tab.
                      </p>
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Messages Tab */}
          <TabsContent value="messages" className="space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-semibold">Message Structures</h3>
                <p className="text-sm text-muted-foreground">
                  View raw message structures to understand data format and select fields for visualization
                </p>
              </div>
              <Button onClick={fetchLogs} disabled={loadingLogs} size="sm">
                {loadingLogs ? (
                  <>
                    <RefreshCw className="w-3 h-3 mr-1 animate-spin" />
                    Loading...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3 h-3 mr-1" />
                    Refresh
                  </>
                )}
              </Button>
            </div>

            {loadingLogs ? (
              <div className="text-center py-8">
                <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-500" />
                <p className="text-sm text-muted-foreground">Loading messages...</p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Group messages by type */}
                {Object.entries(
                  logs.reduce((acc, log) => {
                    const messageType = log.msg?.type_ || 'Unknown';
                    if (!acc[messageType]) {
                      acc[messageType] = [];
                    }
                    acc[messageType].push(log);
                    return acc;
                  }, {} as Record<string, any[]>)
                ).map(([messageType, messagesOfType]) => (
                  <Card key={messageType}>
                    <CardHeader>
                      <CardTitle className="flex items-center justify-between">
                        <div className="flex items-center space-x-2">
                          <MessageSquare className="w-5 h-5" />
                          <span>{messageType}</span>
                          <Badge variant="secondary">{messagesOfType.length} messages</Badge>
                        </div>
                      </CardTitle>
                      <CardDescription>
                        {messageType === 'GpsMessage' && 'GPS location and positioning data'}
                        {messageType === 'VoltageMessage' && 'Battery and power system readings'}
                        {messageType === 'RxLiveStatusMessage' && 'Sensor detection and status data'}
                        {messageType === 'SystemMessage' && 'System status and operational messages'}
                        {!['GpsMessage', 'VoltageMessage', 'RxLiveStatusMessage', 'SystemMessage'].includes(messageType) &&
                          'Custom or unknown message type'}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="space-y-3">
                        {/* Show latest example */}
                        {messagesOfType.length > 0 && (
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <h4 className="text-sm font-medium">Latest Example:</h4>
                              <Button
                                onClick={() => copyToClipboard(
                                  JSON.stringify(messagesOfType[0], null, 2),
                                  `${messageType}-latest`
                                )}
                                variant="outline"
                                size="sm"
                                className="text-xs"
                              >
                                {copiedItem === `${messageType}-latest` ? (
                                  <Check className="w-3 h-3 mr-1" />
                                ) : (
                                  <Copy className="w-3 h-3 mr-1" />
                                )}
                                Copy JSON
                              </Button>
                            </div>
                            <div className="bg-slate-50 dark:bg-slate-800 rounded-lg p-3">
                              <pre className="text-xs overflow-x-auto whitespace-pre-wrap">
                                {JSON.stringify(messagesOfType[0], null, 2)}
                              </pre>
                            </div>
                          </div>
                        )}

                        {/* Show message structure summary */}
                        {messagesOfType.length > 0 && messagesOfType[0].msg && (
                          <div>
                            <h4 className="text-sm font-medium mb-2">Available Fields:</h4>
                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2">
                              {Object.entries(messagesOfType[0].msg).map(([field, value]) => (
                                <div key={field} className="bg-blue-50 dark:bg-blue-900/20 rounded px-2 py-1">
                                  <div className="text-xs font-medium text-blue-800 dark:text-blue-200">
                                    {field}
                                  </div>
                                  <div className="text-xs text-blue-600 dark:text-blue-300">
                                    {typeof value} {field.includes('count') && '(count)'}
                                    {field.includes('voltage') && '(V)'}
                                    {(field.includes('latitude') || field.includes('longitude')) && '(°)'}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Show units that send this message type */}
                        <div>
                          <h4 className="text-sm font-medium mb-2">Units sending this message:</h4>
                          <div className="flex flex-wrap gap-1">
                            {[...new Set(messagesOfType.map(msg => msg.origin?.id).filter(Boolean))]
                              .sort()
                              .map(unitId => (
                                <Badge key={unitId} variant="outline" className="text-xs">
                                  {unitId}
                                </Badge>
                              ))}
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}

                {logs.length === 0 && (
                  <Card>
                    <CardContent className="text-center py-8">
                      <MessageSquare className="w-12 h-12 mx-auto mb-4 text-slate-400" />
                      <h3 className="text-lg font-medium mb-2">No Messages Found</h3>
                      <p className="text-sm text-muted-foreground mb-4">
                        No log messages are currently available. This could mean:
                      </p>
                      <ul className="text-sm text-muted-foreground text-left space-y-1 max-w-md mx-auto">
                        <li>• The external log server is not running</li>
                        <li>• No units have sent messages recently</li>
                        <li>• There may be a connection issue</li>
                      </ul>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
