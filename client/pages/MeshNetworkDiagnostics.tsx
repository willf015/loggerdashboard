import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, RefreshCw, Radio, AlertCircle, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { LoRaMeshDashboard } from "@/components/views/LoRaMeshDashboard";
import { useToast } from "@/hooks/use-toast";

const MeshNetworkDiagnostics: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [debugPinging, setDebugPinging] = useState(false);
  const [apiStatus, setApiStatus] = useState<string | null>(null);

  const handleRefresh = async () => {
    setLoading(true);
    setTimeout(() => setLoading(false), 500);
  };

  const handleDebugPing = async () => {
    setDebugPinging(true);
    try {
      console.log('🔍 Pinging Meshtastic API...');
      const response = await fetch('/api/meshtastic/health', {
        method: 'GET'
      });

      console.log('📊 Response status:', response.status, response.statusText);

      if (response.ok) {
        setApiStatus('✅ Connected');
        toast({
          title: "API Connected",
          description: `Server returned: ${response.status} ${response.statusText}`,
        });
        console.log('✅ API is reachable');
      } else {
        setApiStatus('❌ Unhealthy');
        toast({
          title: "API Error",
          description: `Status: ${response.status} ${response.statusText}`,
          variant: "destructive",
        });
        console.error('❌ API returned error status:', response.status);
      }
    } catch (error) {
      setApiStatus('❌ Unreachable');
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      toast({
        title: "Connection Failed",
        description: `Cannot reach API: ${errorMsg}`,
        variant: "destructive",
      });
      console.error('❌ Fetch Error:', error);
    } finally {
      setDebugPinging(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/30 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 flex flex-col">
      {/* Header */}
      <div className="bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm border-b border-slate-200/60 dark:border-slate-700/60 px-6 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-4">
            <Button
              onClick={() => navigate('/')}
              variant="ghost"
              size="sm"
              className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100 flex items-center space-x-2">
                <Radio className="w-6 h-6" />
                <span>Mesh Network Diagnostics</span>
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                Network health monitoring and mesh analysis
              </p>
            </div>
          </div>
          <div className="flex items-center space-x-2">
            <Button
              onClick={handleDebugPing}
              variant="outline"
              size="sm"
              disabled={debugPinging}
              title="Debug: Test API connection"
              className="text-xs"
            >
              <Zap className={`w-4 h-4 mr-2 ${debugPinging ? 'animate-spin' : ''}`} />
              {apiStatus || 'Debug'}
            </Button>
            <Button
              onClick={handleRefresh}
              variant="outline"
              size="sm"
              disabled={loading}
            >
              <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </div>
      </div>

      {/* Content with Tabs */}
      <div className="flex-1 overflow-y-auto p-6">
        <Tabs defaultValue="lora" className="w-full">
          <TabsList className="grid w-full max-w-md grid-cols-1">
            <TabsTrigger value="lora" className="flex items-center space-x-2">
              <Radio className="w-4 h-4" />
              <span>LoRa</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="lora" className="mt-6">
            <LoRaMeshDashboard />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default MeshNetworkDiagnostics;
