import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Loader2, Settings, Save, RefreshCw, ExternalLink, ArrowLeft } from 'lucide-react';
import { TideConfigForm } from '@/components/system-config/TideConfigForm';
import { LoggingConfigForm } from '@/components/system-config/LoggingConfigForm';
import { useSystemConfig } from '@/hooks/useSystemConfig';
import { Link } from 'react-router-dom';
import { useDarkModeContext } from '@/contexts/DarkModeContext';

export default function SystemConfig() {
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
  const { isDarkMode } = useDarkModeContext();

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
      <div className="flex items-center justify-center min-h-screen bg-slate-50 dark:bg-slate-900">
        <div className="flex items-center space-x-2">
          <Loader2 className="h-6 w-6 animate-spin" />
          <span className="text-slate-900 dark:text-slate-100">Loading system configuration...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="container mx-auto py-8 space-y-6 bg-slate-50 dark:bg-slate-900 min-h-screen">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <Settings className="h-8 w-8" />
          <div>
            <h1 className="text-3xl font-bold">System Configuration</h1>
            <p className="text-muted-foreground">
              Manage system settings and configurations via REST API
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <Link to="/">
            <Button variant="outline" size="sm" className="flex items-center space-x-2">
              <ArrowLeft className="h-4 w-4" />
              <span>Back to Dashboard</span>
            </Button>
          </Link>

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
            Configuration saved successfully!
          </AlertDescription>
        </Alert>
      )}

      {saveStatus === 'error' && (
        <Alert variant="destructive">
          <AlertDescription>
            Failed to save configuration. Please try again.
          </AlertDescription>
        </Alert>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Configuration Management</CardTitle>
          <CardDescription>
            Configure system settings through the REST API endpoints
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid w-full grid-cols-2">
              <TabsTrigger value="tide" className="flex items-center space-x-2">
                <span>Tide Settings</span>
                {tideConfig && <span className="text-green-600">●</span>}
              </TabsTrigger>
              <TabsTrigger value="logging" className="flex items-center space-x-2">
                <span>Logging Settings</span>
                {loggingConfig ? (
                  <span className="text-green-600">●</span>
                ) : (
                  <span className="text-orange-500">●</span>
                )}
              </TabsTrigger>
            </TabsList>
            
            <TabsContent value="tide" className="mt-6">
              <TideConfigForm
                config={tideConfig}
                onSave={(data) => handleSave('tide', data)}
                saving={saveStatus === 'saving'}
              />
            </TabsContent>
            
            <TabsContent value="logging" className="mt-6">
              {loggingConfig === null ? (
                <Card>
                  <CardHeader>
                    <CardTitle>Logging Configuration</CardTitle>
                    <CardDescription>
                      Logging configuration endpoint is currently unavailable
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Alert>
                      <AlertDescription>
                        <div className="space-y-2">
                          <div className="font-medium">Logging Service Unavailable</div>
                          <div>The logging configuration endpoint is returning an internal server error.</div>
                          <div className="text-sm mt-2">
                            <strong>This is not critical:</strong> The tide configuration is working properly.
                            The logging endpoint at <code>localhost:8000/api/v1/logging/settings</code> may need
                            to be fixed on the external API server.
                          </div>
                        </div>
                      </AlertDescription>
                    </Alert>
                  </CardContent>
                </Card>
              ) : (
                <LoggingConfigForm
                  config={loggingConfig}
                  onSave={(data) => handleSave('logging', data)}
                  saving={saveStatus === 'saving'}
                />
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
}
