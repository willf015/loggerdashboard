import { useState, useEffect, useCallback, useRef } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { AlertCircle, RefreshCw, AlertTriangle } from 'lucide-react';
import { toast } from 'sonner';
import { AlertConfigPanel } from './AlertConfigPanel';
import { MinimalStatusTab } from './MinimalStatusTab';
import { FullStatusTab } from './FullStatusTab';
import { SensorTab } from './SensorTab';
import { DetectionsTab } from './DetectionsTab';

interface PreviewResponse {
  filters_applied: any;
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


export function AggregatorTab({ unitId, unitIPConfig }: AggregatorTabProps) {
  const [loading, setLoading] = useState(true);
  const [preview, setPreview] = useState<PreviewResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'minimal' | 'full' | 'sensor' | 'alerts' | 'detection'>('minimal');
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
        <button
          onClick={() => setActiveTab('detection')}
          className={`px-4 py-2 text-sm font-medium transition-colors whitespace-nowrap ${
            activeTab === 'detection'
              ? 'border-b-2 border-blue-600 text-blue-600'
              : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          Detections
        </button>
      </div>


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

      {/* Detections Tab */}
      {activeTab === 'detection' && (
        <DetectionsTab unitIPConfig={unitIPConfig} />
      )}
    </div>
  );
}
