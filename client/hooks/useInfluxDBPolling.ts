import { useState, useEffect, useRef, useCallback } from 'react';

export interface InfluxDBDashboardData {
  units: string[];
  messages: any[];
  gps: any[];
  sensors: any[];
  health: any[];
  timestamp: string;
}

export interface UseInfluxDBPollingOptions {
  enabled?: boolean;
  pollInterval?: number; // in milliseconds, default 30000ms (30 seconds)
  timeRange?: string; // e.g., '-24h', '-1h', default '-24h'
}

export function useInfluxDBPolling({
  enabled = true,
  pollInterval = 30000,
  timeRange = '-24h',
}: UseInfluxDBPollingOptions = {}) {
  const [data, setData] = useState<InfluxDBDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const fetchDashboardData = useCallback(async () => {
    // Abort any previous request to prevent race conditions
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();
    const signal = abortControllerRef.current.signal;

    try {
      // Return early if signal is already aborted
      if (signal.aborted) {
        return;
      }

      setError(null);
      const response = await fetch(`/api/message-counter/counts`, {
        headers: { 'Accept': 'application/json' },
        credentials: 'same-origin',
        signal,
      });

      // Check if aborted after async operation
      if (signal.aborted) {
        return;
      }

      if (response.ok) {
        const counterData = await response.json();

        // Convert message-counter format to dashboard format
        const units = Object.keys(counterData.counters || {});
        const dashboardData: InfluxDBDashboardData = {
          units,
          messages: [],
          gps: [],
          sensors: [],
          health: [],
          timestamp: new Date().toISOString(),
        };

        // Check one more time before updating state
        if (!signal.aborted) {
          setData(dashboardData);
          setError(null);
          setLoading(false);
        }
      } else {
        if (!signal.aborted) {
          setError(`Failed to fetch message counter data: ${response.status}`);
          setLoading(false);
        }
      }
    } catch (err) {
      // Silently ignore abort errors
      if (err instanceof Error && err.name === 'AbortError') {
        return;
      }
      if (!signal.aborted) {
        setError(err instanceof Error ? err.message : 'Failed to fetch message counter data');
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      return;
    }

    // Initial fetch
    fetchDashboardData();

    // Set up polling
    pollIntervalRef.current = setInterval(fetchDashboardData, pollInterval);

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [enabled, pollInterval, fetchDashboardData]);

  const refetch = useCallback(() => {
    fetchDashboardData();
  }, [fetchDashboardData]);

  return {
    data,
    loading,
    error,
    refetch,
  };
}

export function useUnitLatestData(unitId: string | null, options: UseInfluxDBPollingOptions = {}) {
  const [messages, setMessages] = useState<any[]>([]);
  const [gps, setGps] = useState<any[]>([]);
  const [sensors, setSensors] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);

  const {
    enabled = true,
    pollInterval = 30000,
    timeRange = '-24h',
  } = options;

  const fetchUnitData = useCallback(async () => {
    if (!unitId) return;

    try {
      setError(null);
      setLoading(true);

      const params = `timeRange=${encodeURIComponent(timeRange)}`;
      const [messagesRes, gpsRes, sensorsRes] = await Promise.all([
        fetch(`/api/influxdb/units/${unitId}/messages?${params}`, {
          headers: { 'Accept': 'application/json' },
          credentials: 'same-origin',
        }),
        fetch(`/api/influxdb/units/${unitId}/gps?${params}`, {
          headers: { 'Accept': 'application/json' },
          credentials: 'same-origin',
        }),
        fetch(`/api/influxdb/units/${unitId}/sensors?${params}`, {
          headers: { 'Accept': 'application/json' },
          credentials: 'same-origin',
        }),
      ]);

      if (messagesRes.ok) {
        const msgData = await messagesRes.json();
        setMessages(msgData.messages || []);
      }

      if (gpsRes.ok) {
        const gpsData = await gpsRes.json();
        setGps(gpsData.gps || []);
      }

      if (sensorsRes.ok) {
        const sensorData = await sensorsRes.json();
        setSensors(sensorData.sensors || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch unit data');
    } finally {
      setLoading(false);
    }
  }, [unitId, timeRange]);

  useEffect(() => {
    if (!enabled || !unitId) {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
      return;
    }

    // Initial fetch
    fetchUnitData();

    // Set up polling
    pollIntervalRef.current = setInterval(fetchUnitData, pollInterval);

    return () => {
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
        pollIntervalRef.current = null;
      }
    };
  }, [enabled, pollInterval, unitId, fetchUnitData]);

  return {
    messages,
    gps,
    sensors,
    loading,
    error,
  };
}
