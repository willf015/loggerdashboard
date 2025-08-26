import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Loader2, Wifi, WifiOff, TestTube, Save, RefreshCw } from 'lucide-react';

interface UnitConnectionFormProps {
  onConnectionTest?: (success: boolean) => void;
}

export function UnitConnectionForm({ onConnectionTest }: UnitConnectionFormProps) {
  const [unitIP, setUnitIP] = useState('localhost');
  const [unitPort, setUnitPort] = useState('8000');
  const [testing, setTesting] = useState(false);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [lastTestTime, setLastTestTime] = useState<Date | null>(null);
  const [saving, setSaving] = useState(false);

  // Load current settings on mount
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const response = await fetch('/api/unit-connection');
        if (response.ok) {
          const settings = await response.json();
          setUnitIP(settings.ip);
          setUnitPort(settings.port);
        }
      } catch (error) {
        console.error('Failed to load unit connection settings:', error);
        // Fallback to localStorage
        const savedIP = localStorage.getItem('unitIP') || 'localhost';
        const savedPort = localStorage.getItem('unitPort') || '8000';
        setUnitIP(savedIP);
        setUnitPort(savedPort);
      }
    };

    loadSettings();
  }, []);

  const testConnection = async () => {
    setTesting(true);
    setConnected(null);

    try {
      console.log(`🔄 Testing connection to ${unitIP}:${unitPort}`);
      console.log('📤 Sending test request to backend...');

      // Use the backend test endpoint
      const response = await fetch('/api/unit-connection/test', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ip: unitIP, port: unitPort }),
      });

      console.log(`📥 Received response: ${response.status} ${response.statusText}`);
      console.log('🔍 Response headers:', Object.fromEntries(response.headers.entries()));

      // Try to parse the response - both success and error responses should be JSON
      let result;
      try {
        const responseText = await response.text();
        console.log('📄 Raw response text:', responseText);

        if (responseText.trim()) {
          result = JSON.parse(responseText);
          console.log('📊 Parsed response:', result);
        } else {
          throw new Error('Empty response body');
        }
      } catch (parseError) {
        console.error('❌ JSON parse error:', parseError);
        // If we can't parse JSON, it's likely not our API responding
        throw new Error(`Invalid response from server: ${response.status} ${response.statusText}`);
      }

      // Handle both success (200) and expected error responses (503, 500)
      if (response.ok && result.status === 'success') {
        setConnected(true);
        setLastTestTime(new Date());
        onConnectionTest?.(true);
        console.log('✅ Unit connection successful');
      } else {
        // Handle error responses from server (503 for connection failed, 500 for server errors)
        // The server returns structured JSON errors even for 503
        const errorMessage = result?.message || result?.error || `HTTP ${response.status}: ${response.statusText}`;
        console.log(`⚠️ Unit test failed: ${errorMessage}`);
        setConnected(false);
        onConnectionTest?.(false);
        // Don't throw here for expected failures like 503 - just set the state
        if (response.status === 503) {
          console.log('📋 Expected unit connection failure (unit not reachable)');
        } else {
          throw new Error(errorMessage);
        }
      }
    } catch (error) {
      console.error('❌ Unit connection failed:', error);
      setConnected(false);
      onConnectionTest?.(false);
    } finally {
      setTesting(false);
    }
  };

  const saveSettings = async () => {
    setSaving(true);
    try {
      // Save to backend
      const response = await fetch('/api/unit-connection', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ ip: unitIP, port: unitPort }),
      });

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
        try {
          const errorText = await response.text();
          if (errorText.trim()) {
            const errorData = JSON.parse(errorText);
            errorMessage = errorData.message || errorData.error || errorMessage;
          }
        } catch {
          // If we can't parse the error response, use the default message
        }
        throw new Error(errorMessage);
      }

      // Also save to localStorage as backup
      localStorage.setItem('unitIP', unitIP);
      localStorage.setItem('unitPort', unitPort);

      console.log('✅ Unit connection settings saved');

      // Test connection after saving
      await testConnection();
    } catch (error) {
      console.error('❌ Failed to save settings:', error);
    } finally {
      setSaving(false);
    }
  };

  const getStatusBadge = () => {
    if (testing) {
      return <Badge variant="secondary" className="flex items-center space-x-1">
        <Loader2 className="h-3 w-3 animate-spin" />
        <span>Testing...</span>
      </Badge>;
    }
    
    if (connected === true) {
      return <Badge variant="default" className="flex items-center space-x-1 bg-green-500">
        <Wifi className="h-3 w-3" />
        <span>Connected</span>
      </Badge>;
    }
    
    if (connected === false) {
      return <Badge variant="destructive" className="flex items-center space-x-1">
        <WifiOff className="h-3 w-3" />
        <span>Disconnected</span>
      </Badge>;
    }
    
    return <Badge variant="outline">Unknown</Badge>;
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center space-x-2">
              <Wifi className="h-5 w-5" />
              <span>Unit Connection</span>
            </CardTitle>
            <CardDescription>
              Configure the IP address and port of the unit running the REST API container
            </CardDescription>
          </div>
          {getStatusBadge()}
        </div>
      </CardHeader>
      
      <CardContent className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="unitIP">Unit IP Address</Label>
            <Input
              id="unitIP"
              type="text"
              value={unitIP}
              onChange={(e) => setUnitIP(e.target.value)}
              placeholder="e.g., 192.168.1.100"
              className="font-mono"
            />
          </div>
          
          <div className="space-y-2">
            <Label htmlFor="unitPort">Port</Label>
            <Input
              id="unitPort"
              type="text"
              value={unitPort}
              onChange={(e) => setUnitPort(e.target.value)}
              placeholder="8000"
              className="font-mono"
            />
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <Button
            onClick={testConnection}
            disabled={testing || !unitIP || !unitPort}
            variant="outline"
            size="sm"
          >
            <TestTube className={`h-4 w-4 mr-2 ${testing ? 'animate-spin' : ''}`} />
            Test Connection
          </Button>
          
          <Button
            onClick={saveSettings}
            disabled={saving || !unitIP || !unitPort}
            size="sm"
          >
            <Save className={`h-4 w-4 mr-2 ${saving ? 'animate-spin' : ''}`} />
            Save Settings
          </Button>
        </div>

        {lastTestTime && (
          <div className="text-xs text-muted-foreground">
            Last tested: {lastTestTime.toLocaleString()}
          </div>
        )}

        <div className="space-y-2">
          <Alert>
            <AlertDescription>
              <div className="space-y-2">
                <div className="font-medium">Connection URL:</div>
                <div className="font-mono text-sm bg-muted p-2 rounded">
                  http://{unitIP}:{unitPort}/api/v1/
                </div>
                <div className="text-sm">
                  <strong>To test manually:</strong>
                  <ul className="list-disc list-inside mt-1 space-y-1">
                    <li>Visit <code>http://{unitIP}:{unitPort}/docs</code> to see the API documentation</li>
                    <li>Test tide settings: <code>GET http://{unitIP}:{unitPort}/api/v1/tide/settings</code></li>
                    <li>Test logging settings: <code>GET http://{unitIP}:{unitPort}/api/v1/logging/settings</code></li>
                  </ul>
                </div>
              </div>
            </AlertDescription>
          </Alert>
        </div>
      </CardContent>
    </Card>
  );
}
