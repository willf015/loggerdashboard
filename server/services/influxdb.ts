import { toNanoDate } from 'influx';

const INFLUXDB_URL = process.env.INFLUXDB_URL || 'http://10.10.0.10:8181';
const INFLUXDB_TOKEN = process.env.INFLUXDB_TOKEN;
const INFLUXDB_DATABASE = process.env.INFLUXDB_DATABASE || 'TIDE_Database';

interface InfluxDBQueryResult {
  records: any[];
  _raw?: string;
}


async function queryInfluxDB(query: string): Promise<any[]> {
  if (!INFLUXDB_TOKEN) {
    throw new Error('INFLUXDB_TOKEN environment variable not set');
  }

  try {
    // InfluxDB v3 - try SQL endpoints in order
    const endpoints = [
      // InfluxDB v3 SQL API - primary endpoint
      {
        url: `${INFLUXDB_URL}/api/v1/query_sql`,
        body: { database: INFLUXDB_DATABASE, sql: query },
        method: 'POST' as const,
      },
      // Alternative: POST to /query with sql parameter
      {
        url: `${INFLUXDB_URL}/api/v1/query`,
        body: { database: INFLUXDB_DATABASE, sql: query },
        method: 'POST' as const,
      },
      // Fallback: Try GET with parameters
      {
        url: `${INFLUXDB_URL}/query`,
        params: { q: query, db: INFLUXDB_DATABASE },
        method: 'GET' as const,
      },
    ];

    let response: Response | null = null;

    for (const endpoint of endpoints) {
      try {
        let fetchUrl = endpoint.url;
        let fetchOptions: RequestInit = {
          method: endpoint.method,
          headers: {
            Authorization: `Token ${INFLUXDB_TOKEN}`,
            'Content-Type': endpoint.method === 'POST' ? 'application/json' : 'application/x-www-form-urlencoded',
            Accept: 'application/json',
          },
        };

        if (endpoint.method === 'GET' && (endpoint as any).params) {
          const params = new URLSearchParams((endpoint as any).params as Record<string, string>);
          fetchUrl = `${endpoint.url}?${params.toString()}`;
        } else if (endpoint.method === 'POST' && (endpoint as any).body) {
          fetchOptions.body = JSON.stringify((endpoint as any).body);
        }

        console.log(`[InfluxDB] Trying: ${endpoint.method} ${endpoint.url}`);
        const res = await fetch(fetchUrl, fetchOptions);
        const text = await res.text();

        console.log(`[InfluxDB] Response status: ${res.status}, length: ${text.length}`);

        // If status is 2xx, we got a valid response
        if (res.ok) {
          console.log(`[InfluxDB] Got successful response (${res.status}), first 200 chars: ${text.substring(0, 200)}`);
          response = new Response(text, {
            status: res.status,
            statusText: res.statusText,
            headers: new Headers({ 'content-type': 'application/json' }),
          });
          console.log(`[InfluxDB] ✓ Success with endpoint: ${endpoint.method} ${endpoint.url}`);
          break;
        } else {
          console.log(`[InfluxDB] Error response (${res.status}): ${text.substring(0, 300)}`);
        }
      } catch (error) {
        console.warn(`[InfluxDB] Endpoint failed:`, (error as Error).message);
      }
    }

    if (!response) {
      throw new Error(`All SQL endpoints failed. Check InfluxDB v3 REST API documentation.`);
    }

    const text = await response.text();
    console.log(`[InfluxDB] Status: ${response.status}, Response (first 500 chars): ${text.substring(0, 500)}`);

    if (!response.ok) {
      console.error(`[InfluxDB] Query failed: ${response.status} - ${text}`);
      throw new Error(`InfluxDB query failed: ${response.status} ${response.statusText}`);
    }

    // Check if response is literally "not found" text
    if (text.trim().toLowerCase() === 'not found') {
      console.warn(`[InfluxDB] Endpoint returned "not found" - trying alternative endpoint`);
      throw new Error(`InfluxDB endpoint not found. Tried: ${INFLUXDB_URL}/api/v1/query_sql`);
    }

    let data: any;
    try {
      data = JSON.parse(text);
    } catch (e) {
      console.error(`[InfluxDB] Failed to parse JSON response:`, text);
      return [];
    }

    // InfluxDB v3 SQL returns rows directly as an array or in a results wrapper
    let results: any[] = [];

    console.log(`[InfluxDB] Response type: ${typeof data}, is array: ${Array.isArray(data)}`);
    console.log(`[InfluxDB] Response structure keys:`, Array.isArray(data) ? 'array' : Object.keys(data).slice(0, 5));

    if (Array.isArray(data)) {
      // Direct array of rows
      results = data;
      console.log(`[InfluxDB] Parsed as direct array: ${results.length} rows`);
    } else if (data.results && Array.isArray(data.results)) {
      // Handle results array format with series
      console.log(`[InfluxDB] Found ${data.results.length} result sets`);
      for (const result of data.results) {
        if (result.series && Array.isArray(result.series)) {
          for (const series of result.series) {
            if (series.values && Array.isArray(series.values)) {
              // Convert series values to objects using column names
              const columns = series.columns || [];
              const values = series.values.map((row: any[]) => {
                const obj: any = {};
                columns.forEach((col, idx) => {
                  obj[col] = row[idx];
                });
                return obj;
              });
              results.push(...values);
            }
          }
        }
      }
    } else if (data.statement_id !== undefined && data.series) {
      // Single statement response format
      const columns = data.columns || [];
      if (data.series && Array.isArray(data.series)) {
        results = data.series.map((row: any[]) => {
          const obj: any = {};
          columns.forEach((col, idx) => {
            obj[col] = row[idx];
          });
          return obj;
        });
      }
    } else if (data.columns && data.values) {
      // Another possible format: top-level columns and values
      console.log(`[InfluxDB] Parsing columns+values format`);
      const columns = data.columns || [];
      if (Array.isArray(data.values)) {
        results = data.values.map((row: any[]) => {
          const obj: any = {};
          columns.forEach((col, idx) => {
            obj[col] = row[idx];
          });
          return obj;
        });
      }
    } else if (data[0] && typeof data[0] === 'object' && !Array.isArray(data[0])) {
      // Raw objects
      console.log(`[InfluxDB] Parsing as raw objects`);
      results = data;
    }

    console.log(`[InfluxDB] Query returned ${results.length} records`);
    return results;
  } catch (error) {
    console.error('InfluxDB query error:', error);
    throw error;
  }
}


