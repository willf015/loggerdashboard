import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import {
  Settings as SettingsIcon,
  Moon,
  Sun,
  Plus,
  Loader2,
  CheckCircle,
  AlertTriangle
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
  const [setupLoading, setSetupLoading] = useState(false);
  const [setupStatus, setSetupStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [setupMessage, setSetupMessage] = useState('');
  const [unitId, setUnitId] = useState('test-unit-1');
  const [ipAddress, setIpAddress] = useState('192.168.153.105');
  const [port, setPort] = useState('8000');

  const handleTestUnitToggle = (checked: boolean) => {
    setTestUnitEnabled(checked);
    localStorage.setItem('testUnitEnabled', JSON.stringify(checked));
  };

  const setupTestUnit = async () => {
    if (!unitId.trim() || !ipAddress.trim() || !port.trim()) {
      setSetupStatus('error');
      setSetupMessage('Please fill in all fields');
      setTimeout(() => setSetupStatus('idle'), 3000);
      return;
    }

    setSetupLoading(true);
    setSetupStatus('idle');

    try {
      const response = await fetch('/api/message-counter/setup-test-unit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          unitId: unitId.trim(),
          ipAddress: ipAddress.trim(),
          port: port.trim(),
        }),
      });

      if (!response.ok) {
        const data = await response.json();
        throw new Error(data.error || 'Failed to setup test unit');
      }

      const data = await response.json();
      setSetupStatus('success');
      setSetupMessage(`Test unit "${unitId}" configured successfully with IP ${ipAddress}:${port}`);
      setTestUnitEnabled(true);
      localStorage.setItem('testUnitEnabled', JSON.stringify(true));
      setTimeout(() => setSetupStatus('idle'), 4000);
    } catch (error) {
      setSetupStatus('error');
      setSetupMessage(error instanceof Error ? error.message : 'Failed to setup test unit');
      setTimeout(() => setSetupStatus('idle'), 3000);
    } finally {
      setSetupLoading(false);
    }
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
          <TabsContent value="general" className="space-y-4">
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

            {/* Test Unit Configuration */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center space-x-2">
                  <Plus className="w-4 h-4" />
                  <span>Test Unit Configuration</span>
                </CardTitle>
                <CardDescription>
                  Configure a test unit to appear in your dashboard
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="unit-id" className="text-sm">Unit ID</Label>
                  <Input
                    id="unit-id"
                    value={unitId}
                    onChange={(e) => setUnitId(e.target.value)}
                    placeholder="e.g., test-unit-1"
                    className="text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="ip-address" className="text-sm">IP Address</Label>
                    <Input
                      id="ip-address"
                      value={ipAddress}
                      onChange={(e) => setIpAddress(e.target.value)}
                      placeholder="192.168.1.1"
                      className="text-sm"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="port" className="text-sm">Port</Label>
                    <Input
                      id="port"
                      value={port}
                      onChange={(e) => setPort(e.target.value)}
                      placeholder="8000"
                      className="text-sm"
                    />
                  </div>
                </div>

                {setupStatus === 'success' && (
                  <Alert className="py-2">
                    <CheckCircle className="h-4 w-4 text-green-600" />
                    <AlertDescription className="text-sm text-green-800 dark:text-green-200">
                      {setupMessage}
                    </AlertDescription>
                  </Alert>
                )}

                {setupStatus === 'error' && (
                  <Alert variant="destructive" className="py-2">
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription className="text-sm">
                      {setupMessage}
                    </AlertDescription>
                  </Alert>
                )}

                <Button
                  onClick={setupTestUnit}
                  disabled={setupLoading}
                  className="w-full"
                >
                  {setupLoading ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Setting up...
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4 mr-2" />
                      Create Test Unit
                    </>
                  )}
                </Button>

                <p className="text-xs text-muted-foreground">
                  This will create a test unit that appears in the dashboard with the specified IP configuration.
                </p>
              </CardContent>
            </Card>

            {/* Legacy Test Unit Toggle */}
            <Card className="p-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm font-medium">Enable Legacy Demo Unit</Label>
                  <p className="text-xs text-muted-foreground">
                    Creates a demo buoy card under the Buoys section (old method)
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
