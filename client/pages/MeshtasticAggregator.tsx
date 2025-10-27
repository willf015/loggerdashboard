import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { RefreshCw, Network, AlertTriangle, ArrowLeft } from 'lucide-react';

interface MeshNode {
  id: string;
  num?: number;
  longName?: string;
  shortName?: string;
  hwModel?: string;
  user?: { id: string; longName?: string; shortName?: string };
  position?: { latitude: number; longitude: number; altitude?: number };
  snr?: number | null;
  rssi?: number | null;
  battery?: number;
  lastHeard?: number;
  isOnline?: boolean;
  sourceId: string;
  sourceUrl: string;
  receivedAt: number;
  deviceMetrics?: any;
}

// Helper function to determine if node is online (heard from in last 30 minutes)
const isNodeOnline = (node: MeshNode): boolean => {
  if (!node.lastHeard) return false;
  const thirtyMinutesAgo = Math.floor(Date.now() / 1000) - 1800;
  return node.lastHeard > thirtyMinutesAgo;
};

// Helper function to determine if node is unencrypted
// In Meshtastic, unencrypted nodes typically don't have user encryption info
// We'll mark as unencrypted if we have position/metrics (sign of active communication)
const isNodeUnencrypted = (node: MeshNode): boolean => {
  return node.position !== null && node.position !== undefined;
};

interface Source {
  sourceId: string;
  sourceUrl: string;
  lastUpdate: number;
  nodeCount: number;
  messageCount: number;
  hasNetworkStats: boolean;
}

type SortOption = 'name' | 'online' | 'recent' | 'battery';
type StatusFilter = 'all' | 'online' | 'offline' | 'unencrypted' | 'encrypted';

