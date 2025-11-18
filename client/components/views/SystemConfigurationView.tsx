import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertCircle, RefreshCw, Settings, Radio, Clock, Zap } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { authenticatedGet, handleApiResponse } from '@/lib/api';
import { UnitIPConfig } from '@/components/unit/UnitSystemSettings';

interface UnitIPConfigWithDefaults extends UnitIPConfig {
  ipAddress: string;
  port?: number;
}

interface TideSettings {
  name?: string;
  role?: string;
  status_frequency?: number;
  heartbeat_frequency?: number;
  default_log_level?: string;
}

interface Kit {
  id: string;
  name: string;
}

interface RateLimitSetting {
  period: number;
  limit: number;
  throttle_period?: number;
  window_type?: string;
  method?: string;
}

interface RateLimitConfig {
  [key: string]: RateLimitSetting;
}

interface SystemConfigurationViewProps {
  unitIPConfig?: UnitIPConfigWithDefaults;
  loading?: boolean;
}

export function SystemConfigurationView({
  unitIPConfig,
  loading = false,
}: SystemConfigurationViewProps) {
  const [settings, setSettings] = useState<TideSettings | null>(null);
  const [kits, setKits] = useState<Kit[]>([]);
  const [rateLimits, setRateLimits] = useState<Record<string, RateLimitConfig>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchRestApiData = useCallback(async () => {
    if (!unitIPConfig?.ipAddress) {
      setError('No REST API connection configured');
      return;
    }

    setIsLoading(true);
    setError(null);

    try {
      const port = unitIPConfig.port || 8000;
      const params = `ip=${encodeURIComponent(unitIPConfig.ipAddress)}&port=${encodeURIComponent(port)}`;

      // Fetch all configuration data in parallel
      const [restApiConfigRes, kitsRes, rateLimitsRes] = await Promise.allSettled([
        fetch(`/api/unit-rest-api-config?${params}`),
        fetch(`/api/unit-kits?ip=${encodeURIComponent(unitIPConfig.ipAddress)}&port=${encodeURIComponent(port)}`),
        fetch(`/api/unit-rate-limits?${params}`),
      ]);

      // Process REST API config (includes settings, kits, and rate limits)
      if (restApiConfigRes.status === 'fulfilled' && restApiConfigRes.value.ok) {
        const configData = await restApiConfigRes.value.json();
        if (configData.settings) {
          setSettings(configData.settings);
        }
        if (configData.kits) {
          setKits(Array.isArray(configData.kits) ? configData.kits : []);
        }
        if (configData.rateLimits) {
          setRateLimits(configData.rateLimits);
        }
      }

      // Process kits (fallback if not included in REST API config)
      if (kitsRes.status === 'fulfilled' && kitsRes.value.ok && kits.length === 0) {
        const kitsData = await kitsRes.value.json();
        setKits(Array.isArray(kitsData) ? kitsData : []);
      }

      // Process rate limits (fallback if not included in REST API config)
      if (rateLimitsRes.status === 'fulfilled' && rateLimitsRes.value.ok && Object.keys(rateLimits).length === 0) {
        const rateLimitsData = await rateLimitsRes.value.json();
        setRateLimits(rateLimitsData);
      }
    } catch (err) {
      setError(`Failed to fetch system configuration: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setIsLoading(false);
    }
  }, [unitIPConfig]);

  useEffect(() => {
    if (unitIPConfig?.ipAddress && !loading) {
      fetchRestApiData();
    }
  }, [unitIPConfig?.ipAddress, loading, fetchRestApiData]);

  if (!unitIPConfig?.ipAddress) {
    return (
      <Card>
        <CardContent className="pt-6">
          <div className="text-center py-8">
            <AlertCircle className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
            <div className="text-muted-foreground">Configure REST API connection in unit settings</div>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {error && (
        <Card className="border-red-200 dark:border-red-800 bg-red-50 dark:bg-red-950">
          <CardContent className="pt-6">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400" />
              <span className="text-sm text-red-800 dark:text-red-200">{error}</span>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="flex justify-end">
        <Button
          onClick={fetchRestApiData}
          disabled={isLoading}
          variant="outline"
          size="sm"
        >
          <RefreshCw className={`w-4 h-4 mr-2 ${isLoading ? 'animate-spin' : ''}`} />
          Refresh
        </Button>
      </div>

      {/* Tide Configuration Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Settings className="w-5 h-5" />
            <span>Tide Configuration</span>
          </CardTitle>
          <CardDescription>Unit settings and configuration parameters</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading && !settings ? (
            <div className="text-center py-8 text-muted-foreground">Loading configuration...</div>
          ) : settings ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                  <div className="text-sm font-medium text-muted-foreground">Device Name</div>
                  <div className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {settings.name || 'Not set'}
                  </div>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                  <div className="text-sm font-medium text-muted-foreground">Device Role</div>
                  <div className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {settings.role || 'Unknown'}
                  </div>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                  <div className="text-sm font-medium text-muted-foreground flex items-center space-x-1">
                    <Clock className="w-4 h-4" />
                    <span>Status Frequency</span>
                  </div>
                  <div className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {settings.status_frequency} minutes
                  </div>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                  <div className="text-sm font-medium text-muted-foreground">Heartbeat Frequency</div>
                  <div className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {settings.heartbeat_frequency} minutes
                  </div>
                </div>

                <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                  <div className="text-sm font-medium text-muted-foreground">Log Level</div>
                  <div className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                    {settings.default_log_level || 'warning'}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">No configuration data available</div>
          )}
        </CardContent>
      </Card>

      {/* Kits Information */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Radio className="w-5 h-5" />
            <span>Installed Kits</span>
          </CardTitle>
          <CardDescription>Hardware kits connected to this unit</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading && kits.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">Loading kits...</div>
          ) : kits.length > 0 ? (
            <div className="space-y-2">
              {kits.map((kit) => (
                <div
                  key={kit.id}
                  className="p-3 bg-blue-50 dark:bg-blue-950 rounded-lg border border-blue-200 dark:border-blue-800 flex items-center justify-between"
                >
                  <div>
                    <div className="font-medium text-slate-900 dark:text-slate-100">{kit.name}</div>
                    <div className="text-xs text-muted-foreground">ID: {kit.id}</div>
                  </div>
                  <div className="text-xs bg-blue-100 dark:bg-blue-900 text-blue-800 dark:text-blue-200 px-2 py-1 rounded">
                    Active
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">No kits installed</div>
          )}
        </CardContent>
      </Card>

      {/* Rate Limits Configuration */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Zap className="w-5 h-5" />
            <span>Rate Limit Configuration</span>
          </CardTitle>
          <CardDescription>API rate limiting rules for different interfaces</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading && Object.keys(rateLimits).length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">Loading rate limits...</div>
          ) : Object.keys(rateLimits).length > 0 ? (
            <div className="space-y-4">
              {Object.entries(rateLimits).map(([interfaceName, config]) => (
                <div key={interfaceName} className="p-4 bg-slate-50 dark:bg-slate-800 rounded-lg border border-slate-200 dark:border-slate-700">
                  <div className="font-medium text-slate-900 dark:text-slate-100 mb-3">
                    {interfaceName}
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                    {Object.entries(config).map(([actionName, settings]) => (
                      <div key={actionName} className="p-2 bg-white dark:bg-slate-700 rounded border border-slate-200 dark:border-slate-600">
                        <div className="text-xs font-medium text-muted-foreground capitalize">
                          {actionName.replace(/_/g, ' ')}
                        </div>
                        <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 mt-1">
                          {settings.limit} / {settings.period}s
                        </div>
                        {settings.method && (
                          <div className="text-xs text-muted-foreground mt-1">
                            {settings.method}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8 text-muted-foreground">No rate limit configuration available</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
