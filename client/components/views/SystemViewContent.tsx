import { useMemo, useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { AlertCircle, Package, X, Lightbulb, Droplets, Thermometer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { KitPinsDialog } from '@/components/unit/KitPinsDialog';
import { UnitIPConfig } from '@/components/unit/UnitSystemSettings';

interface Kit {
  id?: string;
  name: string;
  status?: 'healthy' | 'warning' | 'error';
  lastUpdate?: string;
  [key: string]: any;
}

interface SystemViewContentProps {
  unitType: string;
  unitId: string;
  unitColor: string;
  kits?: Kit[];
  loading?: boolean;
  hasFetchedKits?: boolean;
  unitIPConfig?: UnitIPConfig | null;
}

export function SystemViewContent({
  unitType,
  unitId,
  unitColor,
  kits = [],
  loading = false,
  hasFetchedKits = false,
  unitIPConfig = null,
}: SystemViewContentProps) {
  const [selectedKit, setSelectedKit] = useState<Kit | null>(null);
  const [pinsDialogOpen, setPinsDialogOpen] = useState(false);
  const [ledStatus, setLedStatus] = useState<'on' | 'off'>('off');
  const [sensorData, setSensorData] = useState({
    pressure: 1013.25,
    temperature: 22.5
  });

  // Only use actual fetched kits, no mock fallbacks
  const displayKits = kits;

  const handleKitClick = (kit: Kit) => {
    setSelectedKit(kit);
  };

  const handleLedToggle = () => {
    setLedStatus(prev => prev === 'on' ? 'off' : 'on');
  };

  const handleRefreshSensors = () => {
    setSensorData({
      pressure: (Math.random() * 20 + 1003.25),
      temperature: (Math.random() * 10 + 17.5)
    });
  };

  const normalizeStatus = (status: any): 'healthy' | 'warning' | 'error' => {
    if (!status) return 'healthy';
    const statusStr = String(status).toLowerCase();
    if (statusStr === 'warning') return 'warning';
    if (statusStr === 'error') return 'error';
    return 'healthy';
  };

  const getStatusColor = (status: 'healthy' | 'warning' | 'error') => {
    switch (status) {
      case 'healthy':
        return { bg: 'bg-green-50 dark:bg-green-950', border: 'border-green-200 dark:border-green-800', text: 'text-green-700 dark:text-green-300', badge: 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200' };
      case 'warning':
        return { bg: 'bg-yellow-50 dark:bg-yellow-950', border: 'border-yellow-200 dark:border-yellow-800', text: 'text-yellow-700 dark:text-yellow-300', badge: 'bg-yellow-100 dark:bg-yellow-900 text-yellow-800 dark:text-yellow-200' };
      case 'error':
        return { bg: 'bg-red-50 dark:bg-red-950', border: 'border-red-200 dark:border-red-800', text: 'text-red-700 dark:text-red-300', badge: 'bg-red-100 dark:bg-red-900 text-red-800 dark:text-red-200' };
      default:
        return { bg: 'bg-green-50 dark:bg-green-950', border: 'border-green-200 dark:border-green-800', text: 'text-green-700 dark:text-green-300', badge: 'bg-green-100 dark:bg-green-900 text-green-800 dark:text-green-200' };
    }
  };

  const statusDisplayText: Record<'healthy' | 'warning' | 'error', string> = {
    healthy: 'Healthy',
    warning: 'Warning',
    error: 'Error'
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* System Image - Left Side */}
        <Card>
          <CardHeader>
            <CardTitle>System Overview</CardTitle>
            <CardDescription>{unitType === 'drifter' ? 'Drifter Unit' : unitType === 'buoy' ? 'Buoy Unit' : 'Shore Station'}</CardDescription>
          </CardHeader>
          <CardContent className="flex items-center justify-center p-8">
            <div className={`w-32 h-32 rounded-2xl flex items-center justify-center flex-shrink-0 ${unitColor === 'green' ? 'bg-green-600' : unitColor === 'blue' ? 'bg-blue-600' : 'bg-purple-600'}`}>
              <span className="text-white font-bold text-6xl">{unitType === 'drifter' ? 'D' : unitType === 'buoy' ? 'B' : 'S'}</span>
            </div>
          </CardContent>
        </Card>

        {/* Kits Status - Right Side */}
        <Card>
          <CardHeader>
            <CardTitle>Kit Status</CardTitle>
            <CardDescription>{displayKits.length} kits installed</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-8">
                <div className="text-muted-foreground">Loading kit status...</div>
              </div>
            ) : !hasFetchedKits ? (
              <div className="text-center py-8">
                <div className="text-muted-foreground">Configure REST API connection in unit settings</div>
              </div>
            ) : displayKits.length === 0 ? (
              <div className="text-center py-8">
                <AlertCircle className="w-8 h-8 mx-auto mb-2 text-muted-foreground" />
                <div className="text-muted-foreground">No kits data available</div>
              </div>
            ) : (
              <div className="space-y-3">
                {displayKits.map((kit, index) => {
                  const normalizedStatus = normalizeStatus(kit.status);
                  const statusColor = getStatusColor(normalizedStatus);
                  const kitKey = kit.id || kit.name || `kit-${index}`;

                  return (
                    <button
                      key={kitKey}
                      onClick={() => handleKitClick(kit)}
                      className={`w-full p-3 rounded-lg border ${statusColor.bg} ${statusColor.border} transition-all hover:shadow-md cursor-pointer`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center space-x-3 text-left min-w-0">
                          <Package className={`w-5 h-5 ${statusColor.text} flex-shrink-0`} />
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-slate-900 dark:text-slate-100 truncate">
                              {kit.name}
                            </div>
                            {kit.lastUpdate && (
                              <div className={`text-xs ${statusColor.text} truncate`}>
                                {kit.lastUpdate}
                              </div>
                            )}
                          </div>
                        </div>
                        <span className={`text-xs font-semibold px-2 py-1 rounded-full flex-shrink-0 ${statusColor.badge}`}>
                          {statusDisplayText[normalizedStatus]}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Kit Detail Modal */}
      <Dialog open={!!selectedKit} onOpenChange={(open) => !open && setSelectedKit(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle className="flex items-center space-x-2">
              <Package className="w-5 h-5" />
              <span>{selectedKit?.name}</span>
            </DialogTitle>
            <DialogDescription>
              Configure and monitor {selectedKit?.name} features
            </DialogDescription>
          </DialogHeader>

          {selectedKit && (
            <div className="space-y-6">
              {/* Pin Control - if REST API is configured */}
              {unitIPConfig?.ipAddress && (
                <Card className="border-blue-200 dark:border-blue-800 bg-blue-50 dark:bg-blue-950">
                  <CardHeader>
                    <CardTitle className="text-base flex items-center space-x-2">
                      <Lightbulb className="w-4 h-4" />
                      <span>Pin Control</span>
                    </CardTitle>
                    <CardDescription>
                      Control pins on {selectedKit.name}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button
                      onClick={() => setPinsDialogOpen(true)}
                      className="w-full"
                    >
                      Manage Pins
                    </Button>
                  </CardContent>
                </Card>
              )}

              {/* LED Control */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center space-x-2">
                    <Lightbulb className="w-4 h-4" />
                    <span>LED Control</span>
                  </CardTitle>
                  <CardDescription>
                    Control the indicator LED on the {selectedKit.name}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-medium">
                      LED Status: <span className={ledStatus === 'on' ? 'text-yellow-600 dark:text-yellow-400' : 'text-slate-600 dark:text-slate-400'}>
                        {ledStatus === 'on' ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <Button
                      onClick={handleLedToggle}
                      variant={ledStatus === 'on' ? 'default' : 'outline'}
                    >
                      {ledStatus === 'on' ? 'Turn Off' : 'Turn On'}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Pressure Sensor */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center space-x-2">
                    <Droplets className="w-4 h-4" />
                    <span>Pressure Sensor</span>
                  </CardTitle>
                  <CardDescription>
                    Current atmospheric pressure reading
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                        {sensorData.pressure.toFixed(2)} mb
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Standard: 1013.25 mb
                      </div>
                    </div>
                    <Button
                      onClick={handleRefreshSensors}
                      variant="outline"
                      size="sm"
                    >
                      Refresh
                    </Button>
                  </div>
                </CardContent>
              </Card>

              {/* Temperature Sensor */}
              <Card>
                <CardHeader>
                  <CardTitle className="text-base flex items-center space-x-2">
                    <Thermometer className="w-4 h-4" />
                    <span>Temperature Sensor</span>
                  </CardTitle>
                  <CardDescription>
                    Current temperature reading
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                        {sensorData.temperature.toFixed(1)}°C
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                        Room temperature
                      </div>
                    </div>
                    <Button
                      onClick={handleRefreshSensors}
                      variant="outline"
                      size="sm"
                    >
                      Refresh
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Kit Pins Control Dialog */}
      {selectedKit && unitIPConfig?.ipAddress && (
        <KitPinsDialog
          open={pinsDialogOpen}
          onOpenChange={setPinsDialogOpen}
          kitId={selectedKit.id || selectedKit.name}
          kitName={selectedKit.name}
          unitIP={unitIPConfig.ipAddress}
          unitPort={unitIPConfig.port || 8000}
        />
      )}
    </div>
  );
}
