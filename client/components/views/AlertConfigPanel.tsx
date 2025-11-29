import { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertCircle, RefreshCw, AlertTriangle, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import { ChannelRuleDisplay } from './ChannelRuleDisplay';

interface AlertConfig {
  enabled: boolean;
  field: string;
  condition: string;
  warning_threshold?: number;
  critical_threshold?: number;
  reference_lat?: number;
  reference_lon?: number;
  description: string;
}

interface AlertsData {
  enabled: boolean;
  default_alerts: string[];
  configurations: {
    [key: string]: AlertConfig;
  };
}

interface AlertFieldsData {
  available_fields: string[];
  note: string;
}

interface AlertPreviewResponse {
  previews: {
    alert?: {
      channel: string;
      data_source: string;
      fields_included: string[];
      message: any;
      data_freshness: string;
    };
  };
}

interface AlertConfigPanelProps {
  unitId: string;
  unitIPConfig: any;
}

const ALERT_CONDITIONS = ['greater_than', 'less_than', 'equals', 'not_equals', 'radius_drift'];

const CONDITION_LABELS: { [key: string]: string } = {
  greater_than: 'Greater Than',
  less_than: 'Less Than',
  equals: 'Equals',
  not_equals: 'Not Equals',
  radius_drift: 'GPS Radius Drift',
};

const SIZE_THRESHOLDS = {
  meshtastic: { limit: 240, label: 'Meshtastic LoRa' },
  nbiot: { limit: 1024, label: 'NB-IoT' },
  default: { limit: 512, label: 'Standard' },
};

function getMessageSize(message: any): number {
  return JSON.stringify(message).length;
}

function getSizeStatus(bytes: number): { status: 'ok' | 'warning' | 'critical'; label: string } {
  if (bytes <= SIZE_THRESHOLDS.meshtastic.limit) {
    return { status: 'ok', label: '✓ Fits Meshtastic' };
  }
  if (bytes <= SIZE_THRESHOLDS.nbiot.limit) {
    return { status: 'warning', label: '⚠ Exceeds Meshtastic' };
  }
  return { status: 'critical', label: '✗ Very large message' };
}

export function AlertConfigPanel({ unitId, unitIPConfig }: AlertConfigPanelProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [alerts, setAlerts] = useState<AlertsData | null>(null);
  const [availableFields, setAvailableFields] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isAddingAlert, setIsAddingAlert] = useState(false);
  const [newAlertName, setNewAlertName] = useState('');
  const [selectedAlert, setSelectedAlert] = useState<string | null>(null);
  const [preview, setPreview] = useState<AlertPreviewResponse | null>(null);
  const autoRefreshRef = useRef<NodeJS.Timeout | null>(null);
  const errorShownRef = useRef(false);

  if (!unitIPConfig?.ipAddress) {
    return (
      <div className="flex items-center space-x-3 p-6 bg-yellow-50 dark:bg-yellow-950 border border-yellow-200 dark:border-yellow-800 rounded-lg">
        <AlertCircle className="w-6 h-6 text-yellow-600 dark:text-yellow-400 flex-shrink-0" />
        <div>
          <p className="text-sm font-medium text-yellow-800 dark:text-yellow-300">
            REST API Configuration Required
          </p>
          <p className="text-sm text-yellow-700 dark:text-yellow-400 mt-1">
            Please configure the REST API connection in Unit Settings.
          </p>
        </div>
      </div>
    );
  }

  const loadAlerts = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        ip: unitIPConfig.ipAddress,
        port: String(unitIPConfig.port || 8000),
      });
      const response = await fetch(`/api/aggregator/alerts?${params}`);
      if (!response.ok) throw new Error('Failed to load alerts');
      const data = await response.json();
      setAlerts(data);
      setError(null);
      errorShownRef.current = false;
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load alerts';
      if (!errorShownRef.current) {
        setError(message);
        errorShownRef.current = true;
      }
      return null;
    }
  }, [unitIPConfig]);

  const loadAvailableFields = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        ip: unitIPConfig.ipAddress,
        port: String(unitIPConfig.port || 8000),
      });
      const response = await fetch(`/api/aggregator/alerts/fields?${params}`);
      if (!response.ok) throw new Error('Failed to load available fields');
      const data = await response.json();
      setAvailableFields(data.available_fields || []);
      setError(null);
      errorShownRef.current = false;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load available fields';
      if (!errorShownRef.current) {
        setError(message);
        errorShownRef.current = true;
      }
    }
  }, [unitIPConfig]);

  const loadPreview = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        ip: unitIPConfig.ipAddress,
        port: String(unitIPConfig.port || 8000),
      });
      const response = await fetch(`/api/aggregator/alerts/preview?${params}`);
      if (!response.ok) throw new Error('Failed to load alert preview');
      const data = await response.json();
      setPreview(data);
      setError(null);
      errorShownRef.current = false;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load alert preview';
      if (!errorShownRef.current) {
        setError(message);
        errorShownRef.current = true;
      }
    }
  }, [unitIPConfig]);

  useEffect(() => {
    const initialize = async () => {
      setLoading(true);
      await loadAlerts();
      await loadAvailableFields();
      await loadPreview();
      setLoading(false);
    };

    initialize();

    autoRefreshRef.current = setInterval(() => {
      loadAlerts();
      loadPreview();
    }, 10000);
    return () => {
      if (autoRefreshRef.current) clearInterval(autoRefreshRef.current);
    };
  }, [loadAlerts, loadAvailableFields, loadPreview]);

  const handleToggleGlobalAlerts = async () => {
    if (!alerts) return;
    setSaving(true);
    try {
      const params = new URLSearchParams({
        ip: unitIPConfig.ipAddress,
        port: String(unitIPConfig.port || 8000),
      });
      const response = await fetch(`/api/aggregator/alerts/global-toggle?${params}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: !alerts.enabled }),
      });
      if (!response.ok) throw new Error('Failed to toggle global alerts');

      await loadAlerts();
      toast.success(`Alerts ${!alerts.enabled ? 'enabled' : 'disabled'}`);
      setError(null);
      errorShownRef.current = false;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to toggle global alerts';
      setError(message);
      errorShownRef.current = true;
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleIndividualAlert = async (alertName: string, currentEnabled: boolean) => {
    setSaving(true);
    try {
      const params = new URLSearchParams({
        ip: unitIPConfig.ipAddress,
        port: String(unitIPConfig.port || 8000),
        alert_name: alertName,
        enabled: String(!currentEnabled),
      });
      const response = await fetch(`/api/aggregator/alerts/toggle?${params}`, {
        method: 'POST',
      });
      if (!response.ok) throw new Error('Failed to toggle alert');

      await loadAlerts();
      toast.success(`Alert ${!currentEnabled ? 'enabled' : 'disabled'}`);
      setError(null);
      errorShownRef.current = false;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to toggle alert';
      setError(message);
      errorShownRef.current = true;
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateAlert = async (alertName: string, updatedConfig: Partial<AlertConfig>) => {
    setSaving(true);
    try {
      const params = new URLSearchParams({
        ip: unitIPConfig.ipAddress,
        port: String(unitIPConfig.port || 8000),
        alert_name: alertName,
      });
      const response = await fetch(`/api/aggregator/alerts/custom?${params}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedConfig),
      });
      if (!response.ok) throw new Error('Failed to update alert');

      await loadAlerts();
      toast.success('Alert updated');
      setError(null);
      errorShownRef.current = false;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update alert';
      setError(message);
      errorShownRef.current = true;
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteAlert = async (alertName: string) => {
    if (!confirm(`Delete alert "${alertName}"?`)) return;

    setSaving(true);
    try {
      const params = new URLSearchParams({
        ip: unitIPConfig.ipAddress,
        port: String(unitIPConfig.port || 8000),
        alert_name: alertName,
      });
      const response = await fetch(`/api/aggregator/alerts/custom?${params}`, {
        method: 'DELETE',
      });
      if (!response.ok) throw new Error('Failed to delete alert');

      await loadAlerts();
      toast.success('Alert deleted');
      setError(null);
      errorShownRef.current = false;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete alert';
      setError(message);
      errorShownRef.current = true;
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const handleAddAlert = async () => {
    if (!newAlertName.trim()) {
      toast.error('Alert name is required');
      return;
    }

    setSaving(true);
    try {
      const params = new URLSearchParams({
        ip: unitIPConfig.ipAddress,
        port: String(unitIPConfig.port || 8000),
        alert_name: newAlertName,
      });
      const response = await fetch(`/api/aggregator/alerts/custom?${params}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          field: availableFields[0] || 'temperature',
          condition: 'greater_than',
          warning_threshold: 0,
          critical_threshold: 0,
          description: '',
          enabled: true,
        }),
      });
      if (!response.ok) throw new Error('Failed to create alert');

      await loadAlerts();
      setNewAlertName('');
      setIsAddingAlert(false);
      toast.success('Alert created');
      setError(null);
      errorShownRef.current = false;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create alert';
      setError(message);
      errorShownRef.current = true;
      toast.error(message);
    } finally {
      setSaving(false);
    }
  };

  const selectedAlertConfig = selectedAlert && alerts ? alerts.configurations[selectedAlert] : null;
  const isDefaultAlert = selectedAlert && alerts ? alerts.default_alerts.includes(selectedAlert) : false;

  return (
    <div className="space-y-6">
      {/* Error Display */}
      {error && (
        <div className="p-4 bg-red-50 dark:bg-red-950 border border-red-200 dark:border-red-800 rounded-lg flex items-start space-x-3">
          <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-medium text-red-800 dark:text-red-300">Error</p>
            <p className="text-sm text-red-700 dark:text-red-400 mt-1">{error}</p>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center space-x-2 py-12">
          <RefreshCw className="w-5 h-5 animate-spin text-slate-500" />
          <p className="text-slate-500">Loading alerts...</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Master Alert Control */}
          {alerts && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle>Master Alert Control</CardTitle>
                    <CardDescription>Enable or disable all alerts</CardDescription>
                  </div>
                  <Button
                    onClick={handleToggleGlobalAlerts}
                    disabled={saving}
                    variant={alerts.enabled ? 'default' : 'secondary'}
                    size="sm"
                  >
                    {alerts.enabled ? 'Disable All' : 'Enable All'}
                  </Button>
                </div>
              </CardHeader>
            </Card>
          )}

          {/* Two Column Layout */}
          {alerts && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left Panel: Alerts List */}
              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="text-lg">Alerts</CardTitle>
                      <CardDescription>
                        {Object.keys(alerts.configurations).length} total alerts
                      </CardDescription>
                    </div>
                    <Button
                      onClick={() => setIsAddingAlert(!isAddingAlert)}
                      disabled={saving}
                      size="sm"
                      variant="default"
                    >
                      <Plus className="w-4 h-4 mr-1" />
                      Add
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  {/* Add New Alert Form */}
                  {isAddingAlert && (
                    <div className="border-2 border-dashed border-blue-300 dark:border-blue-700 rounded-lg p-3 bg-blue-50 dark:bg-blue-950 space-y-2 text-sm">
                      <div>
                        <label className="block text-xs font-medium text-slate-900 dark:text-slate-100 mb-1">
                          Alert Name
                        </label>
                        <input
                          type="text"
                          value={newAlertName}
                          onChange={(e) => setNewAlertName(e.target.value)}
                          placeholder="e.g., humidity_high"
                          disabled={saving}
                          className="w-full px-2 py-1.5 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-xs"
                          onKeyPress={(e) => {
                            if (e.key === 'Enter') {
                              handleAddAlert();
                            }
                          }}
                        />
                      </div>
                      <div className="flex gap-1">
                        <Button
                          onClick={handleAddAlert}
                          disabled={saving}
                          size="sm"
                          variant="default"
                        >
                          Create
                        </Button>
                        <Button
                          onClick={() => {
                            setIsAddingAlert(false);
                            setNewAlertName('');
                          }}
                          disabled={saving}
                          size="sm"
                          variant="outline"
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}

                  {/* Alerts List */}
                  <div className="space-y-2 max-h-96 overflow-y-auto">
                    {Object.entries(alerts.configurations).map(([alertName, config]) => {
                      const isDefault = alerts.default_alerts.includes(alertName);
                      const isSelected = selectedAlert === alertName;

                      return (
                        <div
                          key={alertName}
                          onClick={() => setSelectedAlert(alertName)}
                          className={`p-3 rounded-lg border-2 cursor-pointer transition-colors ${
                            isSelected
                              ? 'border-blue-500 bg-blue-50 dark:border-blue-400 dark:bg-blue-950'
                              : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-600'
                          }`}
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={config.enabled}
                              onChange={(e) => {
                                e.stopPropagation();
                                handleToggleIndividualAlert(alertName, config.enabled);
                              }}
                              disabled={saving}
                              className="w-4 h-4 rounded border-slate-300 dark:border-slate-600"
                            />
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="font-medium text-sm text-slate-900 dark:text-slate-100">
                                  {alertName}
                                </p>
                                {isDefault && (
                                  <span className="text-xs bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 px-1.5 py-0.5 rounded">
                                    Default
                                  </span>
                                )}
                              </div>
                              {config.description && (
                                <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-1">
                                  {config.description}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* Right Panel: Alert Details */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">
                    {selectedAlert ? `${selectedAlert} Configuration` : 'Select an Alert'}
                  </CardTitle>
                  <CardDescription>
                    {selectedAlert && `Edit threshold, field, and condition settings`}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {selectedAlertConfig ? (
                    <div className="space-y-4">
                      {/* Enable/Disable */}
                      <div className="flex items-center justify-between p-3 bg-slate-50 dark:bg-slate-700 rounded-lg">
                        <label className="text-sm font-medium text-slate-900 dark:text-slate-100">
                          Enable Alert
                        </label>
                        <input
                          type="checkbox"
                          checked={selectedAlertConfig.enabled}
                          onChange={() =>
                            handleToggleIndividualAlert(selectedAlert, selectedAlertConfig.enabled)
                          }
                          disabled={saving}
                          className="w-4 h-4 rounded border-slate-300 dark:border-slate-600"
                        />
                      </div>

                      {/* Description */}
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2 uppercase">
                          Description
                        </label>
                        <input
                          type="text"
                          value={selectedAlertConfig.description}
                          onChange={(e) =>
                            handleUpdateAlert(selectedAlert, {
                              ...selectedAlertConfig,
                              description: e.target.value,
                            })
                          }
                          disabled={saving}
                          className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
                        />
                      </div>

                      {/* Field and Condition */}
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2 uppercase">
                            Field
                          </label>
                          <select
                            value={selectedAlertConfig.field}
                            onChange={(e) =>
                              handleUpdateAlert(selectedAlert, {
                                ...selectedAlertConfig,
                                field: e.target.value,
                              })
                            }
                            disabled={saving}
                            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
                          >
                            {availableFields.map((field) => (
                              <option key={field} value={field}>
                                {field}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2 uppercase">
                            Condition
                          </label>
                          <select
                            value={selectedAlertConfig.condition}
                            onChange={(e) =>
                              handleUpdateAlert(selectedAlert, {
                                ...selectedAlertConfig,
                                condition: e.target.value,
                              })
                            }
                            disabled={saving}
                            className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
                          >
                            {ALERT_CONDITIONS.map((condition) => (
                              <option key={condition} value={condition}>
                                {CONDITION_LABELS[condition]}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* GPS Drift Specific Fields */}
                      {selectedAlertConfig.condition === 'radius_drift' && (
                        <div className="space-y-3 p-3 bg-amber-50 dark:bg-amber-950 rounded-lg border border-amber-200 dark:border-amber-800">
                          <h4 className="text-sm font-semibold text-amber-900 dark:text-amber-100">Reference Location</h4>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 uppercase">
                                Latitude
                              </label>
                              <input
                                type="number"
                                step="0.0001"
                                value={selectedAlertConfig.reference_lat || ''}
                                onChange={(e) =>
                                  handleUpdateAlert(selectedAlert, {
                                    ...selectedAlertConfig,
                                    reference_lat: parseFloat(e.target.value),
                                  })
                                }
                                disabled={saving}
                                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 uppercase">
                                Longitude
                              </label>
                              <input
                                type="number"
                                step="0.0001"
                                value={selectedAlertConfig.reference_lon || ''}
                                onChange={(e) =>
                                  handleUpdateAlert(selectedAlert, {
                                    ...selectedAlertConfig,
                                    reference_lon: parseFloat(e.target.value),
                                  })
                                }
                                disabled={saving}
                                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Thresholds */}
                      {selectedAlertConfig.condition !== 'radius_drift' && (
                        <div className="space-y-3 p-3 bg-purple-50 dark:bg-purple-950 rounded-lg border border-purple-200 dark:border-purple-800">
                          <h4 className="text-sm font-semibold text-purple-900 dark:text-purple-100">Thresholds</h4>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 uppercase">
                                Warning
                              </label>
                              <input
                                type="number"
                                step="any"
                                value={selectedAlertConfig.warning_threshold || ''}
                                onChange={(e) =>
                                  handleUpdateAlert(selectedAlert, {
                                    ...selectedAlertConfig,
                                    warning_threshold: parseFloat(e.target.value),
                                  })
                                }
                                disabled={saving}
                                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 uppercase">
                                Critical
                              </label>
                              <input
                                type="number"
                                step="any"
                                value={selectedAlertConfig.critical_threshold || ''}
                                onChange={(e) =>
                                  handleUpdateAlert(selectedAlert, {
                                    ...selectedAlertConfig,
                                    critical_threshold: parseFloat(e.target.value),
                                  })
                                }
                                disabled={saving}
                                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* GPS Drift Thresholds */}
                      {selectedAlertConfig.condition === 'radius_drift' && (
                        <div className="space-y-3 p-3 bg-purple-50 dark:bg-purple-950 rounded-lg border border-purple-200 dark:border-purple-800">
                          <h4 className="text-sm font-semibold text-purple-900 dark:text-purple-100">Distance Thresholds (meters)</h4>
                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 uppercase">
                                Warning (m)
                              </label>
                              <input
                                type="number"
                                step="any"
                                value={selectedAlertConfig.warning_threshold || ''}
                                onChange={(e) =>
                                  handleUpdateAlert(selectedAlert, {
                                    ...selectedAlertConfig,
                                    warning_threshold: parseFloat(e.target.value),
                                  })
                                }
                                disabled={saving}
                                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 uppercase">
                                Critical (m)
                              </label>
                              <input
                                type="number"
                                step="any"
                                value={selectedAlertConfig.critical_threshold || ''}
                                onChange={(e) =>
                                  handleUpdateAlert(selectedAlert, {
                                    ...selectedAlertConfig,
                                    critical_threshold: parseFloat(e.target.value),
                                  })
                                }
                                disabled={saving}
                                className="w-full px-3 py-2 border border-slate-300 dark:border-slate-600 rounded-md bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 text-sm"
                              />
                            </div>
                          </div>
                        </div>
                      )}

                      {/* Delete Button */}
                      {!isDefaultAlert && (
                        <Button
                          onClick={() => {
                            handleDeleteAlert(selectedAlert);
                            setSelectedAlert(null);
                          }}
                          disabled={saving}
                          variant="destructive"
                          size="sm"
                          className="w-full"
                        >
                          <X className="w-3 h-3 mr-1" />
                          Delete Alert
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-center p-8 text-slate-500">
                      <p className="text-sm">Select an alert to view and edit its configuration</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* Alert Message Preview */}
          {preview?.previews?.alert && (
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Alert Message Preview</CardTitle>
                <CardDescription>Real-time preview of the alert message</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {(() => {
                  const alertMessage = preview.previews.alert;
                  const messageSize = getMessageSize(alertMessage.message);
                  const sizeStatus = getSizeStatus(messageSize);
                  const bgColor = {
                    ok: 'bg-green-50 dark:bg-green-950 border-green-200 dark:border-green-800',
                    warning: 'bg-yellow-50 dark:bg-yellow-950 border-yellow-200 dark:border-yellow-800',
                    critical: 'bg-red-50 dark:bg-red-950 border-red-200 dark:border-red-800',
                  }[sizeStatus.status];

                  const textColor = {
                    ok: 'text-green-900 dark:text-green-100',
                    warning: 'text-yellow-900 dark:text-yellow-100',
                    critical: 'text-red-900 dark:text-red-100',
                  }[sizeStatus.status];

                  const labelColor = {
                    ok: 'text-green-700 dark:text-green-300',
                    warning: 'text-yellow-700 dark:text-yellow-300',
                    critical: 'text-red-700 dark:text-red-300',
                  }[sizeStatus.status];

                  return (
                    <>
                      {/* Message Size */}
                      <div className={`border rounded-lg p-4 ${bgColor}`}>
                        <div className="flex items-center justify-between mb-3">
                          <span className={`font-semibold ${textColor}`}>Message Size</span>
                          <span className={`text-2xl font-bold font-mono ${textColor}`}>
                            {messageSize} <span className="text-sm">bytes</span>
                          </span>
                        </div>

                        <div className="space-y-2 text-sm">
                          <div className="flex items-center justify-between">
                            <span className={labelColor}>Meshtastic LoRa:</span>
                            <span className={`${messageSize <= SIZE_THRESHOLDS.meshtastic.limit ? 'text-green-700 dark:text-green-300 font-semibold' : 'text-slate-600 dark:text-slate-400'}`}>
                              {messageSize}/{SIZE_THRESHOLDS.meshtastic.limit} bytes
                            </span>
                          </div>
                          <div className="w-full bg-slate-200 dark:bg-slate-700 rounded-full h-2 overflow-hidden">
                            <div
                              className={`h-full ${
                                sizeStatus.status === 'ok'
                                  ? 'bg-green-500'
                                  : sizeStatus.status === 'warning'
                                    ? 'bg-yellow-500'
                                    : 'bg-red-500'
                              }`}
                              style={{
                                width: `${Math.min((messageSize / SIZE_THRESHOLDS.meshtastic.limit) * 100, 100)}%`,
                              }}
                            />
                          </div>
                          <p className={`text-xs font-medium ${labelColor}`}>{sizeStatus.label}</p>
                        </div>
                      </div>

                      {/* Channel Info */}
                      <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-700 p-3 rounded text-sm">
                        <span className="text-slate-600 dark:text-slate-400">Channel:</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {alertMessage.channel}
                        </span>
                      </div>

                      {/* Data Source */}
                      <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-700 p-3 rounded text-sm">
                        <span className="text-slate-600 dark:text-slate-400">Data Source:</span>
                        <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                          {alertMessage.data_source}
                        </span>
                      </div>

                      {/* Fields Included */}
                      <div className="bg-slate-50 dark:bg-slate-700 p-3 rounded">
                        <p className="text-sm text-slate-600 dark:text-slate-400 font-medium mb-2">
                          Fields Included ({alertMessage.fields_included?.length || 0}):
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {alertMessage.fields_included && alertMessage.fields_included.length > 0 ? (
                            alertMessage.fields_included.map((field: string) => (
                              <span
                                key={field}
                                className="bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 px-3 py-1 rounded text-xs font-medium"
                              >
                                {field}
                              </span>
                            ))
                          ) : (
                            <span className="text-slate-500 dark:text-slate-400 text-xs italic">
                              No fields selected
                            </span>
                          )}
                        </div>
                      </div>

                      {/* JSON Preview */}
                      <div className="space-y-2">
                        <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                          Example Alert Message:
                        </p>
                        <pre className="bg-slate-900 dark:bg-slate-950 text-slate-50 p-3 rounded text-xs overflow-x-auto font-mono border border-slate-700 dark:border-slate-800 max-h-96">
                          {JSON.stringify(alertMessage.message, null, 2)}
                        </pre>
                      </div>

                      {/* Data Freshness */}
                      <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-700 p-3 rounded text-xs">
                        <span className="text-slate-600 dark:text-slate-400">Data Quality:</span>
                        <span className="text-slate-900 dark:text-slate-100 italic">
                          {alertMessage.data_freshness}
                        </span>
                      </div>
                    </>
                  );
                })()}
              </CardContent>
            </Card>
          )}

          {/* Refresh Button */}
          <div className="flex justify-end gap-2">
            <Button
              onClick={() => {
                loadAlerts();
                loadPreview();
              }}
              disabled={saving}
              variant="outline"
              size="sm"
            >
              <RefreshCw className="w-3 h-3 mr-1" />
              Refresh
            </Button>
          </div>

          {/* Channel Rules Display */}
          <ChannelRuleDisplay
            channelName="tx_ready:alert"
            unitIPConfig={unitIPConfig}
          />
        </div>
      )}
    </div>
  );
}
