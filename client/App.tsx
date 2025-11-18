import "./global.css";

import { Toaster } from "@/components/ui/toaster";
import { createRoot } from "react-dom/client";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { DarkModeProvider } from "@/contexts/DarkModeContext";

// Suppress expected network errors
// These are transient errors that don't indicate real issues
if (typeof window !== 'undefined') {
  const originalError = console.error;
  console.error = function(...args) {
    const firstArg = args[0]?.toString?.() || '';
    const allArgs = args.map(a => a?.toString?.() || String(a)).join(' ');
    // Suppress "Failed to fetch" errors during hot reload
    if (firstArg.includes('Failed to fetch')) {
      return;
    }
    // Suppress CORS policy errors from expected Client Direct fallback attempts
    if (allArgs.includes('Access to fetch') && allArgs.includes('CORS policy')) {
      return;
    }
    originalError.apply(console, args);
  };
}
import { ErrorBoundary } from "@/components/error-boundary";
import Index from "./pages/Index";
import UnitView from "./pages/UnitView";
import UnitDetail from "./pages/UnitDetail";
import MapView from "./pages/MapView";
import NetworkView from "./pages/NetworkView";
import SystemConfig from "./pages/SystemConfig";
import Settings from "./pages/Settings";
import AllLogs from "./pages/AllLogs";
import LoRaMesh from "./pages/LoRaMesh";
import MeshtasticAggregator from "./pages/MeshtasticAggregator";
import NotFound from "./pages/NotFound";
import RoleManagement from "./pages/RoleManagement";
import PagePermissions from "./pages/PagePermissions";
import AccountSettings from "./pages/AccountSettings";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <DarkModeProvider>
      <TooltipProvider>
      <Toaster />
      <Sonner />
      <ErrorBoundary>
        <BrowserRouter>
        <Routes>
          <Route path="/" element={<Index />} />
          <Route path="/unit-view" element={<UnitView />} />
          <Route path="/unit/:unitId" element={<UnitDetail />} />
          <Route path="/map-view" element={<MapView />} />
          <Route path="/network-view" element={<NetworkView />} />
          <Route path="/system-config" element={<SystemConfig />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/all-logs" element={<AllLogs />} />
          <Route path="/meshtastic-aggregator" element={<MeshtasticAggregator />} />
          <Route path="/lora-mesh" element={<LoRaMesh />} />
          <Route path="/role-management" element={<RoleManagement />} />
          <Route path="/page-permissions" element={<PagePermissions />} />
          <Route path="/account-settings" element={<AccountSettings />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        </BrowserRouter>
      </ErrorBoundary>
      </TooltipProvider>
    </DarkModeProvider>
  </QueryClientProvider>
);

createRoot(document.getElementById("root")!).render(<App />);
