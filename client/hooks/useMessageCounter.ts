import { useEffect, useState, useCallback, useRef } from 'react';

export interface UnitCounter {
  unitId: string;
  count: number;
  lastUpdate: number;
  messageTime?: string;
}

export interface UseMessageCounterReturn {
  counters: Map<string, UnitCounter>;
  isConnected: boolean;
  error: string | null;
  getCount: (unitId: string) => number;
  resetCounter: (unitId: string) => Promise<void>;
  resetAllCounters: () => Promise<void>;
  lastUpdate: number;
}

export function useMessageCounter(enabled: boolean = true): UseMessageCounterReturn {
  const [counters, setCounters] = useState<Map<string, UnitCounter>>(new Map());
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdate, setLastUpdate] = useState(Date.now());
  const pollIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const retryTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const isMountedRef = useRef(true);
  const previousCountersRef = useRef<Map<string, UnitCounter>>(new Map());

  // Poll counters from the server
  const pollCounters = useCallback(async () => {
    if (!enabled || !isMountedRef.current) return;

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000);

      const response = await fetch('/api/message-counter/counts', {
        signal: controller.signal,
        headers: { 'Accept': 'application/json' },
      });

      clearTimeout(timeoutId);

      if (!isMountedRef.current) return;

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      const newCounters = new Map<string, UnitCounter>();

      if (data.counters) {
        Object.entries(data.counters).forEach(([unitId, counterData]: [string, any]) => {
          // Normalize messageTime to ensure it has Z suffix
          let messageTime = counterData.messageTime;
          if (messageTime && !messageTime.endsWith('Z') && messageTime.includes('T')) {
            messageTime = messageTime + 'Z';
          }

          newCounters.set(unitId, {
            unitId,
            count: counterData.count || 0,
            lastUpdate: counterData.lastUpdate || Date.now(),
            messageTime,
          });
        });
      }

      // Only update if data actually changed (avoid unnecessary re-renders)
      const previousCounters = previousCountersRef.current;
      let hasChanges = newCounters.size !== previousCounters.size;

      // Early exit if same size and check for actual changes
      if (!hasChanges) {
        for (const [unitId, counter] of newCounters.entries()) {
          const oldCounter = previousCounters.get(unitId);
          if (!oldCounter || counter.messageTime !== oldCounter.messageTime || counter.count !== oldCounter.count) {
            hasChanges = true;
            break;
          }
        }
      }

      if (hasChanges) {
        setCounters(newCounters);
        setLastUpdate(Date.now());
        previousCountersRef.current = new Map(newCounters);
      }

      setIsConnected(true);
      setError(null);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Failed to fetch counters';
      console.warn(`⚠️ Counter sync error: ${errMsg}`);

      if (!isMountedRef.current) return;

      // Don't mark as disconnected immediately - just log the error
      if (error !== errMsg) {
        setError(errMsg);
      }
    }
  }, [enabled, error]);

  // Initial setup and polling
  useEffect(() => {
    if (!enabled) return;

    isMountedRef.current = true;

    // Initial fetch
    pollCounters();

    // Set up polling interval (every 1 second for responsive real-time updates with 100+ devices)
    pollIntervalRef.current = setInterval(pollCounters, 1000);

    return () => {
      isMountedRef.current = false;
      if (pollIntervalRef.current) {
        clearInterval(pollIntervalRef.current);
      }
    };
  }, [enabled, pollCounters]);

  // Retry connection if error occurs
  useEffect(() => {
    if (error && enabled && isMountedRef.current) {
      retryTimeoutRef.current = setTimeout(() => {
        if (isMountedRef.current) {
          console.log('🔄 Retrying counter connection...');
          pollCounters();
        }
      }, 2000);
    }

    return () => {
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
      }
    };
  }, [error, enabled, pollCounters]);

  const getCount = useCallback((unitId: string): number => {
    return counters.get(unitId)?.count || 0;
  }, [counters]);

  const resetCounter = useCallback(async (unitId: string) => {
    try {
      const response = await fetch(`/api/message-counter/reset/${unitId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      console.log(`🔄 Counter reset for ${unitId}`);
      await pollCounters();
    } catch (err) {
      console.error(`❌ Failed to reset counter for ${unitId}:`, err);
      throw err;
    }
  }, [pollCounters]);

  const resetAllCounters = useCallback(async () => {
    try {
      const response = await fetch('/api/message-counter/reset-all', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      console.log('🔄 All counters reset');
      await pollCounters();
    } catch (err) {
      console.error('❌ Failed to reset all counters:', err);
      throw err;
    }
  }, [pollCounters]);

  return {
    counters,
    isConnected,
    error,
    getCount,
    resetCounter,
    resetAllCounters,
    lastUpdate,
  };
}
