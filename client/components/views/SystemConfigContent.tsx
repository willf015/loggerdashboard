import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { ChromeTabs, ChromeTabsContent, ChromeTabsList, ChromeTabsTrigger } from '@/components/ui/chrome-tabs';
import { Loader2, Settings, Save, RefreshCw, ExternalLink, Check } from 'lucide-react';
import { TideConfigForm } from '@/components/system-config/TideConfigForm';
import { LoggingConfigForm } from '@/components/system-config/LoggingConfigForm';
import { UnitConnectionForm } from '@/components/system-config/UnitConnectionForm';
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

  // Local drafts for detecting unsaved changes
  const [tideDraft, setTideDraft] = useState<any | null>(null);
  const [loggingDraft, setLoggingDraft] = useState<any | null>(null);

  const hasUnsavedChanges = () => {
    const tideBase = tideConfig || {};
    const loggingBase = loggingConfig || {};
    const tideCurrent = tideDraft !== null ? tideDraft : tideBase;
    const loggingCurrent = loggingDraft !== null ? loggingDraft : loggingBase;
    try {
      return JSON.stringify(tideBase) !== JSON.stringify(tideCurrent) || JSON.stringify(loggingBase) !== JSON.stringify(loggingCurrent);
    } catch (e) {
      return false;
    }
  };

  const [activeTab, setActiveTab] = useState('tide');
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'success' | 'error'>('idle');
  const [isConnected, setIsConnected] = useState(false);
  const [hasAttemptedConnection, setHasAttemptedConnection] = useState(false);

  const handleSave = async (type: 'tide' | 'logging', data: any) => {
    setSaveStatus('saving');
    try {
      if (type === 'tide') {
        await updateTideConfig(data);
        setTideDraft(null);
      } else {
        await updateLoggingConfig(data);
        setLoggingDraft(null);
      }
      setSaveStatus('success');
      setTimeout(() => setSaveStatus('idle'), 2000);
    } catch (err) {
      setSaveStatus('error');
      setTimeout(() => setSaveStatus('idle'), 3000);
    }
  };

  const handleConnectionTest = (success: boolean) => {
    setHasAttemptedConnection(true);
    setIsConnected(success);
    if (success) {
      // Refresh configs when connection is successful
      refetch().catch(err => {
        console.error('Failed to refetch configs after connection:', err);
      });
    }
  };

  const handleDisconnect = () => {
    setIsConnected(false);
    setHasAttemptedConnection(false);
  };

  // Warn user about unsaved changes on page unload and internal navigation
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges()) {
        e.preventDefault();
        e.returnValue = 'You have unsaved changes. Are you sure you want to leave?';
        return 'You have unsaved changes. Are you sure you want to leave?';
      }
    };

    const handleLinkClick = (e: MouseEvent) => {
      try {
        const target = e.target as HTMLElement;
        const anchor = target.closest && target.closest('a');
        if (!anchor) return;
        const href = (anchor as HTMLAnchorElement).getAttribute('href');
        if (!href) return;
        // Consider internal navigation (relative paths or same origin)
        const isInternal = href.startsWith('/') || href.startsWith(window.location.origin);
        if (isInternal && hasUnsavedChanges()) {
          const leave = window.confirm('You have unsaved changes. Leave without saving?');
          if (!leave) {
            e.preventDefault();
            e.stopPropagation();
          }
        }
      } catch (err) {
        // ignore
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('click', handleLinkClick, true);

    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('click', handleLinkClick, true);
    };
  }, [tideDraft, loggingDraft, tideConfig, loggingConfig]);

  // Show connection screen if not connected
  if (!isConnected) {
    return (
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Settings className="h-8 w-8 text-slate-900 dark:text-slate-100" />
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">Unit Connection Required</h1>
              <p className="text-slate-600 dark:text-slate-400">
                Connect to a unit before accessing system configuration
              </p>
            </div>
          </div>
        </div>

        {hasAttemptedConnection && !isConnected && (
          <Alert variant="destructive">
            <AlertDescription>
              <div className="space-y-2">
                <div className="font-medium">Connection Failed</div>
                <div>Unable to connect to the unit. Please check the IP address, port, and ensure your REST API container is running.</div>
              </div>
            </AlertDescription>
          </Alert>
        )}

        {/* Connection Form */}
        <div className="max-w-2xl mx-auto">
          <UnitConnectionForm onConnectionTest={handleConnectionTest} />
        </div>

        <div className="text-center text-sm text-slate-500 dark:text-slate-400">
          <p>Once connected, you'll be able to access:</p>
          <ul className="list-disc list-inside mt-2 space-y-1">
            <li>Tide Configuration Settings</li>
            <li>Logging Configuration Settings</li>
            <li>Real-time configuration management</li>
          </ul>
        </div>
      </div>
    );
  }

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
            <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
              System Configuration
            </h1>
            <p className="text-slate-600 dark:text-slate-400">
              Manage system settings and configurations via REST API
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <Button
            onClick={handleDisconnect}
            variant="outline"
            size="sm"
            className="flex items-center space-x-2"
          >
            <Settings className="h-4 w-4" />
            <span>Change Connection</span>
          </Button>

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
      <div className="space-y-4">
        <div className="text-center">
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">Configuration Management</h2>
          <p className="text-slate-600 dark:text-slate-400">
            Configure system settings and parameters through the REST API interface
          </p>
        </div>

        <ChromeTabs value={activeTab} onValueChange={setActiveTab}>
          <ChromeTabsList>
            <ChromeTabsTrigger value="tide">
              Tide Configuration
            </ChromeTabsTrigger>
            <ChromeTabsTrigger value="logging">
              Logging Configuration
            </ChromeTabsTrigger>
          </ChromeTabsList>

          <ChromeTabsContent value="tide">
            <div className="space-y-4">
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>
                    <div className="space-y-2">
                      <div className="font-medium">Unable to connect to unit</div>
                      <div>There was an error communicating with the connected unit.</div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleDisconnect}
                        className="mt-2"
                      >
                        Change Connection
                      </Button>
                    </div>
                  </AlertDescription>
                </Alert>
              )}

              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-lg font-medium text-slate-900 dark:text-slate-100">Tide System Settings</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">Configure tide monitoring parameters and thresholds</p>
                </div>
                <Button
                  onClick={() => handleSave('tide', tideDraft !== null ? tideDraft : tideConfig)}
                  disabled={saveStatus === 'saving' || !hasUnsavedChanges()}
                  size="sm"
                >
                  {saveStatus === 'saving' ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Saving...
                    </>
                  ) : saveStatus === 'success' ? (
                    <>
                      <Check className="w-4 h-4 mr-2 text-green-500" />
                      Saved!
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
                  onChange={(data) => setTideDraft(data)}
                />
              ) : (
                <div className="text-center py-8 text-slate-500 dark:text-slate-400">
                  No tide configuration data available
                </div>
              )}
            </div>
          </ChromeTabsContent>

          <ChromeTabsContent value="logging">
            <div className="space-y-4">
              {error && (
                <Alert variant="destructive">
                  <AlertDescription>
                    <div className="space-y-2">
                      <div className="font-medium">Unable to connect to unit</div>
                      <div>There was an error communicating with the connected unit.</div>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={handleDisconnect}
                        className="mt-2"
                      >
                        Change Connection
                      </Button>
                    </div>
                  </AlertDescription>
                </Alert>
              )}

              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="text-lg font-medium text-slate-900 dark:text-slate-100">Logging Configuration</h3>
                  <p className="text-sm text-slate-600 dark:text-slate-400">Configure logging levels and output settings</p>
                </div>
                <Button
                  onClick={() => handleSave('logging', loggingDraft !== null ? loggingDraft : loggingConfig)}
                  disabled={saveStatus === 'saving' || !hasUnsavedChanges()}
                  size="sm"
                >
                  {saveStatus === 'saving' ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Saving...
                    </>
                  ) : saveStatus === 'success' ? (
                    <>
                      <Check className="w-4 h-4 mr-2 text-green-500" />
                      Saved!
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
                  onChange={(data) => setLoggingDraft(data)}
                />
              ) : (
                <div className="text-center py-8 text-slate-500 dark:text-slate-400">
                  No logging configuration data available
                </div>
              )}
            </div>
          </ChromeTabsContent>
        </ChromeTabs>
      </div>
    </div>
  );
}
