import { useCallback, useState } from 'react';

export type ExternalSettingsHealth = {
  base: string;
  health: string;
  base_status: number | string;
  health_status: number | string;
};

interface UseExternalSettingsHealthResult {
  isConnected: boolean;
  status: 'checking' | 'connected' | 'disconnected';
  details: ExternalSettingsHealth | null;
  refresh: () => void;
}

export function useExternalSettingsHealth(): UseExternalSettingsHealthResult {
  const refresh = useCallback(() => {
    // No-op refresh since we don't check Flask anymore
  }, []);

  // Flask server has been removed, always return connected to allow settings sync
  return {
    isConnected: true,
    status: 'connected',
    details: null,
    refresh
  };
}
