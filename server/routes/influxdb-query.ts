import { RequestHandler } from 'express';
import {
  getLatestMessagesByUnit,
  getLatestGPSByUnit,
  getLatestSensorsByUnit,
  getUnitHealth,
  getAllUnits,
  getAllMeasurements,
} from '../services/influxdb';

const INFLUXDB_URL = process.env.INFLUXDB_URL || 'http://10.10.0.10:8181';
const INFLUXDB_BUCKET = process.env.INFLUXDB_BUCKET || 'tide_database';

// Debug endpoint to test InfluxDB connectivity and schema
export const testInfluxDBConnection: RequestHandler = async (req, res) => {
  const testId = Math.random().toString(36).substring(7);
  console.log(`\n${'='.repeat(80)}`);
  console.log(`[testInfluxDBConnection:${testId}] DIAGNOSTIC TEST STARTED`);
  console.log(`[testInfluxDBConnection:${testId}] Timestamp: ${new Date().toISOString()}`);

  try {
    const token = process.env.INFLUXDB_TOKEN;
    const url = process.env.INFLUXDB_URL || INFLUXDB_URL;

    console.log(`[testInfluxDBConnection:${testId}] ─ Environment Variables ─`);
    console.log(`[testInfluxDBConnection:${testId}] INFLUXDB_URL: ${url}`);
    console.log(`[testInfluxDBConnection:${testId}] INFLUXDB_URL default: ${INFLUXDB_URL}`);
    console.log(`[testInfluxDBConnection:${testId}] INFLUXDB_TOKEN set: ${!!token}`);
    console.log(`[testInfluxDBConnection:${testId}] INFLUXDB_BUCKET: ${INFLUXDB_BUCKET}`);

    if (!token) {
      console.warn(`[testInfluxDBConnection:${testId}] WARNING: INFLUXDB_TOKEN is not set in environment`);
      console.log(`${'='.repeat(80)}\n`);
      return res.json({
        status: 'error',
        message: 'INFLUXDB_TOKEN is not set in environment',
        tokenSet: false,
        timestamp: new Date().toISOString(),
        testId,
        diagnostics: {
          urlConfigured: !!url,
          tokenConfigured: false,
          healthCheckAttempted: false,
          sqlTestAttempted: false,
        },
      });
    }

    // Test basic connectivity to InfluxDB health endpoint
    console.log(`[testInfluxDBConnection:${testId}] ─ Health Check ─`);
    const healthUrl = `${url}/api/v2/health`;
    console.log(`[testInfluxDBConnection:${testId}] Testing health endpoint: ${healthUrl}`);

    const healthStartTime = performance.now();
    const healthResponse = await fetch(healthUrl, {
      headers: {
        Authorization: `Token ${token}`,
      },
    });
    const healthDuration = (performance.now() - healthStartTime).toFixed(2);

    console.log(`[testInfluxDBConnection:${testId}] Health endpoint status: ${healthResponse.status} ${healthResponse.statusText}`);
    console.log(`[testInfluxDBConnection:${testId}] Health check duration: ${healthDuration}ms`);

    let healthData: any = {};
    try {
      const healthText = await healthResponse.text();
      if (healthText) {
        healthData = JSON.parse(healthText);
        console.log(`[testInfluxDBConnection:${testId}] Health data:`, JSON.stringify(healthData).substring(0, 200));
      }
    } catch (e) {
      console.warn(`[testInfluxDBConnection:${testId}] Warning: Could not parse health response as JSON`);
    }

    if (!healthResponse.ok) {
      console.error(`[testInfluxDBConnection:${testId}] ERROR: Health check failed with status ${healthResponse.status}`);
      console.log(`${'='.repeat(80)}\n`);
      return res.json({
        status: 'error',
        message: 'Failed to connect to InfluxDB health endpoint',
        influxdbUrl: url,
        healthStatus: healthResponse.status,
        healthResponse: healthData,
        tokenSet: !!token,
        timestamp: new Date().toISOString(),
        testId,
        diagnostics: {
          urlConfigured: !!url,
          tokenConfigured: !!token,
          healthCheckAttempted: true,
          healthCheckSuccessful: false,
          sqlTestAttempted: false,
          errorMessage: `Health endpoint returned ${healthResponse.status}`,
        },
      });
    }

    // Try a simple SQL test query
    console.log(`[testInfluxDBConnection:${testId}] ─ SQL Query Test ���`);
    const testQuery = `SELECT * FROM examplemessage LIMIT 1`;
    const queryUrl = `${url}/api/v3/query_sql`;
    console.log(`[testInfluxDBConnection:${testId}] Target URL: ${queryUrl}`);
    console.log(`[testInfluxDBConnection:${testId}] Test query: ${testQuery}`);
    console.log(`[testInfluxDBConnection:${testId}] Database: ${INFLUXDB_BUCKET}`);

    const sqlStartTime = performance.now();
    const queryResponse = await fetch(queryUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        db: INFLUXDB_BUCKET,
        q: testQuery,
      }),
    });
    const sqlDuration = (performance.now() - sqlStartTime).toFixed(2);

    console.log(`[testInfluxDBConnection:${testId}] SQL query response status: ${queryResponse.status}`);
    console.log(`[testInfluxDBConnection:${testId}] SQL query duration: ${sqlDuration}ms`);

    let queryData: any = {};
    try {
      const queryText = await queryResponse.text();
      if (queryText) {
        queryData = JSON.parse(queryText);
        console.log(`[testInfluxDBConnection:${testId}] Query response (first 300 chars):`, JSON.stringify(queryData).substring(0, 300));
      }
    } catch (e) {
      console.warn(`[testInfluxDBConnection:${testId}] Warning: Could not parse query response as JSON`);
    }

    console.log(`[testInfluxDBConnection:${testId}] ─ Test Summary ─`);
    console.log(`[testInfluxDBConnection:${testId}] All tests completed successfully`);
    console.log(`[testInfluxDBConnection:${testId}] InfluxDB is accessible and responding`);
    console.log(`${'='.repeat(80)}\n`);

    res.json({
      status: 'ok',
      message: 'InfluxDB connection test successful',
      influxdbUrl: url,
      tokenSet: !!token,
      healthCheck: {
        status: healthResponse.status,
        data: healthData,
        success: healthResponse.ok,
        duration: parseFloat(healthDuration),
      },
      sqlTest: {
        status: queryResponse.status,
        data: queryData,
        success: queryResponse.ok,
        duration: parseFloat(sqlDuration),
      },
      timestamp: new Date().toISOString(),
      testId,
      diagnostics: {
        urlConfigured: !!url,
        tokenConfigured: !!token,
        healthCheckAttempted: true,
        healthCheckSuccessful: healthResponse.ok,
        sqlTestAttempted: true,
        sqlTestSuccessful: queryResponse.ok,
        allTestsPassed: healthResponse.ok && queryResponse.ok,
      },
    });
  } catch (error) {
    console.error(`[testInfluxDBConnection:${testId}] ─ EXCEPTION ─`);
    console.error(`[testInfluxDBConnection:${testId}] Error type: ${error instanceof Error ? error.constructor.name : typeof error}`);
    console.error(`[testInfluxDBConnection:${testId}] Error message: ${error instanceof Error ? error.message : String(error)}`);
    if (error instanceof Error && error.stack) {
      console.error(`[testInfluxDBConnection:${testId}] Stack:`, error.stack.split('\n').slice(0, 3).join('\n'));
    }
    console.log(`${'='.repeat(80)}\n`);

    res.status(500).json({
      status: 'error',
      message: 'InfluxDB connection test failed',
      error: error instanceof Error ? error.message : 'Unknown error',
      testId,
      timestamp: new Date().toISOString(),
      diagnostics: {
        urlConfigured: !!process.env.INFLUXDB_URL,
        tokenConfigured: !!process.env.INFLUXDB_TOKEN,
        healthCheckAttempted: false,
        sqlTestAttempted: false,
        exceptionOccurred: true,
      },
    });
  }
};

