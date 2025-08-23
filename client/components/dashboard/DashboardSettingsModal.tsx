import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { 
  Settings, 
  X, 
  Moon, 
  Sun, 
  AlertCircle, 
  Palette, 
  Users, 
  Plus,
  Minus,
  Eye,
  EyeOff
} from 'lucide-react';
import { DashboardConfig, UnitGroupConfig } from '@/types/dashboard-config';

interface DashboardSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: DashboardConfig;
  onConfigChange: (config: DashboardConfig) => void;
  isDarkMode: boolean;
  toggleDarkMode: () => void;
}

export function DashboardSettingsModal({ 
  isOpen, 
  onClose, 
  config, 
  onConfigChange, 
  isDarkMode, 
  toggleDarkMode 
}: DashboardSettingsModalProps) {
  const [activeTab, setActiveTab] = useState('general');

  if (!isOpen) return null;

  const updateConfig = (updates: Partial<DashboardConfig>) => {
    onConfigChange({ ...config, ...updates });
  };

  const updateUnitGroup = (groupId: string, updates: Partial<UnitGroupConfig>) => {
    const updatedGroups = config.unitGroups.map(group =>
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
    updateConfig({ unitGroups: [...config.unitGroups, newGroup] });
  };

  const removeUnitGroup = (groupId: string) => {
    const updatedGroups = config.unitGroups.filter(group => group.id !== groupId);
    updateConfig({ unitGroups: updatedGroups });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-600 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <Settings className="w-6 h-6 text-blue-500" />
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">Dashboard Settings</h2>
          </div>
          <Button
            onClick={onClose}
            variant="ghost"
            size="sm"
            className="text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Modal Content */}
        <div className="flex-1 overflow-hidden">
          <Tabs value={activeTab} onValueChange={setActiveTab} className="h-full flex flex-col">
            <TabsList className="mx-6 mt-4 grid w-auto grid-cols-3">
              <TabsTrigger value="general" className="flex items-center space-x-2">
                <Settings className="w-4 h-4" />
                <span>General</span>
              </TabsTrigger>
              <TabsTrigger value="groups" className="flex items-center space-x-2">
                <Users className="w-4 h-4" />
                <span>Unit Groups</span>
              </TabsTrigger>
              <TabsTrigger value="colors" className="flex items-center space-x-2">
                <Palette className="w-4 h-4" />
                <span>Colors & Fade</span>
              </TabsTrigger>
            </TabsList>

            <div className="flex-1 overflow-y-auto p-6">
              {/* General Settings Tab */}
              <TabsContent value="general" className="space-y-6 mt-0">
                {/* Night Mode Toggle */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center space-x-2">
                      {isDarkMode ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
                      <span>Appearance</span>
                    </CardTitle>
                    <CardDescription>
                      Configure the visual appearance of the dashboard
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center justify-between">
                      <div>
                        <Label className="font-medium">
                          {isDarkMode ? 'Night Mode' : 'Day Mode'}
                        </Label>
                        <p className="text-sm text-muted-foreground">
                          {isDarkMode 
                            ? 'Dark theme is enabled for reduced eye strain'
                            : 'Light theme is enabled for better visibility'
                          }
                        </p>
                      </div>
                      <Switch checked={isDarkMode} onCheckedChange={toggleDarkMode} />
                    </div>
                  </CardContent>
                </Card>

                {/* Unit Fade Timeout */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center space-x-2">
                      <AlertCircle className="w-5 h-5" />
                      <span>Unit Activity Timeout</span>
                    </CardTitle>
                    <CardDescription>
                      Configure when units should start fading to indicate inactivity
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="text-muted-foreground">1 min</span>
                        <span className="font-medium">{config.fadeTimeoutMinutes} minutes</span>
                        <span className="text-muted-foreground">60 min</span>
                      </div>
                      <input
                        type="range"
                        min="1"
                        max="60"
                        value={config.fadeTimeoutMinutes}
                        onChange={(e) => updateConfig({ fadeTimeoutMinutes: parseInt(e.target.value, 10) })}
                        className="w-full h-2 bg-slate-200 dark:bg-slate-600 rounded-lg appearance-none cursor-pointer slider"
                      />
                      <p className="text-xs text-muted-foreground">
                        Units will start fading after {config.fadeTimeoutMinutes} minutes of inactivity
                      </p>
                    </div>
                  </CardContent>
                </Card>

                {/* Global Fade Settings */}
                <Card>
                  <CardHeader>
                    <CardTitle>Fade Animation Settings</CardTitle>
                    <CardDescription>
                      Configure how units fade when they become inactive
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label>Start Opacity</Label>
                        <input
                          type="range"
                          min="0.1"
                          max="1"
                          step="0.1"
                          value={config.globalFadeSettings.startOpacity}
                          onChange={(e) => updateConfig({
                            globalFadeSettings: {
                              ...config.globalFadeSettings,
                              startOpacity: parseFloat(e.target.value)
                            }
                          })}
                          className="w-full"
                        />
                        <p className="text-xs text-muted-foreground">{Math.round(config.globalFadeSettings.startOpacity * 100)}%</p>
                      </div>
                      <div className="space-y-2">
                        <Label>End Opacity</Label>
                        <input
                          type="range"
                          min="0.1"
                          max="1"
                          step="0.1"
                          value={config.globalFadeSettings.endOpacity}
                          onChange={(e) => updateConfig({
                            globalFadeSettings: {
                              ...config.globalFadeSettings,
                              endOpacity: parseFloat(e.target.value)
                            }
                          })}
                          className="w-full"
                        />
                        <p className="text-xs text-muted-foreground">{Math.round(config.globalFadeSettings.endOpacity * 100)}%</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between">
                      <div>
                        <Label>Use Grayscale Effect</Label>
                        <p className="text-sm text-muted-foreground">Apply grayscale filter when fading</p>
                      </div>
                      <Switch 
                        checked={config.globalFadeSettings.useGrayscale}
                        onCheckedChange={(checked) => updateConfig({
                          globalFadeSettings: {
                            ...config.globalFadeSettings,
                            useGrayscale: checked
                          }
                        })}
                      />
                    </div>
                  </CardContent>
                </Card>
              </TabsContent>

              {/* Unit Groups Tab */}
              <TabsContent value="groups" className="space-y-6 mt-0">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold">Unit Groups</h3>
                    <p className="text-sm text-muted-foreground">
                      Configure how units are grouped and displayed on the dashboard
                    </p>
                  </div>
                  <Button onClick={addUnitGroup} size="sm" className="flex items-center space-x-2">
                    <Plus className="w-4 h-4" />
                    <span>Add Group</span>
                  </Button>
                </div>

                <div className="space-y-4">
                  {config.unitGroups.map((group) => (
                    <Card key={group.id}>
                      <CardHeader className="pb-4">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center space-x-3">
                            <div 
                              className="w-8 h-8 rounded-lg flex items-center justify-center text-white font-bold text-sm"
                              style={{ backgroundColor: group.icon.backgroundColor }}
                            >
                              {group.icon.letter}
                            </div>
                            <div>
                              <CardTitle className="text-base">{group.name}</CardTitle>
                              <CardDescription>
                                Patterns: {group.unitPatterns.join(', ')}
                              </CardDescription>
                            </div>
                          </div>
                          <div className="flex items-center space-x-2">
                            <Button
                              onClick={() => updateUnitGroup(group.id, { enabled: !group.enabled })}
                              variant="ghost"
                              size="sm"
                            >
                              {group.enabled ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                            </Button>
                            <Button
                              onClick={() => removeUnitGroup(group.id)}
                              variant="ghost"
                              size="sm"
                              className="text-red-600 hover:text-red-700"
                            >
                              <Minus className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      </CardHeader>
                      <CardContent className="space-y-4">
                        <div className="grid grid-cols-2 gap-4">
                          <div className="space-y-2">
                            <Label>Group Name</Label>
                            <Input
                              value={group.name}
                              onChange={(e) => updateUnitGroup(group.id, { name: e.target.value })}
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Icon Letter</Label>
                            <Input
                              value={group.icon.letter}
                              onChange={(e) => updateUnitGroup(group.id, {
                                icon: { ...group.icon, letter: e.target.value.charAt(0).toUpperCase() }
                              })}
                              maxLength={1}
                            />
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Label>Unit Patterns (comma-separated)</Label>
                          <Input
                            value={group.unitPatterns.join(', ')}
                            onChange={(e) => updateUnitGroup(group.id, {
                              unitPatterns: e.target.value.split(',').map(p => p.trim()).filter(Boolean)
                            })}
                            placeholder="e.g., 1-*, 2-01, 3-*"
                          />
                          <p className="text-xs text-muted-foreground">
                            Use * as wildcard (e.g., "1-*" matches all units starting with "1-")
                          </p>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </TabsContent>

              {/* Colors & Fade Tab */}
              <TabsContent value="colors" className="space-y-6 mt-0">
                <div>
                  <h3 className="text-lg font-semibold">Colors & Fade Configuration</h3>
                  <p className="text-sm text-muted-foreground">
                    Customize colors and fade gradients for each unit group
                  </p>
                </div>

                <div className="space-y-6">
                  {config.unitGroups.map((group) => (
                    <Card key={group.id}>
                      <CardHeader>
                        <CardTitle className="flex items-center space-x-3">
                          <div 
                            className="w-6 h-6 rounded flex items-center justify-center text-white font-bold text-xs"
                            style={{ backgroundColor: group.icon.backgroundColor }}
                          >
                            {group.icon.letter}
                          </div>
                          <span>{group.name}</span>
                          {!group.enabled && <Badge variant="secondary">Disabled</Badge>}
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="space-y-6">
                        {/* Icon Colors */}
                        <div className="space-y-3">
                          <Label className="font-medium">Icon Color</Label>
                          <div className="flex items-center space-x-3">
                            <input
                              type="color"
                              value={group.icon.backgroundColor}
                              onChange={(e) => updateUnitGroup(group.id, {
                                icon: { ...group.icon, backgroundColor: e.target.value }
                              })}
                              className="w-12 h-8 rounded border border-slate-300 dark:border-slate-600"
                            />
                            <Input
                              value={group.icon.backgroundColor}
                              onChange={(e) => updateUnitGroup(group.id, {
                                icon: { ...group.icon, backgroundColor: e.target.value }
                              })}
                              className="font-mono text-sm w-24"
                            />
                          </div>
                        </div>

                        {/* Fade Colors */}
                        <div className="space-y-3">
                          <Label className="font-medium">Fade Gradient</Label>
                          <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-2">
                              <Label className="text-sm">Start Color (Active)</Label>
                              <div className="flex items-center space-x-2">
                                <input
                                  type="color"
                                  value={group.fadeColors.startColor}
                                  onChange={(e) => updateUnitGroup(group.id, {
                                    fadeColors: { ...group.fadeColors, startColor: e.target.value }
                                  })}
                                  className="w-8 h-8 rounded border border-slate-300 dark:border-slate-600"
                                />
                                <Input
                                  value={group.fadeColors.startColor}
                                  onChange={(e) => updateUnitGroup(group.id, {
                                    fadeColors: { ...group.fadeColors, startColor: e.target.value }
                                  })}
                                  className="font-mono text-xs"
                                />
                              </div>
                            </div>
                            <div className="space-y-2">
                              <Label className="text-sm">End Color (Inactive)</Label>
                              <div className="flex items-center space-x-2">
                                <input
                                  type="color"
                                  value={group.fadeColors.endColor}
                                  onChange={(e) => updateUnitGroup(group.id, {
                                    fadeColors: { ...group.fadeColors, endColor: e.target.value }
                                  })}
                                  className="w-8 h-8 rounded border border-slate-300 dark:border-slate-600"
                                />
                                <Input
                                  value={group.fadeColors.endColor}
                                  onChange={(e) => updateUnitGroup(group.id, {
                                    fadeColors: { ...group.fadeColors, endColor: e.target.value }
                                  })}
                                  className="font-mono text-xs"
                                />
                              </div>
                            </div>
                          </div>
                          {/* Gradient Preview */}
                          <div className="h-4 rounded border border-slate-300 dark:border-slate-600 overflow-hidden">
                            <div 
                              className="h-full w-full"
                              style={{
                                background: `linear-gradient(to right, ${group.fadeColors.startColor} 0%, ${group.fadeColors.endColor} 100%)`
                              }}
                            />
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              </TabsContent>
            </div>
          </Tabs>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-700 flex justify-end space-x-3">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={onClose} className="bg-blue-600 hover:bg-blue-700 text-white">
            Apply Settings
          </Button>
        </div>
      </div>
    </div>
  );
}
