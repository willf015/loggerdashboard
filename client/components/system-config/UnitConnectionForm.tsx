import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Loader2, Wifi, WifiOff, Save, RefreshCw, ExternalLink } from 'lucide-react';
import { authenticatedGet, authenticatedPost, handleApiResponse } from '@/lib/api';

interface UnitConnectionFormProps {
  onConnectionTest?: (success: boolean) => void;
  presetIP?: string;
  presetPort?: string;
}

export function UnitConnectionForm({ onConnectionTest, presetIP, presetPort }: UnitConnectionFormProps) {
  const [unitIP, setUnitIP] = useState(presetIP || '10.10.0.x');
  const [unitPort, setUnitPort] = useState(presetPort || '8000');
  const [testing, setTesting] = useState(false);
  const [connected, setConnected] = useState<boolean | null>(null);
  const [lastTestTime, setLastTestTime] = useState<Date | null>(null);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<'server' | 'client'>(() => (localStorage.getItem('unitConnectionMode') as 'server' | 'client') || 'server');

  // Load current settings on mount
  useEffect(() => {
    const loadSettings = async () => {
      try {
        const response = await authenticatedGet('/api/unit-connection');
        const settings = await handleApiResponse(response);
        // Prefer preset, then non-localhost server-configured IP, otherwise use saved local value or default
        const savedIP = localStorage.getItem('unitIP');
        const savedPort = localStorage.getItem('unitPort');
        const ipToUse = presetIP || ((settings?.ip && settings.ip !== 'localhost') ? settings.ip : (savedIP || '10.10.0.x'));
        const portToUse = presetPort || ((settings?.port && settings.port !== '8000') ? settings.port : (savedPort || '8000'));
        setUnitIP(ipToUse);
        setUnitPort(portToUse);
        const savedMode = (localStorage.getItem('unitConnectionMode') as 'server' | 'client') || 'server';
        setMode(savedMode);
      } catch (error) {
        console.error('Failed to load unit connection settings:', error);
        // Fallback to localStorage or default
        const savedIP = localStorage.getItem('unitIP') || '10.10.0.x';
        const savedPort = localStorage.getItem('unitPort') || '8000';
        const ipToUse = presetIP || savedIP;
        const portToUse = presetPort || savedPort;
        setUnitIP(ipToUse);
        setUnitPort(portToUse);
      }
    };

    loadSettings();
  }, [presetIP, presetPort]);

  const testConnection = async () => {
    setTesting(true);
    setConnected(null);

    try {
      console.log(`🔄 Testing connection to ${unitIP}:${unitPort}`);
      if (mode === 'client') {
        // Client-direct connectivity: use no-cors so CORS/PNA doesn't block reachability test
        const base = `http://${unitIP}:${unitPort}`.replace(/\/$/, '');
        const ctrl = new AbortController();
        const to = window.setTimeout(() => ctrl.abort(), 6000);
        try {
          await fetch(`${base}/api/v1/tide/settings`, { mode: 'no-cors', credentials: 'omit', signal: ctrl.signal });
          setConnected(true);
          setLastTestTime(new Date());
          onConnectionTest?.(true);
          window.clearTimeout(to);
          return;
        } catch {}
        try {
          await fetch(`${base}/docs`, { mode: 'no-cors', credentials: 'omit' });
          setConnected(true);
          setLastTestTime(new Date());
          onConnectionTest?.(true);
          return;
        } catch {}
        setConnected(false);
        onConnectionTest?.(false);
        throw new Error('Client-direct test failed');
      } else {
        console.log('📤 Sending test request to backend...');
        // Use the backend test endpoint
        const response = await authenticatedPost('/api/unit-connection/test', { ip: unitIP, port: unitPort });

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
      // Save to backend (even in client mode, so server has a copy when available)
      try {
        const response = await authenticatedPost('/api/unit-connection', { ip: unitIP, port: unitPort });
        await handleApiResponse(response);
      } catch (e) {
        console.warn('Backend unit-connection save failed (will rely on client-direct)', e);
      }

      // Also save to localStorage as backup and for client-direct mode
      localStorage.setItem('unitIP', unitIP);
      localStorage.setItem('unitPort', unitPort);
      localStorage.setItem('unitConnectionMode', mode);
      try { window.dispatchEvent(new CustomEvent('unit-connection-mode-changed')); } catch {}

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
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <Label htmlFor="unitIP">Unit IP Address</Label>
            <Input
              id="unitIP"
              type="text"
              value={unitIP}
              onChange={(e) => setUnitIP(e.target.value)}
              placeholder="e.g., 10.10.0.x"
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

          <div className="space-y-2">
            <Label>Connection Mode</Label>
            <div className="flex items-center gap-2 text-sm">
              <label className={`px-2 py-1 rounded border cursor-pointer ${mode==='server' ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-600' : 'border-slate-200 dark:border-slate-700'}`}>
                <input type="radio" name="connMode" className="mr-2" checked={mode==='server'} onChange={() => { setMode('server'); try { localStorage.setItem('unitConnectionMode', 'server'); window.dispatchEvent(new CustomEvent('unit-connection-mode-changed')); } catch {} }} />
                Server Proxy
              </label>
              <label className={`px-2 py-1 rounded border cursor-pointer ${mode==='client' ? 'bg-slate-100 dark:bg-slate-800 border-slate-300 dark:border-slate-600' : 'border-slate-200 dark:border-slate-700'}`}>
                <input type="radio" name="connMode" className="mr-2" checked={mode==='client'} onChange={() => { setMode('client'); try { localStorage.setItem('unitConnectionMode', 'client'); window.dispatchEvent(new CustomEvent('unit-connection-mode-changed')); } catch {} }} />
                Client Direct
              </label>
            </div>
            <div className="text-xs text-muted-foreground">
              {mode==='client' ? 'Uses your browser to reach the unit over your local Ethernet (CORS required).' : 'Routes via the server (works over VPN/internet).'}
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2 gap-2">
          <Button
            onClick={async () => {
              try {
                await saveSettings();
              } catch (err) {
                console.error('Failed to save settings:', err);
              }
            }}
            disabled={saving || !unitIP || !unitPort}
            size="sm"
          >
            <Save className={`h-4 w-4 mr-2 ${saving ? 'animate-spin' : ''}`} />
            Enter Unit Config
          </Button>

          {mode === 'client' && unitIP && unitIP !== '10.10.0.x' && (
            <a
              href={`http://${unitIP}:${unitPort}/docs`}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Button variant="outline" size="sm">
                <ExternalLink className="h-4 w-4 mr-2" />
                API Docs
              </Button>
            </a>
          )}
        </div>

        {lastTestTime && (() => {
          // Manually convert to EST (UTC-5)
          const estTime = new Date(lastTestTime.getTime() - (5 * 60 * 60 * 1000));
          const month = String(estTime.getUTCMonth() + 1).padStart(2, '0');
          const day = String(estTime.getUTCDate()).padStart(2, '0');
          const year = estTime.getUTCFullYear();
          let hours = estTime.getUTCHours();
          const minutes = String(estTime.getUTCMinutes()).padStart(2, '0');
          const seconds = String(estTime.getUTCSeconds()).padStart(2, '0');
          const isPM = hours >= 12;
          const hours12 = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
          const hoursStr = String(hours12).padStart(2, '0');
          const ampm = isPM ? 'PM' : 'AM';
          const formattedTime = `${month}/${day}/${year}, ${hoursStr}:${minutes}:${seconds} ${ampm}`;

          return (
            <div className="text-xs text-muted-foreground">
              Last tested: {formattedTime} EST
            </div>
          );
        })()}

        <div className="space-y-2">
          <Alert>
            <AlertDescription>
              <div className="space-y-2">
                <div className="font-medium">Connection URL:</div>
                <div className="font-mono text-sm bg-muted p-2 rounded">
                  http://{unitIP}:{unitPort}/api/v1/ ({mode === 'client' ? 'Client Direct' : 'Server Proxy'})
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