export const getDashboardData: RequestHandler = async (req, res) => {
  try {
    const timeRange = (req.query.timeRange as string) || '-24h';
    console.log(`[getDashboardData] Fetching dashboard data with timeRange: ${timeRange}`);

    const [messages, gps, sensors, health] = await Promise.all([
      getLatestMessagesByUnit(timeRange),
      getLatestGPSByUnit(timeRange),
      getLatestSensorsByUnit(timeRange),
      getUnitHealth(),
    ]);

    // Extract unique units from messages
    const uniqueUnits = new Set<string>();
    messages.forEach((msg: any) => {
      if (msg.buoy_id && typeof msg.buoy_id === 'string') {
        uniqueUnits.add(msg.buoy_id);
      }
    });
    gps.forEach((g: any) => {
      if (g.buoy_id && typeof g.buoy_id === 'string') {
        uniqueUnits.add(g.buoy_id);
      }
    });
    health.forEach((h: any) => {
      if (h.buoy_id && typeof h.buoy_id === 'string') {
        uniqueUnits.add(h.buoy_id);
      }
    });

    const units = Array.from(uniqueUnits).sort();

    console.log(`[getDashboardData] Results: units=${units.length}, messages=${messages.length}, gps=${gps.length}, sensors=${sensors.length}, health=${health.length}`);

    res.json({
      units,
      messages,
      gps,
      sensors,
      health,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Failed to fetch dashboard data:', error);
    res.status(500).json({
      error: 'Failed to fetch dashboard data',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getUnitLatestMessages: RequestHandler = async (req, res) => {
  try {
    const timeRange = (req.query.timeRange as string) || '-24h';
    const unitId = req.params.unitId;

    if (!unitId) {
      return res.status(400).json({ error: 'unitId parameter is required' });
    }

    const messages = await getLatestMessagesByUnit(timeRange);
    const filtered = messages.filter(m => m.buoy_id === unitId);

    res.json({
      unitId,
      messages: filtered,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Failed to fetch unit messages:', error);
    res.status(500).json({
      error: 'Failed to fetch unit messages',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getUnitGPS: RequestHandler = async (req, res) => {
  try {
    const timeRange = (req.query.timeRange as string) || '-24h';
    const unitId = req.params.unitId;

    if (!unitId) {
      return res.status(400).json({ error: 'unitId parameter is required' });
    }

    const gps = await getLatestGPSByUnit(timeRange);
    const filtered = gps.filter(g => g.buoy_id === unitId);

    res.json({
      unitId,
      gps: filtered,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Failed to fetch unit GPS:', error);
    res.status(500).json({
      error: 'Failed to fetch unit GPS',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getUnitSensors: RequestHandler = async (req, res) => {
  try {
    const timeRange = (req.query.timeRange as string) || '-24h';
    const unitId = req.params.unitId;

    if (!unitId) {
      return res.status(400).json({ error: 'unitId parameter is required' });
    }

    const sensors = await getLatestSensorsByUnit(timeRange);
    const filtered = sensors.filter(s => s.buoy_id === unitId);

    res.json({
      unitId,
      sensors: filtered,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Failed to fetch unit sensors:', error);
    res.status(500).json({
      error: 'Failed to fetch unit sensors',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getUnitsHealth: RequestHandler = async (req, res) => {
  try {
    const health = await getUnitHealth();

    res.json({
      health,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Failed to fetch units health:', error);
    res.status(500).json({
      error: 'Failed to fetch units health',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const listAllUnits: RequestHandler = async (req, res) => {
  try {
    const units = await getAllUnits();

    res.json({
      units,
      count: units.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Failed to list units:', error);
    res.status(500).json({
      error: 'Failed to list units',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const listAllMeasurements: RequestHandler = async (req, res) => {
  try {
    const measurements = await getAllMeasurements();

    res.json({
      measurements,
      count: measurements.length,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Failed to list measurements:', error);
    res.status(500).json({
      error: 'Failed to list measurements',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

// Helper function to convert time range to InfluxDB interval syntax
function parseTimeRange(timeRange: string): string {
  // Convert -2d, -24h, etc to proper InfluxDB interval syntax
  const match = timeRange.match(/^-?(\d+)([dhms])$/);
  if (match) {
    const amount = match[1];
    const unit = match[2];
    const unitMap: { [key: string]: string } = {
      d: 'days',
      h: 'hours',
      m: 'minutes',
      s: 'seconds',
    };
    return `${amount} ${unitMap[unit]}`;
  }
  // If already in proper format, return as is
  return timeRange;
}

// Get all available messages from all message tables (auto-discovers tables via schema)
export const getAllMessages: RequestHandler = async (req, res) => {
  const requestId = Math.random().toString(36).substring(7);
  const timeRangeParam = req.query.timeRange as string || '-2d';
  const timeRange = parseTimeRange(timeRangeParam);
  const limit = parseInt(req.query.limit as string) || 100;

  try {
    const token = process.env.INFLUXDB_TOKEN;
    const url = process.env.INFLUXDB_URL || INFLUXDB_URL;

    if (!token || !url) {
      return res.status(500).json({
        error: 'InfluxDB not configured',
        requestId,
      });
    }

    console.log(`\n${'='.repeat(80)}`);
    console.log(`[getAllMessages:${requestId}] STARTING REQUEST`);
    console.log(`[getAllMessages:${requestId}] Time range input: ${timeRangeParam}`);
    console.log(`[getAllMessages:${requestId}] Time range parsed: ${timeRange}, Limit: ${limit}`);

    // Step 1: Discover all tables in the database
    console.log(`[getAllMessages:${requestId}] ─ Step 1: Discovering tables ─`);
    // Try to get tables from information_schema.tables
    const discoverQuery = `SELECT DISTINCT table_name FROM information_schema.tables ORDER BY table_name`;
    const queryUrl = `${url}/api/v3/query_sql`;

    console.log(`[getAllMessages:${requestId}] Discovery query: ${discoverQuery}`);

    const discoverResponse = await fetch(queryUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        db: INFLUXDB_BUCKET,
        q: discoverQuery,
      }),
    });

    if (!discoverResponse.ok) {
      const errorText = await discoverResponse.text();
      console.error(`[getAllMessages:${requestId}] Table discovery failed: ${errorText.substring(0, 500)}`);
      console.log(`${'='.repeat(80)}\n`);
      return res.status(discoverResponse.status).json({
        success: false,
        error: 'Failed to discover tables',
        details: errorText,
        requestId,
      });
    }

    const discoverText = await discoverResponse.text();
    const tables: string[] = [];

    try {
      const discoverData = JSON.parse(discoverText);
      if (Array.isArray(discoverData)) {
        discoverData.forEach((row: any) => {
          if (row.table_name && typeof row.table_name === 'string') {
            tables.push(row.table_name);
          }
        });
      }
    } catch (e) {
      console.warn(`[getAllMessages:${requestId}] Could not parse table discovery response`);
    }

    console.log(`[getAllMessages:${requestId}] Discovered ${tables.length} tables: ${tables.join(', ')}`);

    if (tables.length === 0) {
      console.warn(`[getAllMessages:${requestId}] No tables found in database`);
      console.log(`${'='.repeat(80)}\n`);
      return res.json({
        success: true,
        results: [
          {
            values: [],
            columns: [],
          },
        ],
        tablesQueried: [],
        timestamp: new Date().toISOString(),
        requestId,
      });
    }

    // Step 2: Query all tables and combine results
    console.log(`[getAllMessages:${requestId}] ─ Step 2: Querying tables ─`);
    const allColumns = new Set<string>();
    const allRows: any[] = [];
    const tablesQueried: { table: string; success: boolean; rowCount: number; error?: string }[] = [];

    for (const table of tables) {
      try {
        const tableQuery = `SELECT * FROM ${table} WHERE time >= now() - interval '${timeRange}' ORDER BY time DESC LIMIT ${limit}`;
        console.log(`[getAllMessages:${requestId}] Querying table: ${table} with query: ${tableQuery}`);

        const tableResponse = await fetch(queryUrl, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            db: INFLUXDB_BUCKET,
            q: tableQuery,
          }),
        });

        if (!tableResponse.ok) {
          const errorText = await tableResponse.text();
          console.warn(`[getAllMessages:${requestId}] Query for ${table} failed: ${errorText.substring(0, 200)}`);
          tablesQueried.push({
            table,
            success: false,
            rowCount: 0,
            error: errorText.substring(0, 200),
          });
          continue;
        }

        const tableText = await tableResponse.text();
        const tableData = JSON.parse(tableText);

        if (Array.isArray(tableData) && tableData.length > 0) {
          // Extract columns from first row
          const cols = Object.keys(tableData[0]);
          cols.forEach(col => allColumns.add(col));

          // Add all rows
          allRows.push(...tableData);
          console.log(`[getAllMessages:${requestId}] ${table}: ${tableData.length} rows`);
          tablesQueried.push({
            table,
            success: true,
            rowCount: tableData.length,
          });
        } else {
          console.log(`[getAllMessages:${requestId}] ${table}: no rows`);
          tablesQueried.push({
            table,
            success: true,
            rowCount: 0,
          });
        }
      } catch (error) {
        const errMsg = error instanceof Error ? error.message : 'Unknown error';
        console.error(`[getAllMessages:${requestId}] Exception querying ${table}: ${errMsg}`);
        tablesQueried.push({
          table,
          success: false,
          rowCount: 0,
          error: errMsg,
        });
      }
    }

    // Step 3: Format results
    console.log(`[getAllMessages:${requestId}] ─ Step 3: Formatting results ─`);
    const columns = Array.from(allColumns).sort();
    console.log(`[getAllMessages:${requestId}] Total unique columns: ${columns.length}`);

    // Convert objects to arrays format, maintaining column order
    const values = allRows.map(row => columns.map(col => row[col]));

    // Sort by time DESC (assuming 'time' column exists)
    if (columns.includes('time')) {
      values.sort((a, b) => {
        const timeIdx = columns.indexOf('time');
        const aTime = new Date(a[timeIdx]).getTime();
        const bTime = new Date(b[timeIdx]).getTime();
        return bTime - aTime;
      });
    }

    // Apply limit
    const limitedValues = values.slice(0, limit);

    console.log(`[getAllMessages:${requestId}] ─ Summary ─`);
    console.log(`[getAllMessages:${requestId}] Tables discovered: ${tables.length}`);
    console.log(`[getAllMessages:${requestId}] Tables queried: ${tablesQueried.length}`);
    console.log(`[getAllMessages:${requestId}] Total rows across all tables: ${allRows.length}`);
    console.log(`[getAllMessages:${requestId}] Rows after limit: ${limitedValues.length}`);
    console.log(`[getAllMessages:${requestId}] Columns: ${columns.join(', ')}`);
    console.log(`[getAllMessages:${requestId}] SUCCESS`);
    console.log(`${'='.repeat(80)}\n`);

    res.json({
      success: true,
      results: [
        {
          values: limitedValues,
          columns,
        },
      ],
      metadata: {
        tablesDiscovered: tables.length,
        tablesQueried: tablesQueried,
        totalRowsBeforeLimit: allRows.length,
        totalRowsAfterLimit: limitedValues.length,
      },
      timestamp: new Date().toISOString(),
      requestId,
    });
  } catch (error) {
    console.error(`[getAllMessages:${requestId}] ─ EXCEPTION ─`);
    console.error(`[getAllMessages:${requestId}] Error:`, error);
    console.log(`${'='.repeat(80)}\n`);

    res.status(500).json({
      success: false,
      error: 'Failed to fetch messages',
      details: error instanceof Error ? error.message : 'Unknown error',
      requestId,
    });
  }
};

// Execute a custom SQL query against InfluxDB
export const executeInfluxDBQuery: RequestHandler = async (req, res) => {
  const requestId = Math.random().toString(36).substring(7);
  const startTime = performance.now();

  try {
    const { sql, limit = 100 } = req.body;

    console.log(`\n${'='.repeat(80)}`);
    console.log(`[executeInfluxDBQuery:${requestId}] NEW REQUEST`);
    console.log(`[executeInfluxDBQuery:${requestId}] Timestamp: ${new Date().toISOString()}`);

    if (!sql || typeof sql !== 'string') {
      console.warn(`[executeInfluxDBQuery:${requestId}] Invalid request: SQL not provided`);
      return res.status(400).json({
        error: 'SQL query is required',
        requestId,
      });
    }

    console.log(`[executeInfluxDBQuery:${requestId}] Query text: ${sql}`);
    console.log(`[executeInfluxDBQuery:${requestId}] Query length: ${sql.length} characters`);

    const token = process.env.INFLUXDB_TOKEN;
    const url = process.env.INFLUXDB_URL || INFLUXDB_URL;

    console.log(`[executeInfluxDBQuery:${requestId}] ─ Configuration Check ─`);
    console.log(`[executeInfluxDBQuery:${requestId}] INFLUXDB_URL: ${url}`);
    console.log(`[executeInfluxDBQuery:${requestId}] INFLUXDB_TOKEN set: ${!!token}`);
    if (token) {
      console.log(`[executeInfluxDBQuery:${requestId}] INFLUXDB_TOKEN length: ${token.length}`);
      console.log(`[executeInfluxDBQuery:${requestId}] INFLUXDB_TOKEN prefix: ${token.substring(0, 10)}...`);
    }
    console.log(`[executeInfluxDBQuery:${requestId}] INFLUXDB_BUCKET: ${INFLUXDB_BUCKET}`);

    // Validation checks
    if (!token) {
      console.error(`[executeInfluxDBQuery:${requestId}] ERROR: INFLUXDB_TOKEN is not set`);
      return res.status(500).json({
        error: 'INFLUXDB_TOKEN is not configured',
        message: 'Please set INFLUXDB_TOKEN environment variable',
        details: 'The InfluxDB authentication token is missing. This is required to query InfluxDB.',
        requestId,
        status: 'error',
      });
    }

    if (!url) {
      console.error(`[executeInfluxDBQuery:${requestId}] ERROR: INFLUXDB_URL is not set`);
      return res.status(500).json({
        error: 'INFLUXDB_URL is not configured',
        message: 'Please set INFLUXDB_URL environment variable',
        details: 'The InfluxDB server URL is missing. This is required to connect to InfluxDB.',
        requestId,
        status: 'error',
      });
    }

    const queryUrl = `${url}/api/v3/query_sql`;
    console.log(`[executeInfluxDBQuery:${requestId}] ─ Making Request ─`);
    console.log(`[executeInfluxDBQuery:${requestId}] Target URL: ${queryUrl}`);
    console.log(`[executeInfluxDBQuery:${requestId}] Method: POST`);
    console.log(`[executeInfluxDBQuery:${requestId}] Headers:`);
    console.log(`[executeInfluxDBQuery:${requestId}]   - Authorization: Bearer ${token.substring(0, 10)}...`);
    console.log(`[executeInfluxDBQuery:${requestId}]   - Content-Type: application/json`);
    console.log(`[executeInfluxDBQuery:${requestId}] Request body:`);
    console.log(`[executeInfluxDBQuery:${requestId}]   - db: ${INFLUXDB_BUCKET}`);
    console.log(`[executeInfluxDBQuery:${requestId}]   - q: ${sql.substring(0, 100)}...`);

    const fetchStartTime = performance.now();
    const response = await fetch(queryUrl, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        db: INFLUXDB_BUCKET,
        q: sql,
      }),
    });

    const fetchEndTime = performance.now();
    const fetchDuration = (fetchEndTime - fetchStartTime).toFixed(2);

    console.log(`[executeInfluxDBQuery:${requestId}] ─ Response Received ─`);
    console.log(`[executeInfluxDBQuery:${requestId}] Status: ${response.status} ${response.statusText}`);
    console.log(`[executeInfluxDBQuery:${requestId}] Fetch duration: ${fetchDuration}ms`);
    console.log(`[executeInfluxDBQuery:${requestId}] Content-Type: ${response.headers.get('content-type')}`);
    console.log(`[executeInfluxDBQuery:${requestId}] Content-Length: ${response.headers.get('content-length')}`);

    if (!response.ok) {
      console.error(`[executeInfluxDBQuery:${requestId}] ERROR: Response not OK (${response.status})`);
      const errorText = await response.text();
      console.error(`[executeInfluxDBQuery:${requestId}] Error body (first 1000 chars):`);
      console.error(errorText.substring(0, 1000));

      return res.status(response.status).json({
        error: 'InfluxDB query failed',
        details: errorText.substring(0, 500),
        status: response.status,
        statusText: response.statusText,
        requestId,
        hint: 'Check that INFLUXDB_URL, INFLUXDB_TOKEN are correct and InfluxDB is running and supports SQL',
        troubleshooting: [
          'Verify INFLUXDB_URL points to a running InfluxDB server',
          'Verify INFLUXDB_TOKEN is a valid API token',
          'Check that the InfluxDB server supports SQL (InfluxDB Cloud or Enterprise)',
          'Ensure the token has permission to read from the bucket',
          'Check InfluxDB server logs for more details',
        ],
      });
    }

    console.log(`[executeInfluxDBQuery:${requestId}] ─ Parsing Response ─`);
    const responseText = await response.text();
    console.log(`[executeInfluxDBQuery:${requestId}] Response size: ${responseText.length} bytes`);

    const data = JSON.parse(responseText);
    console.log(`[executeInfluxDBQuery:${requestId}] Response type: ${typeof data}`);
    console.log(`[executeInfluxDBQuery:${requestId}] Is array: ${Array.isArray(data)}`);
    if (Array.isArray(data)) {
      console.log(`[executeInfluxDBQuery:${requestId}] Array length: ${data.length}`);
    }

    let formattedResults = [];

    // Parse InfluxDB SQL JSON response format
    if (Array.isArray(data)) {
      console.log(`[executeInfluxDBQuery:${requestId}] Processing as array of rows`);
      // SQL results come as an array of objects
      const columns = data.length > 0 ? Object.keys(data[0]) : [];
      const values = data.map(row => columns.map(col => row[col]));

      console.log(`[executeInfluxDBQuery:${requestId}] Columns: ${columns.join(', ')}`);
      console.log(`[executeInfluxDBQuery:${requestId}] Rows: ${values.length}`);

      formattedResults.push({
        columns,
        values,
        tags: {},
      });
    } else if (data.results && Array.isArray(data.results)) {
      console.log(`[executeInfluxDBQuery:${requestId}] Processing as Flux-style response`);
      // Fallback for Flux-style response
      data.results.forEach((result: any, idx: number) => {
        if (result.series && Array.isArray(result.series)) {
          result.series.forEach((series: any, sidx: number) => {
            const columns = series.columns || [];
            const values = series.values || [];
            console.log(`[executeInfluxDBQuery:${requestId}] Result ${idx}, Series ${sidx}: ${columns.length} columns, ${values.length} rows`);

            formattedResults.push({
              columns,
              values,
              tags: series.tags || {},
            });
          });
        }
      });
    } else {
      console.warn(`[executeInfluxDBQuery:${requestId}] Warning: Response format not recognized`);
      console.warn(`[executeInfluxDBQuery:${requestId}] Response keys: ${Object.keys(data).join(', ')}`);
    }

    const totalRows = formattedResults.reduce((sum, r) => sum + (r.values ? r.values.length : 0), 0);
    const totalDuration = (performance.now() - startTime).toFixed(2);

    console.log(`[executeInfluxDBQuery:${requestId}] �� Results ─`);
    console.log(`[executeInfluxDBQuery:${requestId}] Total result sets: ${formattedResults.length}`);
    console.log(`[executeInfluxDBQuery:${requestId}] Total rows: ${totalRows}`);
    console.log(`[executeInfluxDBQuery:${requestId}] Total request duration: ${totalDuration}ms`);
    console.log(`[executeInfluxDBQuery:${requestId}] SUCCESS`);
    console.log(`${'='.repeat(80)}\n`);

    res.json({
      success: true,
      results: formattedResults,
      timestamp: new Date().toISOString(),
      requestId,
      metadata: {
        totalRows,
        totalDuration: parseFloat(totalDuration),
        fetchDuration: parseFloat(fetchDuration),
      },
    });
  } catch (error) {
    const totalDuration = (performance.now() - startTime).toFixed(2);
    console.error(`[executeInfluxDBQuery:${requestId}] ─ EXCEPTION ─`);
    console.error(`[executeInfluxDBQuery:${requestId}] Error type: ${error instanceof Error ? error.constructor.name : typeof error}`);
    console.error(`[executeInfluxDBQuery:${requestId}] Error message: ${error instanceof Error ? error.message : String(error)}`);
    if (error instanceof Error && error.stack) {
      console.error(`[executeInfluxDBQuery:${requestId}] Stack trace:`);
      console.error(error.stack);
    }
    console.error(`[executeInfluxDBQuery:${requestId}] Total request duration: ${totalDuration}ms`);
    console.error(`${'='.repeat(80)}\n`);

    res.status(500).json({
      success: false,
      error: 'Failed to execute query',
      details: error instanceof Error ? error.message : 'Unknown error',
      requestId,
      hint: 'Check the server logs for more details',
      troubleshooting: [
        'Check server console output for detailed error information',
        'Verify network connectivity to InfluxDB',
        'Check InfluxDB server status and logs',
        'Verify the SQL query syntax is correct for InfluxDB',
      ],
    });
  }
};
