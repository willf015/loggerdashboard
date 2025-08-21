import { useState, useEffect, useCallback } from 'react';
import { SYSTEM_CONFIG_ENDPOINTS } from '@shared/system-config';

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
      const tideResponse = await fetch('/api/system-config/tide');
      if (!tideResponse.ok) {
        throw new Error(`Tide config: ${tideResponse.statusText}`);
      }
      const tideData = await tideResponse.json();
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
      const loggingResponse = await fetch('/api/system-config/logging');
      if (!loggingResponse.ok) {
        // Check if it's our proxy returning an error message
        try {
          const errorData = await loggingResponse.json();
          if (errorData.error) {
            console.warn('⚠️ External API error for logging config:', errorData.error);
          }
        } catch {
          // Response is not JSON, just log the status
          console.warn('⚠️ Logging config endpoint not available:', loggingResponse.statusText);
        }
        setLoggingConfig(null);
      } else {
        const loggingData = await loggingResponse.json();
        setLoggingConfig(loggingData);
        console.log('✅ Logging configuration loaded successfully');
      }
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
    const response = await fetch('/api/system-config/tide', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      throw new Error(`Failed to update tide config: ${response.statusText}`);
    }

    const updatedData = await response.json();
    setTideConfig(updatedData);
  };

  const updateLoggingConfig = async (data: any) => {
    const response = await fetch('/api/system-config/logging', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(data),
    });

    if (!response.ok) {
      throw new Error(`Failed to update logging config: ${response.statusText}`);
    }

    const updatedData = await response.json();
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
