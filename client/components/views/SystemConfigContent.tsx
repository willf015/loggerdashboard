import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Loader2, Settings, Save, RefreshCw, ExternalLink } from 'lucide-react';
import { TideConfigForm } from '@/components/system-config/TideConfigForm';
import { LoggingConfigForm } from '@/components/system-config/LoggingConfigForm';
import { useSystemConfig } from '@/hooks/useSystemConfig';

export default function SystemConfigContent() {
  const {
    tideConfig,
    loggingConfig,
    loading,
    error,
    updateTideConfig,
    updateLoggingConfig,
    refetch
  } = useSystemConfig();

  const [activeTab, setActiveTab] = useState('tide');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'success' | 'error'>('idle');

  const handleSave = async (type: 'tide' | 'logging', data: any) => {
    setSaveStatus('saving');
    try {
      if (type === 'tide') {
        await updateTideConfig(data);
      } else {
        await updateLoggingConfig(data);
      }
      setSaveStatus('success');
      setTimeout(() => setSaveStatus('idle'), 2000);
    } catch (err) {
      setSaveStatus('error');
      setTimeout(() => setSaveStatus('idle'), 3000);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="flex items-center space-x-2 text-slate-900 dark:text-slate-100">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span>Loading system configuration...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Settings className="h-8 w-8 text-slate-900 dark:text-slate-100" />
          <div>
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">System Configuration</h1>
            <p className="text-slate-600 dark:text-slate-400">
              Manage system settings and configurations via REST API
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <a
            href="http://localhost:8000/docs"
            target="_blank"
            rel="noopener noreferrer"
          >
            <Button variant="outline" size="sm" className="flex items-center space-x-2">
              <ExternalLink className="h-4 w-4" />
              <span>API Docs</span>
            </Button>
          </a>

          <Button
            onClick={refetch}
            variant="outline"
            size="sm"
            disabled={loading}
          >
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>
      </div>

      {error && (
        <Alert variant="destructive">
          <AlertDescription>
            <div className="space-y-2">
              <div className="font-medium">Configuration Service Unavailable</div>
              <div>{error}</div>
              {error.includes('localhost:8000') && (
                <div className="text-sm mt-2">
                  <strong>To resolve this:</strong>
                  <ul className="list-disc list-inside mt-1 space-y-1">
                    <li>Ensure the REST API server is running on localhost:8000</li>
                    <li>Check that the endpoints /api/v1/tide/settings and /api/v1/logging/settings are available</li>
                    <li>Verify the OpenAPI specification is accessible at localhost:8000/openapi.json</li>
                  </ul>
                </div>
              )}
            </div>
          </AlertDescription>
        </Alert>
      )}

      {saveStatus === 'success' && (
        <Alert>
          <AlertDescription>
            <div className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-green-500 rounded-full"></div>
              <span>Configuration saved successfully!</span>
            </div>
          </AlertDescription>
        </Alert>
      )}

      {saveStatus === 'error' && (
        <Alert variant="destructive">
          <AlertDescription>
            Failed to save configuration. Please check the API connection and try again.
          </AlertDescription>
        </Alert>
      )}

      {/* Configuration Tabs */}
      <Card>
        <CardHeader>
          <CardTitle>Configuration Management</CardTitle>
          <CardDescription>
            Configure system settings and parameters through the REST API interface
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="tide">Tide Configuration</TabsTrigger>
              <TabsTrigger value="logging">Logging Configuration</TabsTrigger>
            </TabsList>

            <TabsContent value="tide" className="space-y-4">
              <div className="border rounded-lg p-4 dark:border-slate-700">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-medium text-slate-900 dark:text-slate-100">Tide System Settings</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400">Configure tide monitoring parameters and thresholds</p>
                  </div>
                  <Button
                    onClick={() => handleSave('tide', tideConfig)}
                    disabled={saveStatus === 'saving'}
                    size="sm"
                  >
                    {saveStatus === 'saving' ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4 mr-2" />
                        Save Changes
                      </>
                    )}
                  </Button>
                </div>
                {tideConfig ? (
                  <TideConfigForm
                    config={tideConfig}
                    onSave={(data) => handleSave('tide', data)}
                    saving={saveStatus === 'saving'}
                  />
                ) : (
                  <div className="text-center py-8 text-slate-500 dark:text-slate-400">
                    No tide configuration data available
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="logging" className="space-y-4">
              <div className="border rounded-lg p-4 dark:border-slate-700">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-medium text-slate-900 dark:text-slate-100">Logging Configuration</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-400">Configure logging levels and output settings</p>
                  </div>
                  <Button
                    onClick={() => handleSave('logging', loggingConfig)}
                    disabled={saveStatus === 'saving'}
                    size="sm"
                  >
                    {saveStatus === 'saving' ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      <>
                        <Save className="w-4 h-4 mr-2" />
                        Save Changes
                      </>
                    )}
                  </Button>
                </div>
                {loggingConfig ? (
                  <LoggingConfigForm
                    config={loggingConfig}
                    onSave={(data) => handleSave('logging', data)}
                    saving={saveStatus === 'saving'}
                  />
                ) : (
                  <div className="text-center py-8 text-slate-500 dark:text-slate-400">
                    No logging configuration data available
                  </div>
                )}
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
