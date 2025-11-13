import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Settings,
  X,
  Moon,
  Sun
} from 'lucide-react';
import { DashboardConfig } from '@/types/dashboard-config';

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
            <TabsList className="mx-6 mt-4 grid w-auto grid-cols-1">
              <TabsTrigger value="general" className="flex items-center space-x-2">
                <Settings className="w-4 h-4" />
                <span>General</span>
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
