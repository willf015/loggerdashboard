import { SYSTEM_CONFIG_ENDPOINTS } from '@shared/system-config';
import { authenticatedGet, authenticatedPost, handleApiResponse } from '@/lib/api';
import { useState, useEffect, useCallback } from 'react';

interface UseSystemConfigReturn {
  tideConfig: any;
  loggingConfig: any;
  loading: boolean;
  error: string | null;
  updateTideConfig: (data: any) => Promise<void>;
  updateLoggingConfig: (data: any) => Promise<void>;
  refetch: () => void;
}

export function useSystemConfig(): UseSystemConfigReturn {
  const [tideConfig, setTideConfig] = useState(null);
  const [loggingConfig, setLoggingConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Client-direct helpers (browser to unit over local Ethernet)
  const getClientBase = () => {
    try {
      const mode = (localStorage.getItem('unitConnectionMode') as 'server'|'client') || 'server';
      const ip = localStorage.getItem('unitIP');
      const port = localStorage.getItem('unitPort');
      if (mode === 'client' && ip && port) return `http://${ip}:${port}`.replace(/\/$/, '');
    } catch {}
    return null;
  };

  const directGet = async (path: string) => {
    const base = getClientBase();
    if (!base) throw new Error('client-direct not configured');
    const ctrl = new AbortController();
    const to = window.setTimeout(() => ctrl.abort(), 8000);
    try {
      const resp = await fetch(`${base}${path}`, { headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' }, mode: 'cors', credentials: 'omit', signal: ctrl.signal });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const result = await resp.json();
      return result;
    } catch (err) {
      // Ensure we throw a proper Error
      const message = err instanceof Error ? err.message : String(err);
      const error = new Error(message);
      error.name = 'DirectGetError';
      throw error;
    } finally {
      clearTimeout(to);
    }
  };

  const directPost = async (path: string, data: any) => {
    const base = getClientBase();
    if (!base) throw new Error('client-direct not configured');
    const ctrl = new AbortController();
    const to = window.setTimeout(() => ctrl.abort(), 8000);
    try {
      const resp = await fetch(`${base}${path}`, { method: 'POST', headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' }, body: JSON.stringify(data), mode: 'cors', credentials: 'omit', signal: ctrl.signal });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const result = await resp.json();
      return result;
    } catch (err) {
      // Ensure we throw a proper Error
      const message = err instanceof Error ? err.message : String(err);
      const error = new Error(message);
      error.name = 'DirectPostError';
      throw error;
    } finally {
      clearTimeout(to);
    }
  };

  const fetchConfigs = useCallback(async () => {
    setLoading(true);
    setError(null);

    let hasErrors = false;
    const errors: string[] = [];

    // Fetch tide configuration
    try {
      const mode = (localStorage.getItem('unitConnectionMode') as 'server'|'client') || 'server';
      if (mode === 'client') {
        try {
          const tideData = await directGet('/api/v1/tide/settings');
          setTideConfig(tideData);
        } catch (e) {
          // Silently fallback to server proxy when client-direct blocked by CORS/PNA
          // (CORS errors from browser are expected and harmless)
          try {
            const tideResponse = await authenticatedGet('/api/system-config/tide');
            const tideData = await handleApiResponse(tideResponse);
            setTideConfig(tideData);
          } catch (fallbackErr) {
            throw fallbackErr;
          }
        }
      } else {
        const tideResponse = await authenticatedGet('/api/system-config/tide');
        const tideData = await handleApiResponse(tideResponse);
        setTideConfig(tideData);
      }
      console.log('✅ Tide configuration loaded successfully');
    } catch (err) {
      console.error('❌ Tide config fetch error:', err);
      hasErrors = true;
      if (err instanceof Error) {
        errors.push(`Tide: ${err.message}`);
      } else {
        errors.push('Tide: Unknown error');
      }
    }

    // Fetch logging configuration (optional - don't fail if this endpoint has issues)
    try {
      const mode = (localStorage.getItem('unitConnectionMode') as 'server'|'client') || 'server';
      if (mode === 'client') {
        try {
          // Suppress console errors for expected Client Direct fallback
          const originalWarn = console.warn;
          console.warn = () => {};
          try {
            const loggingData = await directGet('/api/v1/logging/settings');
            setLoggingConfig(loggingData);
          } finally {
            console.warn = originalWarn;
          }
        } catch (e) {
          // Silently fallback to server proxy when client-direct blocked by CORS/PNA
          const loggingResponse = await authenticatedGet('/api/system-config/logging');
          const loggingData = await handleApiResponse(loggingResponse);
          setLoggingConfig(loggingData);
        }
      } else {
        const loggingResponse = await authenticatedGet('/api/system-config/logging');
        const loggingData = await handleApiResponse(loggingResponse);
        setLoggingConfig(loggingData);
      }
      console.log('✅ Logging configuration loaded successfully');
    } catch (err) {
      console.warn('⚠️ Logging config fetch error (non-critical):', err);
      setLoggingConfig(null);
      // Don't add logging errors to the main error list since it's optional
    }

    // Only set error if critical services (tide) failed
    if (hasErrors) {
      setError(errors.join('; '));
    }

    setLoading(false);
  }, []);

  const updateTideConfig = async (data: any) => {
    try {
      const mode = (localStorage.getItem('unitConnectionMode') as 'server'|'client') || 'server';
      if (mode === 'client') {
        try {
          const updatedData = await directPost('/api/v1/tide/settings', data);
          setTideConfig(updatedData);
          return;
        } catch (clientErr) {
          console.warn('Client-direct tide update failed, falling back to server:', clientErr);
        }
      }
      const response = await authenticatedPost('/api/system-config/tide', data);
      const updatedData = await handleApiResponse(response);
      setTideConfig(updatedData);
    } catch (err) {
      console.error('Failed to update tide config:', err);
      throw err;
    }
  };

  const updateLoggingConfig = async (data: any) => {
    try {
      const mode = (localStorage.getItem('unitConnectionMode') as 'server'|'client') || 'server';
      if (mode === 'client') {
        try {
          const updatedData = await directPost('/api/v1/logging/settings', data);
          setLoggingConfig(updatedData);
          return;
        } catch (clientErr) {
          console.warn('Client-direct logging update failed, falling back to server:', clientErr);
        }
      }
      const response = await authenticatedPost('/api/system-config/logging', data);
      const updatedData = await handleApiResponse(response);
      setLoggingConfig(updatedData);
    } catch (err) {
      console.error('Failed to update logging config:', err);
      throw err;
    }
  };

  useEffect(() => {
    fetchConfigs().catch(err => {
      console.error('Failed to fetch configs on mount:', err);
      // Error state is already set by fetchConfigs
    });
  }, [fetchConfigs]);

  useEffect(() => {
    const onModeChanged = () => {
      try {
        // Fire the fetch, but don't wait for it - let it complete in the background
        fetchConfigs().catch(err => {
          console.error('Failed to fetch configs on mode change:', err);
          // Error state is already set by fetchConfigs
        });
      } catch (err) {
        // Catch any synchronous errors
        console.error('Sync error during mode change:', err);
      }
    };
    window.addEventListener('unit-connection-mode-changed', onModeChanged as EventListener);
    return () => window.removeEventListener('unit-connection-mode-changed', onModeChanged as EventListener);
  }, [fetchConfigs]);

  return {
    tideConfig,
    loggingConfig,
    loading,
    error,
    updateTideConfig,
    updateLoggingConfig,
    refetch: fetchConfigs,
  };
}
