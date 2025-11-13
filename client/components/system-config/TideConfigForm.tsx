import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Save, Loader2, ExternalLink } from 'lucide-react';
import { Separator } from '@/components/ui/separator';
import { TideConfiguration } from '@shared/system-config';

interface TideConfigFormProps {
  config: TideConfiguration | null;
  onSave: (data: any) => void;
  saving: boolean;
  onChange?: (data: TideConfiguration) => void;
}

export function TideConfigForm({ config, onSave, saving, onChange }: TideConfigFormProps) {
  const [formData, setFormData] = useState<TideConfiguration | null>(null);

  useEffect(() => {
    if (config) {
      // Ensure sensors object exists with defaults
      const normalizedConfig = {
        ...config,
        sensors: config.sensors || {
          gps: false,
          humidity: false,
          weather: false,
          anemometer: false,
          voltage: false,
          ping: false,
          weather_station: 0,
          rx_live_serial_number: 0,
          rx_live: false,
          ais_adsb: false,
          ais_adsb_scan_duration: 0,
          battery_voltage_m: 0,
          battery_voltage_b: 0,
        }
      };
      setFormData(normalizedConfig as TideConfiguration);
    }
  }, [config]);

  // Guard against null/undefined config
  if (!formData || !formData.sensors) {
    return (
      <div className="p-4 bg-slate-100 dark:bg-slate-800 rounded-lg text-center text-slate-600 dark:text-slate-400">
        <p>Waiting for configuration data to load...</p>
      </div>
    );
  }

  const handleInputChange = (path: string, value: any) => {
    setFormData((prev: any) => {
      if (!prev) return null;

      const keys = path.split('.');
      const newData = { ...prev };
      let current = newData;

      for (let i = 0; i < keys.length - 1; i++) {
        current[keys[i]] = { ...current[keys[i]] };
        current = current[keys[i]];
      }

      current[keys[keys.length - 1]] = value;

      // Propagate change to parent if handler provided
      setTimeout(() => {
        if (typeof onChange === 'function') {
          try { onChange(newData); } catch (e) { /* ignore */ }
        }
      }, 0);

      return newData;
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (formData) {
      onSave(formData);
    }
  };

  if (!config || !formData) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="text-center text-muted-foreground">
            No tide configuration available
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between">
          Tide Configuration
          <a 
            href="http://localhost:8000/docs" 
            target="_blank" 
            rel="noopener noreferrer"
            className="text-sm text-blue-600 hover:text-blue-800 flex items-center space-x-1"
          >
            <ExternalLink className="h-4 w-4" />
            <span>View API Docs</span>
          </a>
        </CardTitle>
        <CardDescription>
          Configure tide-related system settings and sensor parameters
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Basic Configuration */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium">Basic Configuration</h3>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name">Name</Label>
                <Input
                  id="name"
                  value={formData.name || ''}
                  onChange={(e) => handleInputChange('name', e.target.value || null)}
                  placeholder="Device name"
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="role">Role</Label>
                <Input
                  id="role"
                  value={formData.role}
                  onChange={(e) => handleInputChange('role', e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="use_serial">Use Serial</Label>
                <Switch
                  id="use_serial"
                  checked={formData.use_serial}
                  onCheckedChange={(checked) => handleInputChange('use_serial', checked)}
                />
              </div>
              
              <div className="flex items-center justify-between">
                <Label htmlFor="debug">Debug Mode</Label>
                <Switch
                  id="debug"
                  checked={formData.debug}
                  onCheckedChange={(checked) => handleInputChange('debug', checked)}
                />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <Label htmlFor="use_fahrenheit">Use Fahrenheit</Label>
              <Switch
                id="use_fahrenheit"
                checked={formData.use_fahrenheit}
                onCheckedChange={(checked) => handleInputChange('use_fahrenheit', checked)}
              />
            </div>

            <div className="flex items-center justify-between">
              <Label htmlFor="grafana">Grafana Integration</Label>
              <Switch
                id="grafana"
                checked={formData.grafana}
                onCheckedChange={(checked) => handleInputChange('grafana', checked)}
              />
            </div>
          </div>

          <Separator />

          {/* Timing Configuration */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium">Timing Settings</h3>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="serial_read_delay">Serial Read Delay (ms)</Label>
                <Input
                  id="serial_read_delay"
                  type="number"
                  value={formData.serial_read_delay}
                  onChange={(e) => handleInputChange('serial_read_delay', parseInt(e.target.value) || 0)}
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="checkin_delay">Check-in Delay (s)</Label>
                <Input
                  id="checkin_delay"
                  type="number"
                  value={formData.checkin_delay}
                  onChange={(e) => handleInputChange('checkin_delay', parseInt(e.target.value) || 0)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="setting_refresh">Setting Refresh (s)</Label>
                <Input
                  id="setting_refresh"
                  type="number"
                  value={formData.setting_refresh}
                  onChange={(e) => handleInputChange('setting_refresh', parseInt(e.target.value) || 0)}
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="timeout_seconds">Timeout (s)</Label>
                <Input
                  id="timeout_seconds"
                  type="number"
                  value={formData.timeout_seconds}
                  onChange={(e) => handleInputChange('timeout_seconds', parseInt(e.target.value) || 0)}
                />
              </div>
            </div>
          </div>

          <Separator />

          {/* Sensor Configuration */}
          <div className="space-y-4">
            <h3 className="text-lg font-medium">Sensor Configuration</h3>
            
            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="sensors.gps">GPS</Label>
                <Switch
                  id="sensors.gps"
                  checked={formData.sensors.gps}
                  onCheckedChange={(checked) => handleInputChange('sensors.gps', checked)}
                />
              </div>
              
              <div className="flex items-center justify-between">
                <Label htmlFor="sensors.humidity">Humidity</Label>
                <Switch
                  id="sensors.humidity"
                  checked={formData.sensors.humidity}
                  onCheckedChange={(checked) => handleInputChange('sensors.humidity', checked)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="sensors.weather">Weather</Label>
                <Switch
                  id="sensors.weather"
                  checked={formData.sensors.weather}
                  onCheckedChange={(checked) => handleInputChange('sensors.weather', checked)}
                />
              </div>
              
              <div className="flex items-center justify-between">
                <Label htmlFor="sensors.anemometer">Anemometer</Label>
                <Switch
                  id="sensors.anemometer"
                  checked={formData.sensors.anemometer}
                  onCheckedChange={(checked) => handleInputChange('sensors.anemometer', checked)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="sensors.voltage">Voltage</Label>
                <Switch
                  id="sensors.voltage"
                  checked={formData.sensors.voltage}
                  onCheckedChange={(checked) => handleInputChange('sensors.voltage', checked)}
                />
              </div>
              
              <div className="flex items-center justify-between">
                <Label htmlFor="sensors.ping">Ping</Label>
                <Switch
                  id="sensors.ping"
                  checked={formData.sensors.ping}
                  onCheckedChange={(checked) => handleInputChange('sensors.ping', checked)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="sensors.weather_station">Weather Station</Label>
                <Input
                  id="sensors.weather_station"
                  type="number"
                  value={formData.sensors.weather_station}
                  onChange={(e) => handleInputChange('sensors.weather_station', parseInt(e.target.value) || 0)}
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="sensors.rx_live_serial_number">RX Live Serial Number</Label>
                <Input
                  id="sensors.rx_live_serial_number"
                  type="number"
                  value={formData.sensors.rx_live_serial_number}
                  onChange={(e) => handleInputChange('sensors.rx_live_serial_number', parseInt(e.target.value) || 0)}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="flex items-center justify-between">
                <Label htmlFor="sensors.rx_live">RX Live</Label>
                <Switch
                  id="sensors.rx_live"
                  checked={formData.sensors.rx_live}
                  onCheckedChange={(checked) => handleInputChange('sensors.rx_live', checked)}
                />
              </div>
              
              <div className="flex items-center justify-between">
                <Label htmlFor="sensors.ais_adsb">AIS ADSB</Label>
                <Switch
                  id="sensors.ais_adsb"
                  checked={formData.sensors.ais_adsb}
                  onCheckedChange={(checked) => handleInputChange('sensors.ais_adsb', checked)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="sensors.ais_adsb_scan_duration">AIS ADSB Scan Duration (s)</Label>
              <Input
                id="sensors.ais_adsb_scan_duration"
                type="number"
                value={formData.sensors.ais_adsb_scan_duration}
                onChange={(e) => handleInputChange('sensors.ais_adsb_scan_duration', parseInt(e.target.value) || 0)}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="sensors.battery_voltage_m">Battery Voltage M</Label>
                <Input
                  id="sensors.battery_voltage_m"
                  type="number"
                  step="0.1"
                  value={formData.sensors.battery_voltage_m}
                  onChange={(e) => handleInputChange('sensors.battery_voltage_m', parseFloat(e.target.value) || 0)}
                />
              </div>
              
              <div className="space-y-2">
                <Label htmlFor="sensors.battery_voltage_b">Battery Voltage B</Label>
                <Input
                  id="sensors.battery_voltage_b"
                  type="number"
                  step="0.1"
                  value={formData.sensors.battery_voltage_b}
                  onChange={(e) => handleInputChange('sensors.battery_voltage_b', parseFloat(e.target.value) || 0)}
                />
              </div>
            </div>
          </div>
          
        </form>
      </CardContent>
    </Card>
  );
}
