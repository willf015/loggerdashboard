import { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertCircle, RefreshCw, AlertTriangle, Info } from 'lucide-react';
import { toast } from 'sonner';
import { ChannelRuleDisplay } from './ChannelRuleDisplay';

interface PreviewResponse {
  previews: {
    detection?: {
      channel: string;
      data_source: string;
      fields_included: string[];
      message: any;
      data_freshness: string;
    };
  };
}

interface DetectionsTabProps {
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

export function DetectionsTab({ unitIPConfig }: DetectionsTabProps) {
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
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

  useEffect(() => {
    const initialize = async () => {
      setLoading(true);
      await loadPreview();
      setLoading(false);
    };

    initialize();

    autoRefreshRef.current = setInterval(loadPreview, 5000);
    return () => {
      if (autoRefreshRef.current) clearInterval(autoRefreshRef.current);
    };
  }, [loadPreview]);

  const detectionMessage = preview?.previews?.detection;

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
          <p className="text-slate-500">Loading detection data...</p>
        </div>
      ) : (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Detections Preview</CardTitle>
            <CardDescription>Real-time preview of detection messages</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {detectionMessage ? (
              <div className="space-y-4">
                {/* Channel Info */}
                <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-700 p-3 rounded text-sm">
                  <span className="text-slate-600 dark:text-slate-400">Channel:</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {detectionMessage.channel}
                  </span>
                </div>

                {/* Data Source */}
                <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-700 p-3 rounded text-sm">
                  <span className="text-slate-600 dark:text-slate-400">Data Source:</span>
                  <span className="font-mono font-semibold text-slate-900 dark:text-slate-100">
                    {detectionMessage.data_source}
                  </span>
                </div>

                {/* Fields Included */}
                <div className="bg-slate-50 dark:bg-slate-700 p-3 rounded">
                  {(() => {
                    const fieldsIncluded = Array.isArray(detectionMessage.fields_included)
                      ? detectionMessage.fields_included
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
                    Example Detection Message:
                  </p>
                  <pre className="bg-slate-900 dark:bg-slate-950 text-slate-50 p-3 rounded text-xs overflow-x-auto font-mono border border-slate-700 dark:border-slate-800 max-h-96">
                    {JSON.stringify(detectionMessage.message, null, 2)}
                  </pre>
                </div>

                {/* Data Freshness */}
                <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-700 p-3 rounded text-xs">
                  <span className="text-slate-600 dark:text-slate-400">Data Quality:</span>
                  <span className="text-slate-900 dark:text-slate-100 italic">
                    {detectionMessage.data_freshness}
                  </span>
                </div>
              </div>
            ) : (
              <div className="flex items-center justify-center p-8 bg-slate-50 dark:bg-slate-800 rounded-lg border border-dashed border-slate-300 dark:border-slate-600">
                <p className="text-slate-500 dark:text-slate-400">No detection data available</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Refresh Button */}
      {!loading && (
        <div className="flex justify-end">
          <Button
            onClick={loadPreview}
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
        channelName="tx_ready:detection"
        unitIPConfig={unitIPConfig}
      />
    </div>
  );
}
