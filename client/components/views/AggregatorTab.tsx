import { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertCircle, RefreshCw, CheckCircle, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { AlertConfigPanel } from './AlertConfigPanel';
import { MinimalStatusTab } from './MinimalStatusTab';
import { FullStatusTab } from './FullStatusTab';
import { SensorTab } from './SensorTab';

interface FilterConfig {
  global_enabled_fields: string[];
  per_kit_overrides: {
    [key: string]: {
      enabled: boolean;
      fields: string[];
    };
  };
}

interface PreviewResponse {
  filters_applied: FilterConfig;
  latest_kit_data: {
    [key: string]: {
      registered: boolean;
      last_seen: number;
    };
  };
  message_previews: {
    [key: string]: {
      fields_included: string[] | string;
      example: any;
      channel?: string;
      size?: number;
    };
  };
}

interface AggregatorTabProps {
  unitId: string;
  unitIPConfig: any;
}

const KIT_TYPES = ['core', 'power', 'interface', 'comm', 'mod'];

const FIELD_LABELS: { [key: string]: string } = {
  temp: 'Temperature',
  pressure: 'Pressure',
  humidity: 'Humidity',
  battery_voltage: 'Battery Voltage',
  battery_percent: 'Battery Percent',
  gps: 'GPS',
  rssi: 'Signal Strength',
  snr: 'Signal-to-Noise',
  timestamp: 'Timestamp',
};

const MESSAGE_TYPES = [
  { key: 'tx_ready:alert', label: 'Alert' },
  { key: 'tx_ready:status_minimal', label: 'Minimal' },
  { key: 'tx_ready:status_full', label: 'Full' },
  { key: 'tx_ready:sensor_summary', label: 'Sensor' },
  { key: 'tx_ready:detection', label: 'Detection' },
];

export function AggregatorTab({ unitId, unitIPConfig }: AggregatorTabProps) {
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [filters, setFilters] = useState<FilterConfig | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selectedMessageType, setSelectedMessageType] = useState('tx_ready:status_full');
  const [activeTab, setActiveTab] = useState<'fields' | 'minimal' | 'full' | 'sensor' | 'alerts'>('fields');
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

  const loadFilters = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        ip: unitIPConfig.ipAddress,
        port: String(unitIPConfig.port || 8000),
      });
      const response = await fetch(`/api/aggregator/filters?${params}`);
      if (!response.ok) throw new Error('Failed to load filters');
      const data = await response.json();
      setFilters(data);
      setError(null);
      errorShownRef.current = false;
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load filters';
      if (!errorShownRef.current) {
        setError(message);
        errorShownRef.current = true;
      }
      return null;
    }
  }, [unitIPConfig]);

  const loadPreview = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        ip: unitIPConfig.ipAddress,
        port: String(unitIPConfig.port || 8000),
      });
      const response = await fetch(`/api/aggregator/preview?${params}`);
      if (!response.ok) throw new Error('Failed to load preview');
      const data = await response.json();
      setPreview(data);
      setError(null);
      errorShownRef.current = false;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load preview';
      if (!errorShownRef.current) {
        setError(message);
        errorShownRef.current = true;
      }
    }
  }, [unitIPConfig]);

  const handleToggleField = async (kitType: string, field: string, currentEnabled: boolean) => {
    setToggling(true);
    try {
      const params = new URLSearchParams({
        ip: unitIPConfig.ipAddress,
        port: String(unitIPConfig.port || 8000),
        kit_type: kitType,
        field: field,
        enabled: String(!currentEnabled),
      });
      const response = await fetch(
        `/api/aggregator/filters/toggle?${params}`,
        { method: 'POST' }
      );
      if (!response.ok) throw new Error('Failed to toggle field');

      await loadPreview();
      await loadFilters();
      toast.success('Field updated');
      setError(null);
      errorShownRef.current = false;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to toggle field';
      setError(message);
      errorShownRef.current = true;
      toast.error(message);
    } finally {
      setToggling(false);
    }
  };

  useEffect(() => {
    const initialize = async () => {
      setLoading(true);
      await loadFilters();
      await loadPreview();
      setLoading(false);
    };

    initialize();

    autoRefreshRef.current = setInterval(loadPreview, 5000);
    return () => {
      if (autoRefreshRef.current) clearInterval(autoRefreshRef.current);
    };
  }, [loadFilters, loadPreview]);

  const currentMessage = preview?.message_previews?.[selectedMessageType];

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

      {/* Tab Switcher */}
      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-700 pb-1 overflow-x-auto">
        <button
          onClick={() => setActiveTab('fields')}
          className={`px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
            activeTab === 'fields'
              ? 'border-b-2 border-blue-600 text-blue-600'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          Field Configuration
        </button>
        <button
          onClick={() => setActiveTab('minimal')}
          className={`px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
            activeTab === 'minimal'
              ? 'border-b-2 border-blue-600 text-blue-600'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          Minimal Status
        </button>
        <button
          onClick={() => setActiveTab('full')}
          className={`px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
            activeTab === 'full'
              ? 'border-b-2 border-blue-600 text-blue-600'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          Full Status
        </button>
        <button
          onClick={() => setActiveTab('sensor')}
          className={`px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
            activeTab === 'sensor'
              ? 'border-b-2 border-blue-600 text-blue-600'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          Sensor Summary
        </button>
        <button
          onClick={() => setActiveTab('alerts')}
          className={`px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
            activeTab === 'alerts'
              ? 'border-b-2 border-blue-600 text-blue-600'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          Alerts
        </button>
      </div>

      {/* Field Configuration Tab */}
      {activeTab === 'fields' && (
        <>
          {loading ? (
            <div className="flex items-center justify-center space-x-2 py-12">
              <RefreshCw className="w-5 h-5 animate-spin text-slate-500" />
              <p className="text-slate-500">Loading filters and preview...</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Left Panel: Field Selector */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Field Configuration</CardTitle>
                  <CardDescription>Select which fields to include in messages</CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  {KIT_TYPES.map((kitType) => {
                    const kitConfig = filters?.per_kit_overrides?.[kitType];
                    const kitFields = kitConfig?.fields || [];
                    const isOnline = preview?.latest_kit_data?.[kitType]?.registered;

                    return (
                      <div key={kitType} className="space-y-3">
                        <div className="flex items-center space-x-2">
                          <h3 className="text-sm font-semibold capitalize">{kitType} Kit</h3>
                          <div
                            className={`w-2 h-2 rounded-full flex-shrink-0 ${
                              isOnline ? 'bg-green-500' : 'bg-red-500'
                            }`}
                            title={isOnline ? 'Online' : 'Offline'}
                          />
                          {kitConfig && (
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                              {kitFields.length} fields
                            </span>
                          )}
                        </div>

                        {kitFields && kitFields.length > 0 ? (
                          <div className="space-y-2 pl-2">
                            {kitFields.map((field) => (
                              <label
                                key={field}
                                className="flex items-center space-x-2 cursor-pointer hover:opacity-80"
                              >
                                <input
                                  type="checkbox"
                                  checked={true}
                                  onChange={() => handleToggleField(kitType, field, true)}
                                  disabled={toggling}
                                  className="w-4 h-4 rounded border-slate-300 dark:border-slate-600"
                                />
                                <span className="text-sm text-slate-700 dark:text-slate-300">
                                  {FIELD_LABELS[field] || field}
                                </span>
                              </label>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-slate-500 dark:text-slate-400 pl-2">
                            No fields available
                          </p>
                        )}
                      </div>
                    );
                  })}
                </CardContent>
              </Card>

              {/* Right Panel: Live Preview */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Live Message Preview</CardTitle>
                  <CardDescription>See what will be transmitted</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Message Type Tabs */}
                  <div className="flex flex-wrap gap-2 border-b border-slate-200 dark:border-slate-700 pb-3">
                    {MESSAGE_TYPES.map(({ key, label }) => (
                      <button
                        key={key}
                        onClick={() => setSelectedMessageType(key)}
                        className={`px-3 py-1 rounded-md text-sm font-medium transition-colors ${
                          selectedMessageType === key
                            ? 'bg-blue-600 text-white'
                            : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-600'
                        }`}
                        disabled={toggling}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  {/* Message Preview */}
                  {currentMessage ? (
                    <div className="space-y-3">
                      {/* Message Size */}
                      {currentMessage.size && (
                        <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-700 p-2 rounded text-xs">
                          <span className="text-slate-600 dark:text-slate-400">Message Size:</span>
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {currentMessage.size} bytes
                          </span>
                        </div>
                      )}

                      {/* Fields Included */}
                      {currentMessage.fields_included && (
                        <div className="bg-slate-50 dark:bg-slate-700 p-3 rounded text-xs space-y-2">
                          <p className="text-slate-600 dark:text-slate-400 font-medium">Fields Included:</p>
                          <div className="flex flex-wrap gap-1">
                            {Array.isArray(currentMessage.fields_included) ? (
                              currentMessage.fields_included.map((field: string) => (
                                <span
                                  key={field}
                                  className="bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 px-2 py-1 rounded"
                                >
                                  {FIELD_LABELS[field] || field}
                                </span>
                              ))
                            ) : (
                              <span className="text-slate-600 dark:text-slate-400 italic">
                                {currentMessage.fields_included}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {/* JSON Preview */}
                      <div className="space-y-2">
                        <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                          Example Message:
                        </p>
                        <pre className="bg-slate-900 dark:bg-slate-950 text-slate-50 p-3 rounded text-xs overflow-x-auto font-mono border border-slate-700 dark:border-slate-800">
                          {JSON.stringify(currentMessage.example, null, 2)}
                        </pre>
                      </div>

                      {/* Channel/Routing Info */}
                      {currentMessage.channel && (
                        <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-700 p-2 rounded text-xs">
                          <span className="text-slate-600 dark:text-slate-400">Channel:</span>
                          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                            {currentMessage.channel}
                          </span>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center justify-center p-8 bg-slate-50 dark:bg-slate-800 rounded-lg border border-dashed border-slate-300 dark:border-slate-600">
                      <p className="text-slate-500 dark:text-slate-400">No preview available</p>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>
          )}

          {/* Metadata Footer */}
          {preview && (
            <Card className="bg-slate-50 dark:bg-slate-800">
              <CardContent className="pt-6">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-sm">
                  <div>
                    <p className="text-slate-600 dark:text-slate-400 text-xs">Last Updated</p>
                    <p className="text-slate-900 dark:text-slate-100 font-semibold">
                      {new Date().toLocaleTimeString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-600 dark:text-slate-400 text-xs">Enabled Fields</p>
                    <p className="text-slate-900 dark:text-slate-100 font-semibold">
                      {preview.filters_applied?.global_enabled_fields?.length || 0}
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-600 dark:text-slate-400 text-xs">Kits Online</p>
                    <p className="text-slate-900 dark:text-slate-100 font-semibold">
                      {Object.values(preview.latest_kit_data || {}).filter((k) => k.registered).length}/
                      {Object.keys(preview.latest_kit_data || {}).length}
                    </p>
                  </div>
                  <div className="flex items-center space-x-2">
                    <Button
                      onClick={() => loadPreview()}
                      disabled={toggling}
                      size="sm"
                      variant="outline"
                    >
                      <RefreshCw className="w-3 h-3 mr-1" />
                      Refresh
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </>
      )}

      {/* Minimal Status Tab */}
      {activeTab === 'minimal' && (
        <MinimalStatusTab unitIPConfig={unitIPConfig} />
      )}

      {/* Full Status Tab */}
      {activeTab === 'full' && (
        <FullStatusTab unitIPConfig={unitIPConfig} />
      )}

      {/* Sensor Summary Tab */}
      {activeTab === 'sensor' && (
        <SensorTab unitIPConfig={unitIPConfig} />
      )}

      {/* Alert Configuration Tab */}
      {activeTab === 'alerts' && (
        <AlertConfigPanel unitId={unitId} unitIPConfig={unitIPConfig} />
      )}
    </div>
  );
}
