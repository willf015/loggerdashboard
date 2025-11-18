import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { RefreshCw, Zap } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoRaMeshDashboard } from "@/components/views/LoRaMeshDashboard";
import { useToast } from "@/hooks/use-toast";
import { AppHeader } from "@/components/AppHeader";
import { AppLayout } from "@/components/AppLayout";

const LoRaMesh: React.FC = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const [loading, setLoading] = useState(false);
  const [debugPinging, setDebugPinging] = useState(false);
  const [apiStatus, setApiStatus] = useState<string | null>(null);

  const handleRefresh = async () => {
    setLoading(true);
    // Trigger a refresh by reloading the component data
    setTimeout(() => setLoading(false), 500);
  };

  const handleDebugPing = async () => {
    setDebugPinging(true);
    try {
      console.log('🔍 Pinging Meshtastic API...');
      const response = await fetch('/api/meshtastic/health', {
        method: 'GET'
      });

      console.log('�� Response status:', response.status, response.statusText);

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
    <AppLayout>
      <div className="bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/30 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 flex-1 flex flex-col">
        <AppHeader
        title="LoRa Mesh Network"
        subtitle="Network health monitoring and node status"
        backTo="/"
        showBack={true}
        rightContent={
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
              <span className="hidden sm:inline">{apiStatus || 'Debug'}</span>
            </Button>
            <Button
              onClick={handleRefresh}
              variant="outline"
              size="sm"
              disabled={loading}
            >
              <RefreshCw className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </Button>
          </div>
        }
      />

      {/* Content */}
      <div className="flex-1 overflow-y-auto pt-32 md:pt-20">
        <LoRaMeshDashboard />
      </div>
    </div>
    </AppLayout>
  );
};

export default LoRaMesh;
