import "./global.css";

import { Toaster } from "@/components/ui/toaster";
import { createRoot } from "react-dom/client";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { DarkModeProvider } from "@/contexts/DarkModeContext";
import { AuthProvider } from "@/contexts/AuthContext";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import Index from "./pages/Index";
import UnitDetail from "./pages/UnitDetail";
import MapView from "./pages/MapView";
import SystemConfig from "./pages/SystemConfig";
import Settings from "./pages/Settings";
import AllLogs from "./pages/AllLogs";
import MeshtasticNetwork from "./pages/MeshtasticNetwork";
import LoRaMesh from "./pages/LoRaMesh";
import MeshNetworkDiagnostics from "./pages/MeshNetworkDiagnostics";
import MeshtasticAggregator from "./pages/MeshtasticAggregator";
import AuthDatabase from "./pages/AuthDatabase";
import NotFound from "./pages/NotFound";
import Login from "./pages/Login";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <DarkModeProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <BrowserRouter>
            <ProtectedRoute>
              <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/unit/:unitId" element={<UnitDetail />} />
                <Route path="/map-view" element={<MapView />} />
                <Route path="/system-config" element={<SystemConfig />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/all-logs" element={<AllLogs />} />
                <Route path="/meshtastic-network" element={<MeshtasticNetwork />} />
                <Route path="/meshtastic-aggregator" element={<MeshtasticAggregator />} />
                <Route path="/lora-mesh" element={<LoRaMesh />} />
                <Route path="/mesh-network-diagnostics" element={<MeshNetworkDiagnostics />} />
                <Route path="/auth-database" element={<AuthDatabase />} />
                {/* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */}
                <Route path="*" element={<NotFound />} />
              </Routes>
            </ProtectedRoute>
          </BrowserRouter>
        </TooltipProvider>
      </DarkModeProvider>
    </AuthProvider>
  </QueryClientProvider>
);

createRoot(document.getElementById("root")!).render(<App />);
