import { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertCircle, RefreshCw, AlertTriangle, Info } from 'lucide-react';
import { toast } from 'sonner';
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion';
import { ChannelRuleDisplay } from './ChannelRuleDisplay';

interface PresetFieldsData {
  system_data_fields?: {
    categories: {
      [categoryName: string]: {
        [fieldKey: string]: string;
      };
    };
    observed: string[];
    used_by: string[];
    note?: string;
  };
  sensor_data_fields?: {
    categories: {
      [categoryName: string]: {
        [fieldKey: string]: string;
      };
    };
    observed: string[];
    used_by: string[];
    note?: string;
  };
}

interface PreviewResponse {
  previews: {
    status_minimal: {
      channel: string;
      data_source: string;
      fields_included: string[];
      message: any;
      data_freshness: string;
    };
  };
}

interface EncodingOption {
  size_bytes: number;
  human_readable: string;
  compression_ratio?: string;
}

interface EncodingComparisonData {
  comparisons: {
    status_minimal?: {
      json: EncodingOption;
      messagepack: EncodingOption;
      savings_bytes: number;
      savings_human: string;
      configured_encoding: string;
      channel: string;
    };
    status_full?: any;
    sensor_summary?: any;
  };
  note?: string;
}

interface MinimalStatusTabProps {
  unitIPConfig: any;
}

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

// Common communication constraints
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

