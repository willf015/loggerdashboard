import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Save, MapPin, Network, Settings, AlertTriangle, CheckCircle, Shield, Image, Upload, X, Mail } from 'lucide-react';
import { authenticatedPost, authenticatedGet, authenticatedFetch, handleApiResponse } from '@/lib/api';

interface UnitGPSOverride {
  unitId: string;
  enabled: boolean;
  latitude: number;
  longitude: number;
  description?: string;
  lastUpdated: string;
}

interface UnitIPConfig {
  unitId: string;
  ipAddress: string;
  port: string;
  description?: string;
  lastUpdated: string;
}

interface UnitNickname {
  unitId: string;
  nickname: string;
  lastUpdated: string;
}

interface UnitGeofence {
  unitId: string;
  enabled: boolean;
  centerLatitude: number;
  centerLongitude: number;
  radiusYards: number;
  description?: string;
  lastUpdated: string;
}

interface UnitIcon {
  unitId: string;
  iconDataUrl: string;
  fileName: string;
  lastUpdated: string;
}

interface UnitEmailAlert {
  unitId: string;
  enabled: boolean;
  emailAddress: string;
  thresholdHours: number; // Hours since last message before sending alert (1-168 hours)
  description?: string;
  lastUpdated: string;
  // Spam prevention fields
  lastEmailSent?: string; // ISO timestamp of last email sent
  isCurrentlyAlerting?: boolean; // Whether unit is currently in alert state
  lastMessageTimestamp?: string; // Timestamp of last known message
}

interface UnitSystemSettingsProps {
  unitId: string;
  currentGPS?: {
    latitude: number;
    longitude: number;
    lastUpdate: string;
  };
  logs?: any[]; // Array of log entries to get last GPS position
  onGPSOverrideChange?: (override: UnitGPSOverride | null) => void;
  onIPConfigChange?: (ipConfig: UnitIPConfig | null) => void;
  onNavigateToSystemConfig?: () => void;
}

