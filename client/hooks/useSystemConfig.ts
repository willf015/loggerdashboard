import { useState, useEffect, useCallback } from 'react';
import { SYSTEM_CONFIG_ENDPOINTS } from '@shared/system-config';
import { authenticatedGet, authenticatedPost, handleApiResponse } from '@/lib/api';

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

  const fetchConfigs = useCallback(async () => {
    setLoading(true);
    setError(null);

    let hasErrors = false;
    const errors: string[] = [];

    // Fetch tide configuration
    try {
      const tideResponse = await authenticatedGet('/api/system-config/tide');
      const tideData = await handleApiResponse(tideResponse);
      setTideConfig(tideData);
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
      const loggingResponse = await authenticatedGet('/api/system-config/logging');
      const loggingData = await handleApiResponse(loggingResponse);
      setLoggingConfig(loggingData);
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
    const response = await authenticatedPost('/api/system-config/tide', data);
    const updatedData = await handleApiResponse(response);
    setTideConfig(updatedData);
  };

  const updateLoggingConfig = async (data: any) => {
    const response = await authenticatedPost('/api/system-config/logging', data);
    const updatedData = await handleApiResponse(response);
    setLoggingConfig(updatedData);
  };

  useEffect(() => {
    fetchConfigs();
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
