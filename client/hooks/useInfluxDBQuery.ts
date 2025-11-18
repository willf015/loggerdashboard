import { useState, useCallback } from 'react';

export interface InfluxDBResult {
  values: any[];
  columns: string[];
}

export interface InfluxDBQueryResponse {
  success: boolean;
  results: InfluxDBResult[];
  timestamp: string;
  error?: string;
  details?: string;
}

export interface QueryDiagnostics {
  queryStartTime: number;
  queryEndTime: number;
  duration: number;
  queryText: string;
  responseStatus: number | null;
  responseHeaders: Record<string, string>;
  responseSize: number | null;
}

interface UseInfluxDBQueryReturn {
  results: InfluxDBResult | null;
  loading: boolean;
  error: string | null;
  executeQuery: (sql: string) => Promise<void>;
  diagnostics: QueryDiagnostics | null;
}

export function useInfluxDBQuery(): UseInfluxDBQueryReturn {
  const [results, setResults] = useState<InfluxDBResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [diagnostics, setDiagnostics] = useState<QueryDiagnostics | null>(null);

  const executeQuery = useCallback(async (sql: string) => {
    if (!sql.trim()) {
      const errorMsg = 'Query cannot be empty';
      setError(errorMsg);
      console.error('[useInfluxDBQuery] ' + errorMsg);
      return;
    }

    setLoading(true);
    setError(null);
    setResults(null);

    const queryStartTime = performance.now();
    const diagnosticData: QueryDiagnostics = {
      queryStartTime,
      queryEndTime: 0,
      duration: 0,
      queryText: sql.substring(0, 200),
      responseStatus: null,
      responseHeaders: {},
      responseSize: null,
    };

    console.log('[useInfluxDBQuery] Starting query');
    console.log('[useInfluxDBQuery] Query text:', sql);
    console.log('[useInfluxDBQuery] Endpoint: /api/influxdb/query');

    try {
      console.log('[useInfluxDBQuery] Sending fetch request...');
      const response = await fetch('/api/influxdb/query', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ sql }),
      });

      const queryEndTime = performance.now();
      diagnosticData.queryEndTime = queryEndTime;
      diagnosticData.duration = queryEndTime - queryStartTime;
      diagnosticData.responseStatus = response.status;

      console.log('[useInfluxDBQuery] Response received');
      console.log('[useInfluxDBQuery] Status:', response.status);
      console.log('[useInfluxDBQuery] Response duration:', diagnosticData.duration.toFixed(2), 'ms');
      console.log('[useInfluxDBQuery] Content-Type:', response.headers.get('content-type'));
      console.log('[useInfluxDBQuery] Content-Length:', response.headers.get('content-length'));

      // Capture response headers for diagnostics
      const headersObj: Record<string, string> = {};
      response.headers.forEach((value, key) => {
        headersObj[key] = value;
      });
      diagnosticData.responseHeaders = headersObj;

      if (!response.ok) {
        let errorMessage = `HTTP ${response.status} ${response.statusText}`;
        let responseBody = '';
        try {
          const responseText = await response.text();
          responseBody = responseText;
          diagnosticData.responseSize = responseText.length;
          console.log('[useInfluxDBQuery] Response body (first 500 chars):', responseText.substring(0, 500));

          const errorData = JSON.parse(responseText);
          errorMessage = errorData.details || errorData.error || errorMessage;
        } catch (e) {
          console.log('[useInfluxDBQuery] Failed to parse response as JSON:', e);
          console.log('[useInfluxDBQuery] Raw response body:', responseBody.substring(0, 500));
        }
        console.error('[useInfluxDBQuery] Query failed:', errorMessage);
        throw new Error(errorMessage);
      }

      const responseText = await response.text();
      diagnosticData.responseSize = responseText.length;
      console.log('[useInfluxDBQuery] Response size:', diagnosticData.responseSize, 'bytes');

      const data: InfluxDBQueryResponse = JSON.parse(responseText);
      console.log('[useInfluxDBQuery] Parsed response data');
      console.log('[useInfluxDBQuery] Success:', data.success);

      if (!data.success) {
        const errorMsg = data.error || 'Query failed';
        console.error('[useInfluxDBQuery] Server error:', errorMsg);
        if (data.details) {
          console.error('[useInfluxDBQuery] Details:', data.details);
        }
        throw new Error(errorMsg);
      }

      if (data.results && data.results.length > 0) {
        const result = data.results[0];
        console.log('[useInfluxDBQuery] Result columns:', result.columns);
        console.log('[useInfluxDBQuery] Result rows:', result.values.length);
        setResults(result);
      } else {
        console.log('[useInfluxDBQuery] No results returned');
        setResults({ values: [], columns: [] });
      }

      setDiagnostics(diagnosticData);
      console.log('[useInfluxDBQuery] Query completed successfully');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      setError(message);
      console.error('[useInfluxDBQuery] Fetch error:', err);
      setDiagnostics(diagnosticData);
    } finally {
      setLoading(false);
    }
  }, []);

  return {
    results,
    loading,
    error,
    executeQuery,
    diagnostics,
  };
}