export async function getLatestMessagesByUnit(timeRange: string = '-24h'): Promise<any[]> {
  // Query all message tables and combine results
  const tables = [
    'statusmessage',
    'heartbeatmessage',
    'demohumidtemmessage',
    'demopowermessage',
    'demopressuremessage',
    'examplemessage',
  ];

  try {
    const allResults: any[] = [];

    for (const table of tables) {
      try {
        const query = `SELECT * FROM ${table} LIMIT 500`;
        const results = await queryInfluxDB(query);
        console.log(`[getLatestMessagesByUnit] Retrieved ${results.length} records from ${table}`);
        allResults.push(...results);
      } catch (error) {
        console.warn(`[getLatestMessagesByUnit] Failed to query ${table}:`, error);
      }
    }

    // Sort by time descending (most recent first)
    allResults.sort((a, b) => {
      const timeA = a.time ? new Date(a.time).getTime() : 0;
      const timeB = b.time ? new Date(b.time).getTime() : 0;
      return timeB - timeA;
    });

    console.log(`[getLatestMessagesByUnit] Retrieved ${allResults.length} total message records from all tables`);
    if (allResults.length > 0) {
      console.log(`[getLatestMessagesByUnit] Sample record keys:`, Object.keys(allResults[0]));
    }
    return allResults;
  } catch (error) {
    console.error('Failed to fetch latest messages:', error);
    return [];
  }
}

export async function getLatestGPSByUnit(timeRange: string = '-24h'): Promise<any[]> {
  const query = `SELECT * FROM statusmessage ORDER BY time DESC LIMIT 100`;

  try {
    const results = await queryInfluxDB(query);
    console.log(`[getLatestGPSByUnit] Retrieved ${results.length} GPS records`);
    return results;
  } catch (error) {
    console.error('Failed to fetch latest GPS:', error);
    return [];
  }
}

export async function getLatestSensorsByUnit(timeRange: string = '-24h'): Promise<any[]> {
  const query = `SELECT * FROM demohumidtemmessage ORDER BY time DESC LIMIT 100`;

  try {
    const results = await queryInfluxDB(query);
    console.log(`[getLatestSensorsByUnit] Retrieved ${results.length} sensor records`);
    return results;
  } catch (error) {
    console.error('Failed to fetch latest sensors:', error);
    return [];
  }
}

export async function getUnitHealth(): Promise<any[]> {
  const query = `SELECT * FROM heartbeatmessage ORDER BY time DESC LIMIT 100`;

  try {
    const results = await queryInfluxDB(query);
    console.log(`[getUnitHealth] Retrieved ${results.length} health records`);
    return results;
  } catch (error) {
    console.error('Failed to fetch unit health:', error);
    return [];
  }
}

export async function getAllUnits(): Promise<string[]> {
  // Note: SELECT DISTINCT doesn't work in InfluxDB v3 SQL, so we get all messages and extract unique units
  const query = `SELECT buoy_id FROM statusmessage LIMIT 500`;

  try {
    const results = await queryInfluxDB(query);
    console.log('[getAllUnits] Raw results count:', results.length);

    // Extract unique unit IDs from the 'buoy_id' field
    const units = new Set<string>();
    results.forEach((r: any) => {
      if (r.buoy_id && typeof r.buoy_id === 'string' && r.buoy_id.trim()) {
        units.add(r.buoy_id);
      }
    });

    const unitArray = Array.from(units).sort();
    console.log(`[getAllUnits] Found ${unitArray.length} units: ${unitArray.join(', ')}`);
    if (unitArray.length === 0) {
      console.warn('[getAllUnits] No units found in InfluxDB');
    }
    return unitArray;
  } catch (error) {
    console.error('Failed to fetch units:', error);
    return [];
  }
}
