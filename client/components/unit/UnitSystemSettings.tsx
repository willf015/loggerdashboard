import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Save, MapPin, Network, Settings, AlertTriangle, CheckCircle, Shield, Image, Upload, X, Globe } from 'lucide-react';
import { authenticatedGet, authenticatedFetch } from '@/lib/api';
import { useExternalSettingsHealth } from '@/hooks/useExternalSettingsHealth';

// Helper to determine external settings base and robust fetch with fallbacks
const getExternalSettingsOverrideBase = (): string | null => {
  try {
    if (typeof window === 'undefined') return null;
    // Prefer server-advertised base saved by health hook
    let fromHealth = localStorage.getItem('settingsBaseFromHealth');
    if (fromHealth && fromHealth.includes('10.10.0.31')) {
      localStorage.removeItem('settingsBaseFromHealth');
      fromHealth = null as unknown as string;
    }
    if (fromHealth && /^https?:\/\//i.test(fromHealth)) return fromHealth.replace(/\/$/, '');

    const fromLs = localStorage.getItem('externalSettingsBaseUrl');
    if (fromLs && fromLs.includes('10.10.0.31')) {
      localStorage.removeItem('externalSettingsBaseUrl');
    } else if (fromLs && /^https?:\/\//i.test(fromLs)) {
      return fromLs.replace(/\/$/, '');
    }
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get('extSettingsBase');
    if (fromQuery && fromQuery.includes('10.10.0.31')) {
      return null;
    }
    if (fromQuery && /^https?:\/\//i.test(fromQuery)) return fromQuery.replace(/\/$/, '');
  } catch {}
  return null;
};

const settingsFetch = async (path: string, options: RequestInit = {}): Promise<Response> => {
  // Use the new database-backed unit-settings endpoint
  return authenticatedFetch('/api/unit-settings' + path, options);
};

export interface UnitGPSOverride {
  unitId: string;
  enabled: boolean;
  latitude: number;
  longitude: number;
  description?: string;
  lastUpdated: string;
}

export interface UnitIPConfig {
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

export interface UnitGeofence {
  unitId: string;
  enabled: boolean;
  centerLatitude: number;
  centerLongitude: number;
  radiusYards: number;
  description?: string;
  lastUpdated: string;
}

export interface UnitIcon {
  unitId: string;
  iconDataUrl: string;
  fileName: string;
  lastUpdated: string;
}

export interface UnitBuoyConfig {
  name: string;
  unit_id: string;
  location: {
    region: string;
    deployment_site: string;
    lat: number;
    lon: number;
  };
  auto_hostname_override: boolean;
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

// Compress image to a small square/webp data URL
async function compressImage(file: File, maxSize = 128, mime = 'image/webp', quality = 0.8): Promise<string> {
  const dataUrl: string = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = document.createElement('img');
    image.onload = () => resolve(image);
    image.onerror = (e) => reject(e);
    image.src = dataUrl;
  });

  const canvas = document.createElement('canvas');
  const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unsupported');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL(mime, quality);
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

  // Email alerts removed

  // Buoy config state
  const [buoyConfig, setBuoyConfig] = useState<UnitBuoyConfig | null>(null);
  const [buoyId, setBuoyId] = useState('');
  const [buoyName, setBuoyName] = useState('');
  const [buoyRegion, setBuoyRegion] = useState('');
  const [buoyDeploymentSite, setBuoyDeploymentSite] = useState('');
  const [buoyLat, setBuoyLat] = useState('');
  const [buoyLon, setBuoyLon] = useState('');
  const [buoyAutoHostname, setBuoyAutoHostname] = useState(false);
  const [buoyConfigLoading, setBuoyConfigLoading] = useState(false);
  const [buoyConfigSaving, setBuoyConfigSaving] = useState(false);
  const [buoyConfigStatus, setBuoyConfigStatus] = useState<'idle' | 'success' | 'error'>('idle');
  const [buoyConfigError, setBuoyConfigError] = useState<string | null>(null);

  // Master save state
  const [allSaving, setAllSaving] = useState(false);
  const [allSaveStatus, setAllSaveStatus] = useState<'idle' | 'success' | 'error'>('idle');

  const { isConnected, status: extStatus, refresh: refreshExternalHealth, details: extDetails } = useExternalSettingsHealth();

  // Load existing settings
  useEffect(() => {
    if (!isConnected) return;
    const loadSettings = async () => {
      try {
        let serverSettings: any = null;
        // Try loading from server to sync shared settings (icon, etc.)
        try {
          const resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, { method: 'GET' });
          if (resp.ok) {
            serverSettings = await resp.json();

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

        // Sync GPS override from server -> local
        // and fall back to localStorage if not present on server
        if (serverSettings && serverSettings.gpsOverride) {
          const s = serverSettings.gpsOverride as UnitGPSOverride;
          const savedOverrides = localStorage.getItem('unitGPSOverrides');
          let overrides: UnitGPSOverride[] = savedOverrides ? JSON.parse(savedOverrides) : [];
          overrides = overrides.filter(o => o.unitId !== unitId);
          overrides.push({
            unitId,
            enabled: !!s.enabled,
            latitude: Number(s.latitude),
            longitude: Number(s.longitude),
            description: s.description,
            lastUpdated: s.lastUpdated || new Date().toISOString()
          });
          localStorage.setItem('unitGPSOverrides', JSON.stringify(overrides));
        }
        const savedOverrides = localStorage.getItem('unitGPSOverrides');
        if (savedOverrides) {
          const overrides: UnitGPSOverride[] = JSON.parse(savedOverrides);
          const unitOverride = overrides.find(override => override.unitId === unitId);
          if (unitOverride) {
            setGpsOverride(unitOverride);
            if (unitOverride.latitude != null) {
              setLatitude(unitOverride.latitude.toString());
            }
            if (unitOverride.longitude != null) {
              setLongitude(unitOverride.longitude.toString());
            }
            setEnabled(unitOverride.enabled);
          }
        }

        // Sync IP config from server -> local, then load
        if (serverSettings && serverSettings.ipAddress) {
          const savedIPConfigs = localStorage.getItem('unitIPConfigs');
          let ipConfigs: UnitIPConfig[] = savedIPConfigs ? JSON.parse(savedIPConfigs) : [];
          ipConfigs = ipConfigs.filter(c => c.unitId !== unitId);
          ipConfigs.push({
            unitId,
            ipAddress: String(serverSettings.ipAddress || ''),
            port: String(serverSettings.port || ''),
            description: serverSettings.description,
            lastUpdated: serverSettings.lastUpdated || new Date().toISOString()
          });
          localStorage.setItem('unitIPConfigs', JSON.stringify(ipConfigs));
        }
        const savedIPConfigs = localStorage.getItem('unitIPConfigs');
        if (savedIPConfigs) {
          const ipConfigs: UnitIPConfig[] = JSON.parse(savedIPConfigs);
          const unitIPConfig = ipConfigs.find(config => config.unitId === unitId);
          if (unitIPConfig) {
            setIpConfig(unitIPConfig);
            setIpAddress(unitIPConfig.ipAddress);
            setPort(unitIPConfig.port);
            // If server is missing IP config but we have a cached value, backfill it upstream so Ping uses the server copy
            try {
              if (serverSettings && !serverSettings.ipAddress && unitIPConfig.ipAddress && unitIPConfig.port) {
                let resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, {
                  method: 'PATCH',
                  body: JSON.stringify({
                    ipAddress: unitIPConfig.ipAddress,
                    port: unitIPConfig.port,
                    description: unitIPConfig.description
                  })
                });
                if (!resp.ok) {
                  resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, {
                    method: 'PUT',
                    body: JSON.stringify({
                      ipAddress: unitIPConfig.ipAddress,
                      port: unitIPConfig.port,
                      description: unitIPConfig.description
                    })
                  });
                }
                // Ignore response errors here; user can explicitly Save IP to retry
              }
            } catch {}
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

        // Sync geofence from server -> local, then load
        if (serverSettings && serverSettings.geofence) {
          const s = serverSettings.geofence as UnitGeofence;
          const savedGeofences = localStorage.getItem('unitGeofences');
          let geofences: UnitGeofence[] = savedGeofences ? JSON.parse(savedGeofences) : [];
          geofences = geofences.filter(f => f.unitId !== unitId);
          geofences.push({
            unitId,
            enabled: !!s.enabled,
            centerLatitude: Number(s.centerLatitude),
            centerLongitude: Number(s.centerLongitude),
            radiusYards: Number(s.radiusYards || 100),
            description: s.description,
            lastUpdated: s.lastUpdated || new Date().toISOString()
          });
          localStorage.setItem('unitGeofences', JSON.stringify(geofences));
        }
        const savedGeofences = localStorage.getItem('unitGeofences');
        if (savedGeofences) {
          const geofences: UnitGeofence[] = JSON.parse(savedGeofences);
          const unitGeofence = geofences.find(fence => fence.unitId === unitId);
          if (unitGeofence) {
            setGeofence(unitGeofence);
            setGeofenceEnabled(unitGeofence.enabled);
            if (unitGeofence.centerLatitude != null) {
              setCenterLatitude(unitGeofence.centerLatitude.toString());
            }
            if (unitGeofence.centerLongitude != null) {
              setCenterLongitude(unitGeofence.centerLongitude.toString());
            }
            if (unitGeofence.radiusYards != null) {
              setRadiusYards(unitGeofence.radiusYards.toString());
            }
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

      } catch (error) {
        console.error('Failed to load unit settings:', error);
      }
    };

    loadSettings();
  }, [unitId, isConnected]);

  // Load buoy config when IP config is available
  useEffect(() => {
    if (!ipAddress || !port) {
      setBuoyConfig(null);
      return;
    }

    const loadBuoyConfig = async () => {
      setBuoyConfigLoading(true);
      setBuoyConfigError(null);
      try {
        const resp = await authenticatedFetch(
          `/api/unit-buoy-config?ip=${encodeURIComponent(ipAddress)}&port=${encodeURIComponent(port)}`
        );

        if (!resp.ok) {
          setBuoyConfigError('Failed to load buoy configuration');
          return;
        }

        const data = await resp.json();
        const config: UnitBuoyConfig = {
          name: data.buoy?.name || '',
          unit_id: data.buoy?.unit_id || '',
          location: {
            region: data.buoy?.location?.region || '',
            deployment_site: data.buoy?.location?.deployment_site || '',
            lat: data.buoy?.location?.lat || 0,
            lon: data.buoy?.location?.lon || 0,
          },
          auto_hostname_override: data.auto_hostname_override || false,
        };

        setBuoyConfig(config);
        setBuoyId(config.unit_id);
        setBuoyName(config.name);
        setBuoyRegion(config.location.region);
        setBuoyDeploymentSite(config.location.deployment_site);
        setBuoyLat(config.location.lat.toString());
        setBuoyLon(config.location.lon.toString());
        setBuoyAutoHostname(config.auto_hostname_override);
      } catch (error) {
        console.error('Failed to load buoy config:', error);
        setBuoyConfigError('Failed to load buoy configuration');
      } finally {
        setBuoyConfigLoading(false);
      }
    };

    loadBuoyConfig();
  }, [ipAddress, port, unitId]);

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

      // Persist to server
      let resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ gpsOverride: newOverride })
      });
      if (!resp.ok) {
        resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, {
          method: 'PUT',
          body: JSON.stringify({ gpsOverride: newOverride })
        });
      }
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      // Mirror locally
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

      // Persist to server
      let resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ipAddress: newIPConfig.ipAddress,
          port: newIPConfig.port,
          description: newIPConfig.description
        })
      });
      if (!resp.ok) {
        resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, {
          method: 'PUT',
          body: JSON.stringify({
            ipAddress: newIPConfig.ipAddress,
            port: newIPConfig.port,
            description: newIPConfig.description
          })
        });
      }
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      // Mirror locally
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
      // Persist to server
      let resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ nickname: trimmed || null })
      });
      if (!resp.ok) {
        try {
          const errText = await resp.text();
          console.error('Nickname save upstream error (PATCH):', errText);
        } catch {}
        if (resp.status === 404 || resp.status === 400) {
          // Try initializing via PUT if PATCH failed (e.g., first write)
          resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, {
            method: 'PUT',
            body: JSON.stringify({ nickname: trimmed || null })
          });
        }
      }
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

      // Persist to server
      let resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, {
        method: 'PATCH',
        body: JSON.stringify({ geofence: newGeofence })
      });
      if (!resp.ok) {
        resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, {
          method: 'PUT',
          body: JSON.stringify({ geofence: newGeofence })
        });
      }
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      // Mirror locally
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

  const disableGeofence = async () => {
    setGeofenceSaving(true);
    setGeofenceSaveStatus('idle');
    try {
      const payload = { geofence: { unitId, enabled: false, lastUpdated: new Date().toISOString() } };
      let resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, { method: 'PATCH', body: JSON.stringify(payload) });
      if (!resp.ok) {
        resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, { method: 'PUT', body: JSON.stringify(payload) });
      }
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      const savedGeofences = localStorage.getItem('unitGeofences');
      let geofences: UnitGeofence[] = savedGeofences ? JSON.parse(savedGeofences) : [];
      geofences = geofences.filter(f => f.unitId !== unitId);
      localStorage.setItem('unitGeofences', JSON.stringify(geofences));

      setGeofence(null);
      setGeofenceSaveStatus('success');
      setTimeout(() => setGeofenceSaveStatus('idle'), 2000);
    } catch (e) {
      setGeofenceSaveStatus('error');
      setTimeout(() => setGeofenceSaveStatus('idle'), 3000);
    } finally {
      setGeofenceSaving(false);
    }
  };

  const handleGeofenceToggle = (val: boolean) => {
    setGeofenceEnabled(val);
    if (!val) {
      disableGeofence();
    }
  };

  const handleIconUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      setIconSaveStatus('error');
      setTimeout(() => setIconSaveStatus('idle'), 3000);
      return;
    }

    try {
      // Compress to WebP 128x128 ~<100KB typically
      const compressed = await compressImage(file, 128, 'image/webp', 0.8);
      // Hard cap: ~200KB
      const sizeKB = Math.round((compressed.length * 3) / 4 / 1024);
      if (sizeKB > 200) {
        // Try stronger compression
        const compressed2 = await compressImage(file, 96, 'image/webp', 0.7);
        const sizeKB2 = Math.round((compressed2.length * 3) / 4 / 1024);
        if (sizeKB2 > 200) {
          setIconSaveStatus('error');
          setTimeout(() => setIconSaveStatus('idle'), 3000);
          return;
        }
        setIconPreview(compressed2);
      } else {
        setIconPreview(compressed);
      }
    } catch (e) {
      setIconSaveStatus('error');
      setTimeout(() => setIconSaveStatus('idle'), 3000);
    }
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

      const resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, {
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
      const resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, {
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

  const saveAllSettings = async () => {
    setAllSaving(true);
    setAllSaveStatus('idle');
    try {
      const payload: any = {};

      // Nickname
      const trimmedNick = nickname.trim();
      payload.nickname = trimmedNick || null;

      // Icon
      if (iconPreview) {
        payload.unitIcon = {
          unitId,
          iconDataUrl: iconPreview,
          fileName: `icon-${unitId}`,
          lastUpdated: new Date().toISOString()
        };
      }

      // GPS override
      const lat = parseFloat(latitude);
      const lng = parseFloat(longitude);
      if (!isNaN(lat) && !isNaN(lng)) {
        payload.gpsOverride = {
          unitId,
          enabled,
          latitude: lat,
          longitude: lng,
          lastUpdated: new Date().toISOString()
        };
      }

      // Geofence
      const cLat = parseFloat(centerLatitude);
      const cLng = parseFloat(centerLongitude);
      const rY = parseFloat(radiusYards);
      if (geofenceEnabled && !isNaN(cLat) && !isNaN(cLng) && !isNaN(rY) && rY > 0) {
        payload.geofence = {
          unitId,
          enabled: geofenceEnabled,
          centerLatitude: cLat,
          centerLongitude: cLng,
          radiusYards: rY,
          lastUpdated: new Date().toISOString()
        };
      } else {
        payload.geofence = {
          unitId,
          enabled: false,
          lastUpdated: new Date().toISOString()
        };
      }

      // IP config
      if (ipAddress.trim() && port.trim()) {
        payload.ipAddress = ipAddress.trim();
        payload.port = port.trim();
      }

      // Persist combined
      let resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, { method: 'PATCH', body: JSON.stringify(payload) });
      if (!resp.ok) {
        resp = await settingsFetch(`/${encodeURIComponent(unitId)}`, { method: 'PUT', body: JSON.stringify(payload) });
      }
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);

      // Mirror local caches
      // Nicknames
      const existingNicks = localStorage.getItem('unitNicknames');
      let nicknames: UnitNickname[] = existingNicks ? JSON.parse(existingNicks) : [];
      nicknames = nicknames.filter(n => n.unitId !== unitId);
      if (trimmedNick) nicknames.push({ unitId, nickname: trimmedNick, lastUpdated: new Date().toISOString() });
      localStorage.setItem('unitNicknames', JSON.stringify(nicknames));

      // Icons
      if (payload.unitIcon) {
        const existingIcons = localStorage.getItem('unitIcons');
        let icons: UnitIcon[] = existingIcons ? JSON.parse(existingIcons) : [];
        const iIdx = icons.findIndex(i => i.unitId === unitId);
        if (iIdx >= 0) icons[iIdx] = payload.unitIcon; else icons.push(payload.unitIcon);
        localStorage.setItem('unitIcons', JSON.stringify(icons));
      }

      // GPS override
      if (payload.gpsOverride) {
        const savedOverrides = localStorage.getItem('unitGPSOverrides');
        let overrides: UnitGPSOverride[] = savedOverrides ? JSON.parse(savedOverrides) : [];
        overrides = overrides.filter(o => o.unitId !== unitId);
        overrides.push(payload.gpsOverride);
        localStorage.setItem('unitGPSOverrides', JSON.stringify(overrides));
      }

      // Geofence
      if (payload.geofence) {
        const savedGeofences = localStorage.getItem('unitGeofences');
        let geofences: UnitGeofence[] = savedGeofences ? JSON.parse(savedGeofences) : [];
        geofences = geofences.filter(f => f.unitId !== unitId);
        if ((payload.geofence as any).enabled) {
          geofences.push(payload.geofence as UnitGeofence);
        }
        localStorage.setItem('unitGeofences', JSON.stringify(geofences));
      }

      // IP config
      if (payload.ipAddress && payload.port) {
        const savedIPConfigs = localStorage.getItem('unitIPConfigs');
        let ipConfigs: UnitIPConfig[] = savedIPConfigs ? JSON.parse(savedIPConfigs) : [];
        ipConfigs = ipConfigs.filter(c => c.unitId !== unitId);
        ipConfigs.push({
          unitId,
          ipAddress: payload.ipAddress,
          port: payload.port,
          lastUpdated: new Date().toISOString()
        });
        localStorage.setItem('unitIPConfigs', JSON.stringify(ipConfigs));
      }

      setAllSaveStatus('success');
      setTimeout(() => setAllSaveStatus('idle'), 2000);
    } catch (e) {
      setAllSaveStatus('error');
      setTimeout(() => setAllSaveStatus('idle'), 3000);
    } finally {
      setAllSaving(false);
    }
  };

  const saveBuoyConfig = async () => {
    setBuoyConfigSaving(true);
    setBuoyConfigStatus('idle');
    setBuoyConfigError(null);

    try {
      if (!ipAddress || !port) {
        throw new Error('IP address and port required');
      }

      const lat = parseFloat(buoyLat);
      const lon = parseFloat(buoyLon);

      if (isNaN(lat) || isNaN(lon)) {
        throw new Error('Invalid latitude or longitude');
      }

      const payload = {
        buoy: {
          name: buoyName,
          unit_id: buoyId,
          location: {
            region: buoyRegion,
            deployment_site: buoyDeploymentSite,
            lat: lat,
            lon: lon,
          },
        },
        auto_hostname_override: buoyAutoHostname,
      };

      console.log('Saving buoy config with payload:', payload);

      const resp = await authenticatedFetch(
        `/api/unit-buoy-config?ip=${encodeURIComponent(ipAddress)}&port=${encodeURIComponent(port)}`,
        {
          method: 'PUT',
          body: JSON.stringify(payload),
        }
      );

      if (!resp.ok) {
        let errorMessage = `HTTP ${resp.status}`;
        try {
          const errorData = await resp.json();
          console.error('Unit API error response:', errorData);
          if (errorData.details) {
            errorMessage = `${errorData.error || 'Error'}: ${errorData.details}`;
            if (errorData.ip && errorData.port) {
              errorMessage += ` (tried ${errorData.ip}:${errorData.port})`;
            }
          } else if (errorData.detail) {
            errorMessage = errorData.detail;
          } else if (errorData.error) {
            errorMessage = errorData.error;
          } else if (errorData.message) {
            errorMessage = errorData.message;
          }
        } catch (e) {
          // Could not parse error response
        }
        throw new Error(errorMessage);
      }

      console.log('Buoy config save successful:', resp);
      const updatedData = await resp.json();
      const updatedConfig: UnitBuoyConfig = {
        name: updatedData.buoy?.name || '',
        unit_id: updatedData.buoy?.unit_id || '',
        location: {
          region: updatedData.buoy?.location?.region || '',
          deployment_site: updatedData.buoy?.location?.deployment_site || '',
          lat: updatedData.buoy?.location?.lat || 0,
          lon: updatedData.buoy?.location?.lon || 0,
        },
        auto_hostname_override: updatedData.auto_hostname_override || false,
      };

      setBuoyConfig(updatedConfig);
      setBuoyConfigStatus('success');
      setTimeout(() => setBuoyConfigStatus('idle'), 2000);
    } catch (error) {
      console.error('Failed to save buoy config:', error);
      setBuoyConfigError(error instanceof Error ? error.message : 'Failed to save buoy configuration');
      setBuoyConfigStatus('error');
      setTimeout(() => setBuoyConfigStatus('idle'), 3000);
    } finally {
      setBuoyConfigSaving(false);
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

  if (!isConnected) {
    return (
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">Unit Settings</CardTitle>
          <CardDescription>Unit settings and configuration</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-between p-3 bg-amber-50 dark:bg-amber-900/20 rounded-lg border border-amber-200 dark:border-amber-800">
            <div className="text-xs text-amber-800 dark:text-amber-200">
              {extStatus === 'checking' ? 'Checking connection…' : 'Settings server not available.'}
              {extDetails && (
                <div className="mt-1 text-[11px] opacity-80">
                  Base: {extDetails.base} · health_status: {String(extDetails.health_status)}
                </div>
              )}
            </div>
            <Button onClick={refreshExternalHealth} size="sm" variant="outline" className="text-xs">Retry</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader className="pb-4">
        <CardTitle className="text-lg">Unit Settings</CardTitle>
        <CardDescription>Configure GPS override, IP address, and system access for {unitId}</CardDescription>
      </CardHeader>
      
      <CardContent className="space-y-4">
        {/* Master Save */}
        <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-lg border">
          <div className="text-xs text-slate-600 dark:text-slate-300">
            Apply all settings (nickname, icon, GPS override, geofence, IP) for {unitId}
          </div>
          <Button onClick={saveAllSettings} disabled={allSaving} size="sm" className="text-xs">
            <Save className="w-3 h-3 mr-1" /> {allSaving ? 'Saving...' : 'Save All'}
          </Button>
        </div>

        <Separator />

        {/* Buoy Configuration Section */}
        {buoyConfig || buoyConfigLoading ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <Globe className="h-4 w-4" />
                <Label className="font-medium">Buoy Configuration</Label>
                {buoyConfig && <Badge variant="secondary" className="text-xs">Loaded</Badge>}
              </div>
            </div>

            {buoyConfigLoading && (
              <div className="flex items-center space-x-2 p-3 bg-blue-50 dark:bg-blue-900/20 rounded-lg">
                <div className="animate-spin w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full"></div>
                <span className="text-xs text-blue-700 dark:text-blue-300">Loading buoy configuration...</span>
              </div>
            )}

            {buoyConfigError && !buoyConfigLoading && (
              <Alert variant="destructive" className="py-2">
                <AlertTriangle className="h-3 w-3" />
                <AlertDescription className="text-xs">{buoyConfigError}</AlertDescription>
              </Alert>
            )}

            {buoyConfig && !buoyConfigLoading && (
              <div className="space-y-3 pl-6">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Buoy ID</Label>
                    <Input
                      value={buoyId}
                      onChange={(e) => setBuoyId(e.target.value)}
                      placeholder="e.g., custom-buoy-01"
                      className="text-xs"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Buoy Name</Label>
                    <Input
                      value={buoyName}
                      onChange={(e) => setBuoyName(e.target.value)}
                      placeholder="e.g., Test Custom Buoy"
                      className="text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Region</Label>
                    <Input
                      value={buoyRegion}
                      onChange={(e) => setBuoyRegion(e.target.value)}
                      placeholder="e.g., US"
                      className="text-xs"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Deployment Site</Label>
                    <Input
                      value={buoyDeploymentSite}
                      onChange={(e) => setBuoyDeploymentSite(e.target.value)}
                      placeholder="e.g., TEST"
                      className="text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Latitude</Label>
                    <Input
                      type="number"
                      value={buoyLat}
                      onChange={(e) => setBuoyLat(e.target.value)}
                      placeholder="e.g., 33"
                      className="text-xs"
                      step="0.0001"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Longitude</Label>
                    <Input
                      type="number"
                      value={buoyLon}
                      onChange={(e) => setBuoyLon(e.target.value)}
                      placeholder="e.g., -80"
                      className="text-xs"
                      step="0.0001"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-800 rounded-lg border">
                  <div className="space-y-1">
                    <Label className="text-xs font-medium">Auto Hostname Override</Label>
                    <p className="text-xs text-muted-foreground">
                      {buoyAutoHostname ? 'Enabled - ID and unit_id auto-set from hostname' : 'Disabled'}
                    </p>
                  </div>
                  <Switch checked={buoyAutoHostname} onCheckedChange={setBuoyAutoHostname} />
                </div>

                <div className="flex items-center justify-between">
                  <div className="flex items-center space-x-2">
                    {buoyConfigStatus === 'success' && (
                      <div className="flex items-center space-x-1 text-green-600 dark:text-green-400">
                        <CheckCircle className="h-3 w-3" />
                        <span className="text-xs">Saved</span>
                      </div>
                    )}
                    {buoyConfigStatus === 'error' && (
                      <div className="flex items-center space-x-1 text-red-600 dark:text-red-400">
                        <AlertTriangle className="h-3 w-3" />
                        <span className="text-xs">Error</span>
                      </div>
                    )}
                  </div>
                  <Button
                    onClick={saveBuoyConfig}
                    disabled={buoyConfigSaving || !buoyId || !buoyName || !buoyRegion || !buoyDeploymentSite || !buoyLat || !buoyLon}
                    size="sm"
                    className="text-xs"
                  >
                    {buoyConfigSaving ? 'Saving...' : 'Save Buoy Config'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        ) : null}

        {buoyConfig && <Separator />}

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
            <Switch checked={geofenceEnabled} onCheckedChange={handleGeofenceToggle} />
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

        {/* Buoy Configuration Section */}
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
        {(saveStatus === 'success' || ipSaveStatus === 'success' || geofenceSaveStatus === 'success' || allSaveStatus === 'success') && (
          <Alert className="py-2">
            <CheckCircle className="h-3 w-3" />
            <AlertDescription className="text-xs">Settings saved successfully</AlertDescription>
          </Alert>
        )}

        {(saveStatus === 'error' || ipSaveStatus === 'error' || geofenceSaveStatus === 'error' || allSaveStatus === 'error') && (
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