export function MinimalStatusTab({ unitIPConfig }: MinimalStatusTabProps) {
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [fields, setFields] = useState<PresetFieldsData | null>(null);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [encodingComparison, setEncodingComparison] = useState<EncodingComparisonData | null>(null);
  const [showCompressionData, setShowCompressionData] = useState(false);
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

  const loadFields = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        ip: unitIPConfig.ipAddress,
        port: String(unitIPConfig.port || 8000),
      });
      const response = await fetch(`/api/aggregator/presets/fields?${params}`);
      if (!response.ok) throw new Error('Failed to load preset fields');
      const data = await response.json();
      setFields(data);
      setError(null);
      errorShownRef.current = false;
      return data;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load preset fields';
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
      const response = await fetch(`/api/aggregator/presets/preview?${params}`);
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

  const loadEncodingComparison = useCallback(async () => {
    try {
      const params = new URLSearchParams({
        ip: unitIPConfig.ipAddress,
        port: String(unitIPConfig.port || 8000),
      });
      const response = await fetch(`/api/aggregator/presets/encoding-comparison?${params}`);
      if (!response.ok) throw new Error('Failed to load encoding comparison');
      const data = await response.json();
      setEncodingComparison(data);
      setError(null);
      errorShownRef.current = false;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to load encoding comparison';
      if (!errorShownRef.current) {
        setError(message);
        errorShownRef.current = true;
      }
    }
  }, [unitIPConfig]);

  const handleToggleField = async (field: string, currentEnabled: boolean) => {
    setToggling(true);
    try {
      const params = new URLSearchParams({
        ip: unitIPConfig.ipAddress,
        port: String(unitIPConfig.port || 8000),
        field: field,
        enabled: String(!currentEnabled),
      });
      const response = await fetch(
        `/api/aggregator/presets/toggle?${params}`,
        { method: 'POST' }
      );
      if (!response.ok) throw new Error('Failed to toggle field');

      await loadPreview();
      await loadFields();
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
      await loadFields();
      await loadPreview();
      await loadEncodingComparison();
      setLoading(false);
    };

    initialize();

    autoRefreshRef.current = setInterval(loadPreview, 5000);
    return () => {
      if (autoRefreshRef.current) clearInterval(autoRefreshRef.current);
    };
  }, [loadFields, loadPreview, loadEncodingComparison]);

  const systemDataFields = fields?.system_data_fields;
  const statusMinimalMessage = preview?.previews?.status_minimal;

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
          <p className="text-slate-500">Loading minimal status fields...</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Left Panel: Field Selector */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Minimal Status Fields</CardTitle>
              <CardDescription>Select which fields to include in minimal status messages</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {systemDataFields && (
                <div className="space-y-6">
                  {/* Note about GPS */}
                  {systemDataFields.note && (
                    <div className="text-xs text-slate-500 dark:text-slate-400 italic p-2 bg-slate-50 dark:bg-slate-800 rounded border border-slate-200 dark:border-slate-700">
                      {systemDataFields.note}
                    </div>
                  )}

                  {/* Categories */}
                  {systemDataFields.categories && Object.entries(systemDataFields.categories).length > 0 ? (
                    <Accordion type="single" collapsible className="w-full border-none">
                      {Object.entries(systemDataFields.categories).map(([categoryName, fields]) => (
                        <AccordionItem key={categoryName} value={categoryName} className="border-b border-slate-200 dark:border-slate-700">
                          <AccordionTrigger className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:no-underline py-3">
                            {categoryName}
                          </AccordionTrigger>
                          <AccordionContent className="pb-4">
                            <div className="space-y-3 border-l-2 border-slate-200 dark:border-slate-700 pl-4">
                              {Object.entries(fields).map(([fieldKey, fieldDescription]) => {
                                const fieldsIncluded = Array.isArray(statusMinimalMessage?.fields_included)
                                  ? statusMinimalMessage.fields_included
                                  : [];
                                const isIncluded = fieldsIncluded.includes(fieldKey);
                                return (
                                  <label
                                    key={fieldKey}
                                    className="flex items-start space-x-2 cursor-pointer hover:opacity-80 group"
                                  >
                                    <input
                                      type="checkbox"
                                      checked={isIncluded || false}
                                      onChange={() => handleToggleField(fieldKey, isIncluded || false)}
                                      disabled={toggling}
                                      className="w-4 h-4 rounded border-slate-300 dark:border-slate-600 mt-0.5 flex-shrink-0"
                                    />
                                    <div className="flex-1 min-w-0">
                                      <p className="text-sm text-slate-700 dark:text-slate-300 font-medium">
                                        {FIELD_LABELS[fieldKey] || fieldKey}
                                      </p>
                                      <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {fieldDescription}
                                      </p>
                                    </div>
                                  </label>
                                );
                              })}
                            </div>
                          </AccordionContent>
                        </AccordionItem>
                      ))}
                    </Accordion>
                  ) : (
                    <p className="text-sm text-slate-500 dark:text-slate-400">
                      No fields available
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Right Panel: Live Preview */}
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Minimal Status Preview</CardTitle>
              <CardDescription>Real-time preview of the minimal status message</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {statusMinimalMessage ? (
                <div className="space-y-4">
                  {/* Message Size - Prominent Display */}
                  {(() => {
                    const messageSize = getMessageSize(statusMinimalMessage.message);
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
                      <div className={`border rounded-lg p-4 ${bgColor}`}>
                        <div className="flex items-center justify-between mb-3">
                          <div className="flex items-center gap-2">
                            <Info className="w-5 h-5" />
                            <span className={`font-semibold ${textColor}`}>Message Size</span>
                          </div>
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
                    );
                  })()}

                  {/* Compression Toggle */}
                  {encodingComparison?.comparisons?.status_minimal && (
                    <div className="flex items-center space-x-3 p-3 bg-slate-50 dark:bg-slate-700 rounded-lg">
                      <input
                        type="checkbox"
                        id="compression-toggle"
                        checked={showCompressionData}
                        onChange={(e) => setShowCompressionData(e.target.checked)}
                        className="w-4 h-4 rounded border-slate-300 dark:border-slate-600"
                      />
                      <label htmlFor="compression-toggle" className="text-sm font-medium text-slate-700 dark:text-slate-300 cursor-pointer">
                        Show compression options
                      </label>
                    </div>
                  )}

                  {/* Encoding Comparison */}
                  {showCompressionData && encodingComparison?.comparisons?.status_minimal && (
                    <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg p-4">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 mb-3">
                        Message Size with Compression
                      </p>
                      <div className="space-y-3">
                        {Object.entries(encodingComparison.comparisons.status_minimal).map(([encoding, data]) => {
                          if (typeof data !== 'object' || !('size_bytes' in data)) return null;

                          const encodingData = data as EncodingOption;
                          const originalSize = encodingComparison.comparisons.status_minimal?.json.size_bytes || getMessageSize(statusMinimalMessage.message);
                          const isConfigured = encodingComparison.comparisons.status_minimal?.configured_encoding === encoding;

                          return (
                            <div key={encoding} className={`space-y-2 p-3 rounded ${
                              isConfigured ? 'bg-blue-50 dark:bg-blue-900/30 border border-blue-200 dark:border-blue-700' : 'bg-white dark:bg-slate-700'
                            }`}>
                              <div className="flex items-center justify-between text-sm">
                                <div className="flex items-center gap-2">
                                  <span className="text-slate-700 dark:text-slate-300 font-medium capitalize">
                                    {encoding}
                                  </span>
                                  {isConfigured && (
                                    <span className="text-xs bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 px-2 py-0.5 rounded-full font-semibold">
                                      Configured
                                    </span>
                                  )}
                                </div>
                                <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                                  {encodingData.human_readable}
                                </span>
                              </div>
                              {encodingData.compression_ratio && (
                                <p className="text-xs text-slate-600 dark:text-slate-400">
                                  Compression ratio: {encodingData.compression_ratio}
                                </p>
                              )}
                              <div className="flex items-center gap-2 text-xs">
                                <div className="flex-1 bg-slate-200 dark:bg-slate-600 rounded-full h-1.5 overflow-hidden">
                                  <div
                                    className="h-full bg-blue-500"
                                    style={{
                                      width: `${Math.min((encodingData.size_bytes / originalSize) * 100, 100)}%`,
                                    }}
                                  />
                                </div>
                                <span className="text-slate-600 dark:text-slate-400 min-w-max">
                                  {encoding === 'json' ? '(baseline)' : `↓ ${encodingComparison.comparisons.status_minimal?.savings_human}`}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {encodingComparison.note && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-3 italic">
                          {encodingComparison.note}
                        </p>
                      )}
                    </div>
                  )}

                  {/* Channel Info */}
                  <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-700 p-3 rounded text-sm">
                    <span className="text-slate-600 dark:text-slate-400">Channel:</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {statusMinimalMessage.channel}
                    </span>
                  </div>

                  {/* Data Source */}
                  <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-700 p-3 rounded text-sm">
                    <span className="text-slate-600 dark:text-slate-400">Data Source:</span>
                    <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                      {statusMinimalMessage.data_source}
                    </span>
                  </div>

                  {/* Fields Included */}
                  <div className="bg-slate-50 dark:bg-slate-700 p-3 rounded">
                    {(() => {
                      const fieldsIncluded = Array.isArray(statusMinimalMessage.fields_included)
                        ? statusMinimalMessage.fields_included
                        : [];
                      return (
                        <>
                          <p className="text-sm text-slate-600 dark:text-slate-400 font-medium mb-2">
                            Fields Included ({fieldsIncluded.length}):
                          </p>
                          <div className="flex flex-wrap gap-2">
                            {fieldsIncluded.length > 0 ? (
                              fieldsIncluded.map((field: string) => (
                                <span
                                  key={field}
                                  className="bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 px-3 py-1 rounded text-xs font-medium"
                                >
                                  {FIELD_LABELS[field] || field}
                                </span>
                              ))
                            ) : (
                              <span className="text-slate-500 dark:text-slate-400 text-xs italic">
                                No fields selected
                              </span>
                            )}
                          </div>
                        </>
                      );
                    })()}
                  </div>

                  {/* JSON Preview */}
                  <div className="space-y-2">
                    <p className="text-xs text-slate-600 dark:text-slate-400 font-medium">
                      Example Message:
                    </p>
                    <pre className="bg-slate-900 dark:bg-slate-950 text-slate-50 p-3 rounded text-xs overflow-x-auto font-mono border border-slate-700 dark:border-slate-800 max-h-96">
                      {JSON.stringify(statusMinimalMessage.message, null, 2)}
                    </pre>
                  </div>

                  {/* Data Freshness */}
                  <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-700 p-3 rounded text-xs">
                    <span className="text-slate-600 dark:text-slate-400">Data Quality:</span>
                    <span className="text-slate-900 dark:text-slate-100 italic">
                      {statusMinimalMessage.data_freshness}
                    </span>
                  </div>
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

      {/* Refresh Button */}
      {!loading && (
        <div className="flex justify-end">
          <Button
            onClick={() => {
              loadFields();
              loadPreview();
              loadEncodingComparison();
            }}
            disabled={toggling}
            variant="outline"
            size="sm"
          >
            <RefreshCw className="w-3 h-3 mr-1" />
            Refresh
          </Button>
        </div>
      )}

      {/* Channel Rules Display */}
      <ChannelRuleDisplay
        channelName="tx_ready:status_minimal"
        unitIPConfig={unitIPConfig}
      />
    </div>
  );
}
