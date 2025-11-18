import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card } from '@/components/ui/card';
import {
  Settings as SettingsIcon,
  Moon,
  Sun
} from 'lucide-react';
import { useDarkModeContext } from '@/contexts/DarkModeContext';
import { AppHeader } from '@/components/AppHeader';
import { AppLayout } from '@/components/AppLayout';

export default function Settings() {
  const { isDarkMode, toggleDarkMode } = useDarkModeContext();
  const [activeTab, setActiveTab] = useState('general');
  const [testUnitEnabled, setTestUnitEnabled] = useState(() => {
    const saved = localStorage.getItem('testUnitEnabled');
    return saved ? JSON.parse(saved) : false;
  });

  const handleTestUnitToggle = (checked: boolean) => {
    setTestUnitEnabled(checked);
    localStorage.setItem('testUnitEnabled', JSON.stringify(checked));
  };

  return (
    <AppLayout>
      <div className="bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800 flex-1 flex flex-col">
        <AppHeader
        title="Settings"
        subtitle="Manage your app preferences"
        backTo="/"
        showBack={true}
      />

      {/* Main Content */}
      <div className="max-w-5xl mx-auto px-4 py-4 pt-32 md:pt-20">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-3">
          <TabsList className="grid w-auto grid-cols-1 h-8">
            <TabsTrigger value="general" className="text-xs px-3">
              <SettingsIcon className="w-3 h-3 mr-1" />
              Appearance
            </TabsTrigger>
          </TabsList>

          {/* Appearance Settings Tab */}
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

            {/* Test Unit Toggle */}
            <Card className="p-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm font-medium">Enable Test Unit</Label>
                  <p className="text-xs text-muted-foreground">
                    Creates a demo buoy card under the Buoys section
                  </p>
                </div>
                <Switch checked={testUnitEnabled} onCheckedChange={handleTestUnitToggle} />
              </div>
            </Card>
          </TabsContent>

        </Tabs>
      </div>
    </div>
    </AppLayout>
  );
}