export function UnitSystemSettings({ unitId, currentGPS, logs = [], onGPSOverrideChange, onIPConfigChange, onNavigateToSystemConfig }: UnitSystemSettingsProps) {
  const [gpsOverride, setGpsOverride] = useState<UnitGPSOverride | null>(null);
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [enabled, setEnabled] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'success' | 'error'>('idle');
  
  // IP Configuration state
  const [ipConfig, setIpConfig] = useState<UnitIPConfig | null>(null);
  const [ipAddress, setIpAddress] = useState('');
  const [port, setPort] = useState('8000');
  const [ipSaving, setIpSaving] = useState(false);
  const [ipSaveStatus, setIpSaveStatus] = useState<'idle' | 'success' | 'error'>('idle');
  
  // System Configuration state
  const [systemConfigError, setSystemConfigError] = useState<string | null>(null);

  // Nickname state
  const [nickname, setNickname] = useState('');
  const [nicknameSaving, setNicknameSaving] = useState(false);
  const [nicknameSaveStatus, setNicknameSaveStatus] = useState<'idle' | 'success' | 'error'>('idle');

  // Geofence state
  const [geofence, setGeofence] = useState<UnitGeofence | null>(null);
  const [geofenceEnabled, setGeofenceEnabled] = useState(false);
  const [centerLatitude, setCenterLatitude] = useState('');
  const [centerLongitude, setCenterLongitude] = useState('');
  const [radiusYards, setRadiusYards] = useState('100');
  const [geofenceSaving, setGeofenceSaving] = useState(false);
  const [geofenceSaveStatus, setGeofenceSaveStatus] = useState<'idle' | 'success' | 'error'>('idle');

  // Icon state
  const [unitIcon, setUnitIcon] = useState<UnitIcon | null>(null);
  const [iconPreview, setIconPreview] = useState<string | null>(null);
  const [iconSaving, setIconSaving] = useState(false);
  const [iconSaveStatus, setIconSaveStatus] = useState<'idle' | 'success' | 'error'>('idle');

  // Email alert state
  const [emailAlert, setEmailAlert] = useState<UnitEmailAlert | null>(null);
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [emailAddress, setEmailAddress] = useState('');
  const [thresholdHours, setThresholdHours] = useState(24); // Default to 24 hours
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailSaveStatus, setEmailSaveStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [testingEmail, setTestingEmail] = useState(false);
  const [testEmailStatus, setTestEmailStatus] = useState<'idle' | 'success' | 'error'>('idle');

  // Load existing settings
  useEffect(() => {
    const loadSettings = async () => {
      try {
        // Try loading from server to sync shared settings (icon, etc.)
        try {
          const resp = await authenticatedGet(`/api/external-settings/${encodeURIComponent(unitId)}`);
          if (resp.ok) {
            const serverSettings = await resp.json();

            // Sync custom icon from server -> local storage/state
            if (serverSettings && serverSettings.unitIcon && serverSettings.unitIcon.iconDataUrl) {
              const newIcon: UnitIcon = {
                unitId,
                iconDataUrl: serverSettings.unitIcon.iconDataUrl,
                fileName: serverSettings.unitIcon.fileName || `icon-${unitId}`,
                lastUpdated: serverSettings.unitIcon.lastUpdated || new Date().toISOString()
              };
              const savedIcons = localStorage.getItem('unitIcons');
              let icons: UnitIcon[] = savedIcons ? JSON.parse(savedIcons) : [];
              const idx = icons.findIndex(i => i.unitId === unitId);
              if (idx >= 0) icons[idx] = newIcon; else icons.push(newIcon);
              localStorage.setItem('unitIcons', JSON.stringify(icons));
              setUnitIcon(newIcon);
              setIconPreview(newIcon.iconDataUrl);
            }

            // Sync nickname from server -> local storage/state
            if (serverSettings && Object.prototype.hasOwnProperty.call(serverSettings, 'nickname')) {
              const serverNick = serverSettings.nickname;
              const savedNicknames = localStorage.getItem('unitNicknames');
              let nicknames: UnitNickname[] = savedNicknames ? JSON.parse(savedNicknames) : [];
              // remove any existing entry for this unit
              nicknames = nicknames.filter(n => n.unitId !== unitId);
              if (serverNick) {
                const newNick: UnitNickname = {
                  unitId,
                  nickname: String(serverNick),
                  lastUpdated: new Date(serverSettings.updated_at || serverSettings.lastUpdated || Date.now()).toISOString()
                };
                nicknames.push(newNick);
                setNickname(newNick.nickname);
              } else {
                // server explicitly has no nickname
                setNickname('');
              }
              localStorage.setItem('unitNicknames', JSON.stringify(nicknames));
            }
          }
        } catch (e) {
          console.warn('Could not fetch unit settings from server:', e);
        }

        // Load GPS overrides
        const savedOverrides = localStorage.getItem('unitGPSOverrides');
        if (savedOverrides) {
          const overrides: UnitGPSOverride[] = JSON.parse(savedOverrides);
          const unitOverride = overrides.find(override => override.unitId === unitId);

          if (unitOverride) {
            setGpsOverride(unitOverride);
            setLatitude(unitOverride.latitude.toString());
            setLongitude(unitOverride.longitude.toString());
            setEnabled(unitOverride.enabled);
          }
        }

        // Load IP configurations
        const savedIPConfigs = localStorage.getItem('unitIPConfigs');
        if (savedIPConfigs) {
          const ipConfigs: UnitIPConfig[] = JSON.parse(savedIPConfigs);
          const unitIPConfig = ipConfigs.find(config => config.unitId === unitId);

          if (unitIPConfig) {
            setIpConfig(unitIPConfig);
            setIpAddress(unitIPConfig.ipAddress);
            setPort(unitIPConfig.port);
          }
        }

        // Load unit nicknames
        const savedNicknames = localStorage.getItem('unitNicknames');
        if (savedNicknames) {
          const nicknames: UnitNickname[] = JSON.parse(savedNicknames);
          const unitNickname = nicknames.find(nick => nick.unitId === unitId);

          if (unitNickname) {
            setNickname(unitNickname.nickname);
          }
        }

        // Load geofences
        const savedGeofences = localStorage.getItem('unitGeofences');
        if (savedGeofences) {
          const geofences: UnitGeofence[] = JSON.parse(savedGeofences);
          const unitGeofence = geofences.find(fence => fence.unitId === unitId);

          if (unitGeofence) {
            setGeofence(unitGeofence);
            setGeofenceEnabled(unitGeofence.enabled);
            setCenterLatitude(unitGeofence.centerLatitude.toString());
            setCenterLongitude(unitGeofence.centerLongitude.toString());
            setRadiusYards(unitGeofence.radiusYards.toString());
          }
        }

        // Load unit icons
        const savedIcons = localStorage.getItem('unitIcons');
        if (savedIcons) {
          const icons: UnitIcon[] = JSON.parse(savedIcons);
          const unitIconData = icons.find(icon => icon.unitId === unitId);

          if (unitIconData) {
            setUnitIcon(unitIconData);
            setIconPreview(unitIconData.iconDataUrl);
          }
        }

        // Load email alerts
        const savedEmailAlerts = localStorage.getItem('unitEmailAlerts');
        if (savedEmailAlerts) {
          const emailAlerts: UnitEmailAlert[] = JSON.parse(savedEmailAlerts);
          const unitEmailAlert = emailAlerts.find(alert => alert.unitId === unitId);

          if (unitEmailAlert) {
            setEmailAlert(unitEmailAlert);
            setEmailEnabled(unitEmailAlert.enabled);
            setEmailAddress(unitEmailAlert.emailAddress);
            setThresholdHours(unitEmailAlert.thresholdHours);
          }
        }
      } catch (error) {
        console.error('Failed to load unit settings:', error);
      }
    };

    loadSettings();
  }, [unitId]);

  const saveGPSOverride = async () => {
    setSaving(true);
    setSaveStatus('idle');

    try {
      const lat = parseFloat(latitude);
      const lng = parseFloat(longitude);

      if (isNaN(lat) || isNaN(lng)) {
        throw new Error('Invalid coordinates');
      }

      const newOverride: UnitGPSOverride = {
        unitId,
        enabled,
        latitude: lat,
        longitude: lng,
        lastUpdated: new Date().toISOString()
      };

      const savedOverrides = localStorage.getItem('unitGPSOverrides');
      let overrides: UnitGPSOverride[] = savedOverrides ? JSON.parse(savedOverrides) : [];
      
      overrides = overrides.filter(override => override.unitId !== unitId);
      overrides.push(newOverride);
      
      localStorage.setItem('unitGPSOverrides', JSON.stringify(overrides));
      
      setGpsOverride(newOverride);
      setSaveStatus('success');
      
      onGPSOverrideChange?.(enabled ? newOverride : null);
      
      setTimeout(() => setSaveStatus('idle'), 2000);
    } catch (error) {
      setSaveStatus('error');
      setTimeout(() => setSaveStatus('idle'), 3000);
    } finally {
      setSaving(false);
    }
  };

  const saveIPConfig = async () => {
    setIpSaving(true);
    setIpSaveStatus('idle');

    try {
      if (!ipAddress.trim() || !port.trim()) {
        throw new Error('IP address and port are required');
      }

      const newIPConfig: UnitIPConfig = {
        unitId,
        ipAddress: ipAddress.trim(),
        port: port.trim(),
        lastUpdated: new Date().toISOString()
      };

      const savedIPConfigs = localStorage.getItem('unitIPConfigs');
      let ipConfigs: UnitIPConfig[] = savedIPConfigs ? JSON.parse(savedIPConfigs) : [];
      
      ipConfigs = ipConfigs.filter(config => config.unitId !== unitId);
      ipConfigs.push(newIPConfig);
      
      localStorage.setItem('unitIPConfigs', JSON.stringify(ipConfigs));
      
      setIpConfig(newIPConfig);
      setIpSaveStatus('success');
      
      onIPConfigChange?.(newIPConfig);
      
      setTimeout(() => setIpSaveStatus('idle'), 2000);
    } catch (error) {
      setIpSaveStatus('error');
      setTimeout(() => setIpSaveStatus('idle'), 3000);
    } finally {
      setIpSaving(false);
    }
  };

  const saveNickname = async () => {
    setNicknameSaving(true);
    setNicknameSaveStatus('idle');

    try {
      const trimmed = nickname.trim();
      // Persist to Flask via proxy
      const resp = await authenticatedFetch(`/api/external-settings/${encodeURIComponent(unitId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ nickname: trimmed || null })
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      // Mirror to localStorage
      const savedNicknames = localStorage.getItem('unitNicknames');
      let nicknames: UnitNickname[] = savedNicknames ? JSON.parse(savedNicknames) : [];
      nicknames = nicknames.filter(n => n.unitId !== unitId);
      if (trimmed) {
        nicknames.push({ unitId, nickname: trimmed, lastUpdated: new Date().toISOString() });
      }
      localStorage.setItem('unitNicknames', JSON.stringify(nicknames));
      setNickname(trimmed);

      setNicknameSaveStatus('success');
      setTimeout(() => setNicknameSaveStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to save nickname:', error);
      setNicknameSaveStatus('error');
      setTimeout(() => setNicknameSaveStatus('idle'), 3000);
    } finally {
      setNicknameSaving(false);
    }
  };

  const saveEmailAlert = async () => {
    setEmailSaving(true);
    setEmailSaveStatus('idle');

    try {
      // Validate email address if enabled
      if (emailEnabled && !emailAddress.trim()) {
        throw new Error('Email address is required when alerts are enabled');
      }

      // Validate email format if provided
      if (emailEnabled && emailAddress.trim()) {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(emailAddress.trim())) {
          throw new Error('Please enter a valid email address');
        }
      }

      // Validate threshold hours
      if (emailEnabled && (thresholdHours < 1 || thresholdHours > 168)) { // 1 hour to 7 days
        throw new Error('Threshold must be between 1 and 168 hours (7 days)');
      }

      const newEmailAlert: UnitEmailAlert = {
        unitId,
        enabled: emailEnabled,
        emailAddress: emailAddress.trim(),
        thresholdHours,
        lastUpdated: new Date().toISOString()
      };

      const savedEmailAlerts = localStorage.getItem('unitEmailAlerts');
      let emailAlerts: UnitEmailAlert[] = savedEmailAlerts ? JSON.parse(savedEmailAlerts) : [];

      const existingIndex = emailAlerts.findIndex(alert => alert.unitId === unitId);
      if (existingIndex >= 0) {
        emailAlerts[existingIndex] = newEmailAlert;
      } else {
        emailAlerts.push(newEmailAlert);
      }

      localStorage.setItem('unitEmailAlerts', JSON.stringify(emailAlerts));
      setEmailAlert(newEmailAlert);
      setEmailSaveStatus('success');
      setTimeout(() => setEmailSaveStatus('idle'), 2000);
    } catch (error) {
      setEmailSaveStatus('error');
      setTimeout(() => setEmailSaveStatus('idle'), 3000);
    } finally {
      setEmailSaving(false);
    }
  };

  const testEmailAlert = async () => {
    if (!emailAddress.trim()) {
      setTestEmailStatus('error');
      setTimeout(() => setTestEmailStatus('idle'), 3000);
      return;
    }

    setTestingEmail(true);
    setTestEmailStatus('idle');

    try {
      const response = await authenticatedPost('/api/email-alerts/test', {
        unitId,
        emailAddress: emailAddress.trim()
      });

      const result = await handleApiResponse(response);

      if (result.success) {
        setTestEmailStatus('success');
      } else {
        throw new Error(result.error || 'Failed to send test email');
      }

      setTimeout(() => setTestEmailStatus('idle'), 5000);
    } catch (error) {
      console.error('Test email failed:', error);
      setTestEmailStatus('error');
      setTimeout(() => setTestEmailStatus('idle'), 5000);
    } finally {
      setTestingEmail(false);
    }
  };

  const saveGeofence = async () => {
    setGeofenceSaving(true);
    setGeofenceSaveStatus('idle');

    try {
      const centerLat = parseFloat(centerLatitude);
      const centerLng = parseFloat(centerLongitude);
      const radius = parseFloat(radiusYards);

      if (isNaN(centerLat) || isNaN(centerLng) || isNaN(radius) || radius <= 0) {
        throw new Error('Invalid geofence parameters');
      }

      const newGeofence: UnitGeofence = {
        unitId,
        enabled: geofenceEnabled,
        centerLatitude: centerLat,
        centerLongitude: centerLng,
        radiusYards: radius,
        lastUpdated: new Date().toISOString()
      };

      const savedGeofences = localStorage.getItem('unitGeofences');
      let geofences: UnitGeofence[] = savedGeofences ? JSON.parse(savedGeofences) : [];

      geofences = geofences.filter(fence => fence.unitId !== unitId);
      if (geofenceEnabled) {
        geofences.push(newGeofence);
      }

      localStorage.setItem('unitGeofences', JSON.stringify(geofences));

      setGeofence(geofenceEnabled ? newGeofence : null);
      setGeofenceSaveStatus('success');

      setTimeout(() => setGeofenceSaveStatus('idle'), 2000);
    } catch (error) {
      setGeofenceSaveStatus('error');
      setTimeout(() => setGeofenceSaveStatus('idle'), 3000);
    } finally {
      setGeofenceSaving(false);
    }
  };

  const handleIconUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    // Check file type
    if (!file.type.startsWith('image/')) {
      setIconSaveStatus('error');
      setTimeout(() => setIconSaveStatus('idle'), 3000);
      return;
    }

    // Check file size (max 1MB)
    if (file.size > 1024 * 1024) {
      setIconSaveStatus('error');
      setTimeout(() => setIconSaveStatus('idle'), 3000);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const dataUrl = e.target?.result as string;
      setIconPreview(dataUrl);
    };
    reader.readAsDataURL(file);
  };

  const saveIcon = async () => {
    if (!iconPreview) return;

    setIconSaving(true);
    setIconSaveStatus('idle');

    try {
      const newIcon: UnitIcon = {
        unitId,
        iconDataUrl: iconPreview,
        fileName: `icon-${unitId}`,
        lastUpdated: new Date().toISOString()
      };

      const resp = await authenticatedFetch(`/api/external-settings/${encodeURIComponent(unitId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ unitIcon: newIcon })
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      const savedIcons = localStorage.getItem('unitIcons');
      let icons: UnitIcon[] = savedIcons ? JSON.parse(savedIcons) : [];
      const existingIndex = icons.findIndex(icon => icon.unitId === unitId);
      if (existingIndex >= 0) {
        icons[existingIndex] = newIcon;
      } else {
        icons.push(newIcon);
      }
      localStorage.setItem('unitIcons', JSON.stringify(icons));

      setUnitIcon(newIcon);
      setIconSaveStatus('success');
      setTimeout(() => setIconSaveStatus('idle'), 2000);
    } catch (error) {
      setIconSaveStatus('error');
      setTimeout(() => setIconSaveStatus('idle'), 3000);
    } finally {
      setIconSaving(false);
    }
  };

  const removeIcon = async () => {
    setIconSaving(true);
    setIconSaveStatus('idle');

    try {
      const resp = await authenticatedFetch(`/api/external-settings/${encodeURIComponent(unitId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ unitIcon: null })
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      const savedIcons = localStorage.getItem('unitIcons');
      let icons: UnitIcon[] = savedIcons ? JSON.parse(savedIcons) : [];
      icons = icons.filter(icon => icon.unitId !== unitId);
      localStorage.setItem('unitIcons', JSON.stringify(icons));

      setUnitIcon(null);
      setIconPreview(null);
      setIconSaveStatus('success');
      setTimeout(() => setIconSaveStatus('idle'), 2000);
    } catch (error) {
      setIconSaveStatus('error');
      setTimeout(() => setIconSaveStatus('idle'), 3000);
    } finally {
      setIconSaving(false);
    }
  };

  const handleSystemConfiguration = () => {
    setSystemConfigError(null);

    if (!ipConfig) {
      setSystemConfigError('Configure IP address first');
      return;
    }

    try {
      localStorage.setItem('tempUnitConnection', JSON.stringify({
        ip: ipConfig.ipAddress,
        port: ipConfig.port,
        unitId: unitId,
        directConnect: true
      }));

      onNavigateToSystemConfig?.();
    } catch (error) {
      setSystemConfigError('Failed to navigate');
    }
  };

  const fillCurrentGPS = () => {
    if (currentGPS) {
      setLatitude(currentGPS.latitude.toString());
      setLongitude(currentGPS.longitude.toString());
    }
  };

  const fillCurrentGPSAsGeofenceCenter = () => {
    if (currentGPS) {
      setCenterLatitude(currentGPS.latitude.toString());
      setCenterLongitude(currentGPS.longitude.toString());
    }
  };

  // Get last GPS position from logs
  const getLastGPSFromLogs = () => {
    const unitGPSMessages = logs
      .filter(log =>
        log.origin?.id === unitId &&
        log.msg?.type_ === 'GpsMessage' &&
        log.msg?.latitude !== undefined &&
        log.msg?.longitude !== undefined
      )
      .sort((a, b) => new Date(b.server_received_at || b.time).getTime() - new Date(a.server_received_at || a.time).getTime());

    if (unitGPSMessages.length === 0) {
      return null;
    }

    const latestGPS = unitGPSMessages[0].msg;
    const lat = parseFloat(latestGPS.latitude);
    const lng = parseFloat(latestGPS.longitude);

    // Check if coordinates are valid (not 0,0)
    if (lat === 0 && lng === 0) {
      return null;
    }

    return { latitude: lat, longitude: lng };
  };

  const fillLastGPSAsGeofenceCenter = () => {
    const lastGPS = getLastGPSFromLogs();
    if (lastGPS) {
      setCenterLatitude(lastGPS.latitude.toString());
      setCenterLongitude(lastGPS.longitude.toString());
    }
  };

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="text-lg">Unit Settings</CardTitle>
        <CardDescription>Configure GPS override, IP address, and system access for {unitId}</CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {/* System Nickname Section */}
        <div className="space-y-3">
          <div className="flex items-center space-x-2">
            <Settings className="h-4 w-4" />
            <Label className="font-medium">System Nickname</Label>
            {nickname && <Badge variant="secondary" className="text-xs">Set</Badge>}
          </div>

          <div className="space-y-3 pl-6">
            <div className="space-y-2">
              <Input
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder="Enter a nickname (e.g., Gold Kit)"
                className="text-sm"
              />
              <p className="text-xs text-muted-foreground">
                Optional display name that will appear under the unit ID on the dashboard
              </p>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                {nicknameSaveStatus === 'success' && (
                  <div className="flex items-center space-x-1 text-green-600 dark:text-green-400">
                    <CheckCircle className="h-3 w-3" />
                    <span className="text-xs">Saved</span>
                  </div>
                )}
                {nicknameSaveStatus === 'error' && (
                  <div className="flex items-center space-x-1 text-red-600 dark:text-red-400">
                    <AlertTriangle className="h-3 w-3" />
                    <span className="text-xs">Error</span>
                  </div>
                )}
              </div>
              <Button
                onClick={saveNickname}
                disabled={nicknameSaving}
                size="sm"
                className="text-xs"
              >
                {nicknameSaving ? 'Saving...' : 'Save Nickname'}
              </Button>
            </div>
          </div>
        </div>

        <Separator />

        {/* GPS Override Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <MapPin className="h-4 w-4" />
              <Label className="font-medium">GPS Override</Label>
              {gpsOverride?.enabled && <Badge variant="secondary" className="text-xs">Active</Badge>}
            </div>
            <Switch checked={enabled} onCheckedChange={setEnabled} />
          </div>

          {enabled && (
            <div className="space-y-3 pl-6 border-l-2 border-muted">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Input
                    type="number"
                    value={latitude}
                    onChange={(e) => setLatitude(e.target.value)}
                    placeholder="Latitude"
                    className="text-xs"
                  />
                </div>
                <div>
                  <Input
                    type="number"
                    value={longitude}
                    onChange={(e) => setLongitude(e.target.value)}
                    placeholder="Longitude"
                    className="text-xs"
                  />
                </div>
              </div>
              
              <div className="flex items-center justify-between">
                {currentGPS && (
                  <Button onClick={fillCurrentGPS} variant="outline" size="sm" className="text-xs">
                    Use Current GPS
                  </Button>
                )}
                <Button
                  onClick={saveGPSOverride}
                  disabled={saving || !latitude || !longitude}
                  size="sm"
                  className="text-xs"
                >
                  {saving ? 'Saving...' : 'Save GPS'}
                </Button>
              </div>
            </div>
          )}
        </div>

        <Separator />

        {/* Icon Upload Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Image className="h-4 w-4" />
              <Label className="font-medium">Custom Icon</Label>
              {unitIcon && <Badge variant="secondary" className="text-xs">Custom</Badge>}
            </div>
          </div>

          {iconPreview && (
            <div className="flex items-center space-x-3 p-3 bg-slate-50 dark:bg-slate-800 rounded-lg border">
              <div className="w-16 h-16 rounded-lg border-2 border-slate-200 dark:border-slate-600 overflow-hidden flex items-center justify-center bg-white">
                <img
                  src={iconPreview}
                  alt="Unit icon preview"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex-1">
                <div className="text-sm font-medium">Icon Preview</div>
                <div className="text-xs text-muted-foreground">
                  This icon will appear on the dashboard instead of the default letter
                </div>
              </div>
              <Button
                onClick={removeIcon}
                variant="outline"
                size="sm"
                className="text-xs text-red-600 hover:text-red-700"
                disabled={iconSaving}
              >
                <X className="w-3 h-3 mr-1" />
                Remove
              </Button>
            </div>
          )}

          <div className="space-y-2">
            <div className="flex items-center space-x-2">
              <input
                type="file"
                accept="image/*"
                onChange={handleIconUpload}
                className="hidden"
                id={`icon-upload-${unitId}`}
              />
              <Label
                htmlFor={`icon-upload-${unitId}`}
                className="cursor-pointer inline-flex items-center space-x-2 px-3 py-2 bg-white dark:bg-slate-700 border border-slate-300 dark:border-slate-600 rounded-md text-sm hover:bg-slate-50 dark:hover:bg-slate-600 transition-colors"
              >
                <Upload className="w-4 h-4" />
                <span>Choose Image</span>
              </Label>

              {iconPreview && (
                <Button
                  onClick={saveIcon}
                  disabled={iconSaving || !iconPreview}
                  size="sm"
                  className="text-xs"
                >
                  {iconSaving ? 'Saving...' : 'Save Icon'}
                </Button>
              )}

              {iconSaveStatus === 'success' && (
                <div className="flex items-center space-x-1 text-green-600 dark:text-green-400">
                  <CheckCircle className="h-3 w-3" />
                  <span className="text-xs">Saved</span>
                </div>
              )}
              {iconSaveStatus === 'error' && (
                <div className="flex items-center space-x-1 text-red-600 dark:text-red-400">
                  <AlertTriangle className="h-3 w-3" />
                  <span className="text-xs">Error</span>
                </div>
              )}
            </div>

            <div className="text-xs text-muted-foreground">
              Upload a custom icon for this unit. Supported formats: PNG, JPG, GIF. Max size: 1MB.
              The icon will be resized to fit dashboard cards.
            </div>
          </div>
        </div>

        <Separator />

        {/* Geofence Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Shield className="h-4 w-4" />
              <Label className="font-medium">Geofence</Label>
              {geofence?.enabled && <Badge variant="destructive" className="text-xs">Active</Badge>}
            </div>
            <Switch checked={geofenceEnabled} onCheckedChange={setGeofenceEnabled} />
          </div>

          {geofenceEnabled && (
            <div className="space-y-3 pl-6 border-l-2 border-muted">
              <div className="text-xs text-muted-foreground mb-2">
                Set a safe zone for this unit. Warnings will appear if the unit moves outside this area.
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <Label className="text-xs text-muted-foreground">Center Latitude</Label>
                  <Input
                    type="number"
                    value={centerLatitude}
                    onChange={(e) => setCenterLatitude(e.target.value)}
                    placeholder="Latitude"
                    className="text-xs"
                  />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground">Center Longitude</Label>
                  <Input
                    type="number"
                    value={centerLongitude}
                    onChange={(e) => setCenterLongitude(e.target.value)}
                    placeholder="Longitude"
                    className="text-xs"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Radius (yards)</Label>
                <Input
                  type="number"
                  value={radiusYards}
                  onChange={(e) => setRadiusYards(e.target.value)}
                  placeholder="100"
                  min="10"
                  max="1000"
                  className="text-xs"
                />
                <div className="text-xs text-muted-foreground">
                  Default: 100 yards (~91 meters). Recommended range: 10-1000 yards.
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  {currentGPS && (
                    <Button onClick={fillCurrentGPSAsGeofenceCenter} variant="outline" size="sm" className="text-xs">
                      Use Current GPS
                    </Button>
                  )}
                  {getLastGPSFromLogs() && (
                    <Button onClick={fillLastGPSAsGeofenceCenter} variant="outline" size="sm" className="text-xs">
                      Use Last GPS Position
                    </Button>
                  )}
                  {geofenceSaveStatus === 'success' && (
                    <div className="flex items-center space-x-1 text-green-600 dark:text-green-400">
                      <CheckCircle className="h-3 w-3" />
                      <span className="text-xs">Saved</span>
                    </div>
                  )}
                  {geofenceSaveStatus === 'error' && (
                    <div className="flex items-center space-x-1 text-red-600 dark:text-red-400">
                      <AlertTriangle className="h-3 w-3" />
                      <span className="text-xs">Error</span>
                    </div>
                  )}
                </div>
                <Button
                  onClick={saveGeofence}
                  disabled={geofenceSaving || !centerLatitude || !centerLongitude || !radiusYards}
                  size="sm"
                  className="text-xs"
                >
                  {geofenceSaving ? 'Saving...' : 'Save Geofence'}
                </Button>
              </div>
            </div>
          )}
        </div>

        <Separator />

        {/* Email Alert Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Mail className="h-4 w-4" />
              <Label className="font-medium">Email Alerts</Label>
              {emailAlert?.enabled && <Badge variant="secondary" className="text-xs">Active</Badge>}
            </div>
            <Switch checked={emailEnabled} onCheckedChange={setEmailEnabled} />
          </div>

          {emailEnabled && (
            <div className="space-y-3 pl-6 border-l-2 border-muted">
              <div className="space-y-2">
                <Label className="text-xs font-medium">Email Address</Label>
                <Input
                  type="email"
                  value={emailAddress}
                  onChange={(e) => setEmailAddress(e.target.value)}
                  placeholder="Enter email address"
                  className="text-sm"
                />
                <p className="text-xs text-muted-foreground">
                  Email address to receive alerts when this unit stops reporting
                </p>
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-medium">Threshold</Label>
                <Select
                  value={thresholdHours.toString()}
                  onValueChange={(value) => setThresholdHours(parseInt(value))}
                >
                  <SelectTrigger className="text-sm">
                    <SelectValue placeholder="Select time threshold" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">1 hour</SelectItem>
                    <SelectItem value="2">2 hours</SelectItem>
                    <SelectItem value="4">4 hours</SelectItem>
                    <SelectItem value="6">6 hours</SelectItem>
                    <SelectItem value="12">12 hours</SelectItem>
                    <SelectItem value="24">24 hours (1 day)</SelectItem>
                    <SelectItem value="48">48 hours (2 days)</SelectItem>
                    <SelectItem value="72">72 hours (3 days)</SelectItem>
                    <SelectItem value="168">168 hours (7 days)</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Send alert if no messages received for this duration
                </p>
              </div>

              {/* Current Alert Status */}
              {emailAlert && (
                <div className={`p-3 rounded-lg border ${
                  emailAlert.isCurrentlyAlerting
                    ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800'
                    : 'bg-green-50 dark:bg-green-900/20 border-green-200 dark:border-green-800'
                }`}>
                  <div className="flex items-start space-x-2">
                    <div className={`w-2 h-2 rounded-full mt-1 flex-shrink-0 ${
                      emailAlert.isCurrentlyAlerting ? 'bg-red-500' : 'bg-green-500'
                    }`} />
                    <div className="text-xs">
                      <p className={`font-medium mb-1 ${
                        emailAlert.isCurrentlyAlerting
                          ? 'text-red-800 dark:text-red-200'
                          : 'text-green-800 dark:text-green-200'
                      }`}>
                        {emailAlert.isCurrentlyAlerting ? '🚨 Currently Alerting' : '✅ Monitoring Active'}
                      </p>
                      <div className={`space-y-1 ${
                        emailAlert.isCurrentlyAlerting
                          ? 'text-red-700 dark:text-red-300'
                          : 'text-green-700 dark:text-green-300'
                      }`}>
                        {emailAlert.lastEmailSent && (
                          <p>Last email: {new Date(emailAlert.lastEmailSent).toLocaleString()}</p>
                        )}
                        {emailAlert.isCurrentlyAlerting && (
                          <p>Alert active - will reset when unit resumes reporting</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Spam Prevention Info */}
              <div className="bg-blue-50 dark:bg-blue-900/20 p-3 rounded-lg border border-blue-200 dark:border-blue-800">
                <div className="flex items-start space-x-2">
                  <Mail className="h-3 w-3 text-blue-600 dark:text-blue-400 mt-0.5 flex-shrink-0" />
                  <div className="text-xs text-blue-800 dark:text-blue-200">
                    <p className="font-medium mb-1">Spam Prevention Active</p>
                    <ul className="space-y-1 text-blue-700 dark:text-blue-300">
                      <li>• Only <strong>one email</strong> sent per outage event</li>
                      <li>• New email only when unit <strong>resumes reporting</strong> then stops again</li>
                      <li>• Minimum <strong>24-hour cooldown</strong> between alerts</li>
                    </ul>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  {emailSaveStatus === 'success' && (
                    <div className="flex items-center space-x-1 text-green-600 dark:text-green-400">
                      <CheckCircle className="h-3 w-3" />
                      <span className="text-xs">Saved</span>
                    </div>
                  )}
                  {emailSaveStatus === 'error' && (
                    <div className="flex items-center space-x-1 text-red-600 dark:text-red-400">
                      <AlertTriangle className="h-3 w-3" />
                      <span className="text-xs">Error</span>
                    </div>
                  )}
                  {testEmailStatus === 'success' && (
                    <div className="flex items-center space-x-1 text-green-600 dark:text-green-400">
                      <CheckCircle className="h-3 w-3" />
                      <span className="text-xs">Test sent</span>
                    </div>
                  )}
                  {testEmailStatus === 'error' && (
                    <div className="flex items-center space-x-1 text-red-600 dark:text-red-400">
                      <AlertTriangle className="h-3 w-3" />
                      <span className="text-xs">Test failed</span>
                    </div>
                  )}
                </div>
                <div className="flex items-center space-x-2">
                  <Button
                    onClick={testEmailAlert}
                    disabled={testingEmail || !emailAddress.trim()}
                    variant="outline"
                    size="sm"
                    className="text-xs"
                  >
                    {testingEmail ? 'Testing...' : 'Test Email'}
                  </Button>
                  <Button
                    onClick={saveEmailAlert}
                    disabled={emailSaving || (emailEnabled && !emailAddress.trim())}
                    size="sm"
                    className="text-xs"
                  >
                    {emailSaving ? 'Saving...' : 'Save Alert'}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </div>

        <Separator />

        {/* IP Configuration Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Network className="h-4 w-4" />
              <Label className="font-medium">REST API Connection</Label>
              {ipConfig && <Badge variant="secondary" className="text-xs">Configured</Badge>}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <Input
                value={ipAddress}
                onChange={(e) => setIpAddress(e.target.value)}
                placeholder="IP Address"
                className="text-xs"
              />
            </div>
            <div>
              <Input
                value={port}
                onChange={(e) => setPort(e.target.value)}
                placeholder="Port"
                className="text-xs"
              />
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="text-xs text-muted-foreground">
              {ipConfig && `${ipConfig.ipAddress}:${ipConfig.port}`}
            </div>
            <Button
              onClick={saveIPConfig}
              disabled={ipSaving || !ipAddress || !port}
              size="sm"
              className="text-xs"
            >
              {ipSaving ? 'Saving...' : 'Save IP'}
            </Button>
          </div>
        </div>

        <Separator />

        {/* System Configuration Section */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <Settings className="h-4 w-4" />
              <Label className="font-medium">System Configuration</Label>
            </div>
            <Button
              onClick={handleSystemConfiguration}
              disabled={!ipConfig}
              size="sm"
              className="text-xs"
            >
              Configure System
            </Button>
          </div>

          {systemConfigError && (
            <Alert variant="destructive" className="py-2">
              <AlertTriangle className="h-3 w-3" />
              <AlertDescription className="text-xs">{systemConfigError}</AlertDescription>
            </Alert>
          )}
        </div>

        {/* Status Messages */}
        {(saveStatus === 'success' || ipSaveStatus === 'success' || geofenceSaveStatus === 'success' || emailSaveStatus === 'success') && (
          <Alert className="py-2">
            <CheckCircle className="h-3 w-3" />
            <AlertDescription className="text-xs">Settings saved successfully</AlertDescription>
          </Alert>
        )}

        {(saveStatus === 'error' || ipSaveStatus === 'error' || geofenceSaveStatus === 'error' || emailSaveStatus === 'error') && (
          <Alert variant="destructive" className="py-2">
            <AlertTriangle className="h-3 w-3" />
            <AlertDescription className="text-xs">Failed to save settings</AlertDescription>
          </Alert>
        )}
      </CardContent>
    </Card>
  );
}

// Helper function to get unit nickname
export const getUnitNickname = (unitId: string): string | null => {
  try {
    const savedNicknames = localStorage.getItem('unitNicknames');
    if (savedNicknames) {
      const nicknames: UnitNickname[] = JSON.parse(savedNicknames);
      const unitNickname = nicknames.find(nick => nick.unitId === unitId);
      return unitNickname?.nickname || null;
    }
  } catch (error) {
    console.error('Failed to load unit nickname:', error);
  }
  return null;
};

// Helper function to get unit geofence
export const getUnitGeofence = (unitId: string): UnitGeofence | null => {
  try {
    const savedGeofences = localStorage.getItem('unitGeofences');
    if (savedGeofences) {
      const geofences: UnitGeofence[] = JSON.parse(savedGeofences);
      const unitGeofence = geofences.find(fence => fence.unitId === unitId);
      return unitGeofence || null;
    }
  } catch (error) {
    console.error('Failed to load unit geofence:', error);
  }
  return null;
};

// Helper function to calculate distance between two GPS coordinates (Haversine formula)
export const calculateDistance = (lat1: number, lon1: number, lat2: number, lon2: number): number => {
  const R = 6371000; // Earth's radius in meters
  const φ1 = lat1 * Math.PI / 180;
  const φ2 = lat2 * Math.PI / 180;
  const Δφ = (lat2 - lat1) * Math.PI / 180;
  const Δλ = (lon2 - lon1) * Math.PI / 180;

  const a = Math.sin(Δφ/2) * Math.sin(Δφ/2) +
          Math.cos(φ1) * Math.cos(φ2) *
          Math.sin(Δλ/2) * Math.sin(Δλ/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));

  return R * c; // Distance in meters
};

// Helper function to check if unit is outside geofence
export const isUnitOutsideGeofence = (unitId: string, currentLat: number, currentLon: number): boolean => {
  const geofence = getUnitGeofence(unitId);
  if (!geofence || !geofence.enabled) {
    return false;
  }

  const distanceMeters = calculateDistance(
    geofence.centerLatitude,
    geofence.centerLongitude,
    currentLat,
    currentLon
  );

  const radiusMeters = geofence.radiusYards * 0.9144; // Convert yards to meters
  return distanceMeters > radiusMeters;
};

// Helper function to get unit custom icon
export const getUnitIcon = (unitId: string): string | null => {
  try {
    const savedIcons = localStorage.getItem('unitIcons');
    if (!savedIcons) return null;

    const icons: UnitIcon[] = JSON.parse(savedIcons);
    const unitIconData = icons.find(icon => icon.unitId === unitId);

    return unitIconData?.iconDataUrl || null;
  } catch (error) {
    console.error('Error getting unit icon:', error);
    return null;
  }
};

// Helper function to get unit email alert
export const getUnitEmailAlert = (unitId: string): UnitEmailAlert | null => {
  try {
    const savedEmailAlerts = localStorage.getItem('unitEmailAlerts');
    if (savedEmailAlerts) {
      const emailAlerts: UnitEmailAlert[] = JSON.parse(savedEmailAlerts);
      const unitEmailAlert = emailAlerts.find(alert => alert.unitId === unitId);
      return unitEmailAlert || null;
    }
  } catch (error) {
    console.error('Failed to load unit email alert:', error);
  }
  return null;
};

// Helper function to check if an email alert should be sent (spam prevention)
const shouldSendEmailAlert = (unitId: string, lastMessageTime: string): boolean => {
  const alertConfig = getUnitEmailAlert(unitId);
  if (!alertConfig || !alertConfig.enabled) {
    return false;
  }

  const now = Date.now();
  const lastMessage = new Date(lastMessageTime).getTime();
  const thresholdMs = alertConfig.thresholdHours * 60 * 60 * 1000;
  const cooldownMs = 24 * 60 * 60 * 1000; // 24 hour cooldown

  // Check if unit has exceeded the threshold
  const isOverThreshold = (now - lastMessage) > thresholdMs;
  if (!isOverThreshold) {
    return false;
  }

  // Check if we're already alerting for this outage
  if (alertConfig.isCurrentlyAlerting) {
    return false; // Already sent alert for this outage
  }

  // Check cooldown period since last email
  if (alertConfig.lastEmailSent) {
    const lastEmailTime = new Date(alertConfig.lastEmailSent).getTime();
    const timeSinceLastEmail = now - lastEmailTime;
    if (timeSinceLastEmail < cooldownMs) {
      return false; // Still in cooldown period
    }
  }

  return true; // OK to send alert
};

// Helper function to update email alert state when email is sent
const markEmailAlertSent = (unitId: string, lastMessageTime: string): void => {
  try {
    const savedEmailAlerts = localStorage.getItem('unitEmailAlerts');
    if (!savedEmailAlerts) return;

    const emailAlerts: UnitEmailAlert[] = JSON.parse(savedEmailAlerts);
    const alertIndex = emailAlerts.findIndex(alert => alert.unitId === unitId);

    if (alertIndex >= 0) {
      emailAlerts[alertIndex] = {
        ...emailAlerts[alertIndex],
        lastEmailSent: new Date().toISOString(),
        isCurrentlyAlerting: true,
        lastMessageTimestamp: lastMessageTime,
        lastUpdated: new Date().toISOString()
      };

      localStorage.setItem('unitEmailAlerts', JSON.stringify(emailAlerts));
      console.log(`📧 Marked email alert sent for unit ${unitId}`);
    }
  } catch (error) {
    console.error('Failed to update email alert state:', error);
  }
};

// Helper function to reset alert state when unit resumes reporting
const resetEmailAlertState = (unitId: string, newMessageTime: string): void => {
  try {
    const savedEmailAlerts = localStorage.getItem('unitEmailAlerts');
    if (!savedEmailAlerts) return;

    const emailAlerts: UnitEmailAlert[] = JSON.parse(savedEmailAlerts);
    const alertIndex = emailAlerts.findIndex(alert => alert.unitId === unitId);

    if (alertIndex >= 0 && emailAlerts[alertIndex].isCurrentlyAlerting) {
      // Only reset if unit was actually alerting and now has a new message
      const lastKnownMessage = emailAlerts[alertIndex].lastMessageTimestamp;
      if (!lastKnownMessage || new Date(newMessageTime) > new Date(lastKnownMessage)) {
        emailAlerts[alertIndex] = {
          ...emailAlerts[alertIndex],
          isCurrentlyAlerting: false,
          lastMessageTimestamp: newMessageTime,
          lastUpdated: new Date().toISOString()
        };

        localStorage.setItem('unitEmailAlerts', JSON.stringify(emailAlerts));
        console.log(`✅ Reset email alert state for unit ${unitId} - unit resumed reporting`);
      }
    }
  } catch (error) {
    console.error('Failed to reset email alert state:', error);
  }
};

export type { UnitIPConfig, UnitGeofence, UnitIcon, UnitEmailAlert, UnitNickname };
export { shouldSendEmailAlert, markEmailAlertSent, resetEmailAlertState };