export default function MeshtasticAggregator() {
  const navigate = useNavigate();
  const [nodes, setNodes] = useState<MeshNode[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [selectedSource, setSelectedSource] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('name');

  const fetchData = async () => {
    setError(null);
    try {
      console.log('🔍 [Frontend] Starting fetch cycle...');

      // Fetch sources
      console.log('🔍 [Frontend] Fetching /api/aggregator/sources');
      const sourcesResponse = await fetch('/api/aggregator/sources');
      console.log('🔍 [Frontend] Sources response status:', sourcesResponse.status);

      if (!sourcesResponse.ok) {
        throw new Error(`Failed to fetch sources: ${sourcesResponse.status}`);
      }
      const sourcesData = await sourcesResponse.json();
      console.log('🔍 [Frontend] Sources data:', sourcesData);
      setSources(sourcesData.sources || []);

      // Fetch nodes
      console.log('🔍 [Frontend] Fetching /api/aggregator/nodes');
      const nodesResponse = await fetch('/api/aggregator/nodes');
      console.log('🔍 [Frontend] Nodes response status:', nodesResponse.status);

      if (!nodesResponse.ok) {
        throw new Error(`Failed to fetch nodes: ${nodesResponse.status}`);
      }
      const nodesData = await nodesResponse.json();
      console.log('🔍 [Frontend] Nodes data:', nodesData);
      setNodes(nodesData.nodes || []);
      setLastUpdate(new Date());
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      setError(errorMsg);
      console.error('❌ [Frontend] Error fetching aggregator data:', err);
    }
  };

  useEffect(() => {
    // Only show loading on initial mount
    setLoading(true);
    fetchData().finally(() => setLoading(false));

    // Refetch every 30 seconds (less disruptive than 10 seconds)
    const interval = setInterval(fetchData, 30000);
    return () => clearInterval(interval);
  }, []);

  const filteredNodes = nodes
    .filter(node => {
      const longName = node.longName || node.user?.longName || '';
      const shortName = node.shortName || node.user?.shortName || '';
      const matchesSearch =
        !searchTerm ||
        longName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        shortName.toLowerCase().includes(searchTerm.toLowerCase()) ||
        node.id.toLowerCase().includes(searchTerm.toLowerCase());

      const matchesSource = !selectedSource || node.sourceId === selectedSource;

      // Apply status filter
      let matchesStatus = true;
      if (statusFilter !== 'all') {
        const online = isNodeOnline(node);
        const unencrypted = isNodeUnencrypted(node);

        if (statusFilter === 'online') matchesStatus = online;
        else if (statusFilter === 'offline') matchesStatus = !online;
        else if (statusFilter === 'unencrypted') matchesStatus = unencrypted;
        else if (statusFilter === 'encrypted') matchesStatus = !unencrypted;
      }

      return matchesSearch && matchesSource && matchesStatus;
    })
    .sort((a, b) => {
      // Sorting logic
      if (sortBy === 'name') {
        const nameA = (a.longName || a.shortName || a.id).toLowerCase();
        const nameB = (b.longName || b.shortName || b.id).toLowerCase();
        return nameA.localeCompare(nameB);
      } else if (sortBy === 'online') {
        const aOnline = isNodeOnline(a) ? 0 : 1;
        const bOnline = isNodeOnline(b) ? 0 : 1;
        return aOnline - bOnline;
      } else if (sortBy === 'recent') {
        return (b.lastHeard || 0) - (a.lastHeard || 0);
      } else if (sortBy === 'battery') {
        const aBattery = a.deviceMetrics?.batteryLevel ?? -1;
        const bBattery = b.deviceMetrics?.batteryLevel ?? -1;
        return bBattery - aBattery;
      }
      return 0;
    });

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Network className="w-8 h-8 text-blue-500" />
              Meshtastic Aggregator
            </h1>
            <p className="text-slate-600 dark:text-slate-400 mt-1">
              View all mesh nodes across all meshtastic-api sources
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => navigate('/')} variant="outline" className="gap-2">
              <ArrowLeft className="w-4 h-4" />
              Back
            </Button>
            <Button onClick={fetchData} disabled={loading} className="gap-2">
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </div>

        {/* Last Update */}
        {lastUpdate && (
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Last updated: {lastUpdate.toLocaleTimeString()}
          </div>
        )}

        {/* Error Alert */}
        {error && (
          <Alert className="border-red-200 bg-red-50 dark:border-red-900 dark:bg-red-950">
            <AlertTriangle className="w-4 h-4 text-red-600" />
            <AlertDescription className="text-red-800 dark:text-red-200">
              {error}
            </AlertDescription>
          </Alert>
        )}

        {/* Sources Overview */}
        {sources.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {sources.map(source => (
              <Card
                key={source.sourceId}
                className={`cursor-pointer transition-all ${
                  selectedSource === source.sourceId
                    ? 'ring-2 ring-blue-500 bg-blue-50 dark:bg-blue-950'
                    : ''
                }`}
                onClick={() =>
                  setSelectedSource(selectedSource === source.sourceId ? null : source.sourceId)
                }
              >
                <CardHeader className="pb-3">
                  <CardTitle className="text-sm font-medium">{source.sourceId}</CardTitle>
                  <div className="text-xs text-slate-600 dark:text-slate-400 truncate">
                    {source.sourceUrl}
                  </div>
                </CardHeader>
                <CardContent className="space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-400">Nodes:</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {source.nodeCount}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-400">Messages:</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {source.messageCount}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-600 dark:text-slate-400">Last Update:</span>
                    <span className="font-bold text-slate-900 dark:text-white">
                      {new Date(source.lastUpdate).toLocaleTimeString()}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {/* Search and Filter */}
        <div className="space-y-4">
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Search nodes
            </label>
            <Input
              placeholder="Search by name, ID..."
              value={searchTerm}
              onChange={e => setSearchTerm(e.target.value)}
              className="w-full"
            />
          </div>

          {/* Status Filter Buttons */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Status Filter
            </label>
            <div className="flex flex-wrap gap-2">
              <Button
                variant={statusFilter === 'all' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter('all')}
                className="text-xs"
              >
                All ({nodes.length})
              </Button>
              <Button
                variant={statusFilter === 'online' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter('online')}
                className="text-xs bg-green-100 hover:bg-green-200 dark:bg-green-900 dark:hover:bg-green-800"
              >
                ● Online ({nodes.filter(isNodeOnline).length})
              </Button>
              <Button
                variant={statusFilter === 'offline' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter('offline')}
                className="text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600"
              >
                ◯ Offline ({nodes.filter(n => !isNodeOnline(n)).length})
              </Button>
              <Button
                variant={statusFilter === 'unencrypted' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter('unencrypted')}
                className="text-xs bg-orange-100 hover:bg-orange-200 dark:bg-orange-900 dark:hover:bg-orange-800"
              >
                🔓 Unencrypted ({nodes.filter(isNodeUnencrypted).length})
              </Button>
              <Button
                variant={statusFilter === 'encrypted' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setStatusFilter('encrypted')}
                className="text-xs bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 dark:hover:bg-slate-600"
              >
                🔒 Encrypted ({nodes.filter(n => !isNodeUnencrypted(n)).length})
              </Button>
            </div>
          </div>

          {/* Sort Options */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Sort by
            </label>
            <div className="flex flex-wrap gap-2">
              <Button
                variant={sortBy === 'name' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSortBy('name')}
                className="text-xs"
              >
                Name
              </Button>
              <Button
                variant={sortBy === 'online' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSortBy('online')}
                className="text-xs"
              >
                Online First
              </Button>
              <Button
                variant={sortBy === 'recent' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSortBy('recent')}
                className="text-xs"
              >
                Most Recent
              </Button>
              <Button
                variant={sortBy === 'battery' ? 'default' : 'outline'}
                size="sm"
                onClick={() => setSortBy('battery')}
                className="text-xs"
              >
                Battery Level
              </Button>
            </div>
          </div>
        </div>

        {/* Nodes List */}
        {loading && (
          <div className="flex justify-center py-8">
            <div className="text-slate-600 dark:text-slate-400">Loading nodes...</div>
          </div>
        )}

        {!loading && filteredNodes.length === 0 && (
          <div className="flex justify-center py-8">
            <div className="text-slate-600 dark:text-slate-400">
              {nodes.length === 0 ? 'No nodes available' : 'No matching nodes'}
            </div>
          </div>
        )}

        {!loading && filteredNodes.length > 0 && (
          <div className="grid gap-3">
            {filteredNodes.map(node => {
              const online = isNodeOnline(node);
              const unencrypted = isNodeUnencrypted(node);

              let cardClassName = "overflow-hidden transition-all";
              if (online && unencrypted) {
                cardClassName += " bg-green-50 dark:bg-green-950 border-l-4 border-green-500";
              } else if (online) {
                cardClassName += " bg-blue-50 dark:bg-blue-950 border-l-4 border-blue-500";
              } else {
                cardClassName += " bg-slate-50 dark:bg-slate-800 border-l-4 border-slate-400 opacity-75";
              }

              return (
              <Card key={`${node.sourceId}-${node.id}`} className={cardClassName}>
                <CardContent className="p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-slate-900 dark:text-white truncate">
                          {node.longName || node.shortName || node.user?.longName || node.user?.shortName || node.id}
                        </h3>
                        <Badge variant="outline" className="text-xs" title={`ID: ${node.id}`}>
                          {node.shortName || node.user?.shortName || node.id}
                        </Badge>
                        {online && (
                          <Badge className="text-xs bg-green-600 hover:bg-green-700 text-white">
                            ● Online
                          </Badge>
                        )}
                        {unencrypted && (
                          <Badge className="text-xs bg-orange-600 hover:bg-orange-700 text-white">
                            🔌 Unencrypted
                          </Badge>
                        )}
                        <Badge
                          variant="secondary"
                          className="text-xs"
                          title={`From: ${node.sourceUrl}`}
                        >
                          {node.sourceId}
                        </Badge>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-3 text-xs">
                        {node.snr !== undefined && node.snr !== null && (
                          <div>
                            <div className="text-slate-600 dark:text-slate-400">SNR</div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {(typeof node.snr === 'number' ? node.snr : parseFloat(node.snr)).toFixed(1)} dB
                            </div>
                          </div>
                        )}

                        {node.rssi !== undefined && node.rssi !== null && (
                          <div>
                            <div className="text-slate-600 dark:text-slate-400">RSSI</div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {node.rssi} dBm
                            </div>
                          </div>
                        )}

                        {node.battery !== undefined && node.battery !== null && (
                          <div>
                            <div className="text-slate-600 dark:text-slate-400">Battery</div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {node.battery}%
                            </div>
                          </div>
                        )}

                        {node.position && node.position.latitude !== undefined && node.position.latitude !== null && node.position.longitude !== undefined && node.position.longitude !== null && (
                          <div>
                            <div className="text-slate-600 dark:text-slate-400">Position</div>
                            <div className="font-bold text-slate-900 dark:text-white">
                              {node.position.latitude.toFixed(4)}, {node.position.longitude.toFixed(4)}
                            </div>
                          </div>
                        )}
                      </div>

                      <div className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        Received: {new Date(node.receivedAt).toLocaleString()}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
            })}
          </div>
        )}

        {/* Stats Footer */}
        {!loading && (
          <div className="text-center text-xs text-slate-600 dark:text-slate-400 py-4">
            Showing {filteredNodes.length} of {nodes.length} nodes from {sources.length} sources
          </div>
        )}
      </div>
    </div>
  );
}
