const INFLUXDB_URL = process.env.INFLUXDB_URL || 'http://10.10.0.10:8181';
const INFLUXDB_TOKEN = process.env.INFLUXDB_TOKEN || 'apiv3_d-QTUyklZ_0VuTov1HYxUb4nUS_MW276w0HhOa8SZV4Yf2rjGfdUdaSCzTk4kT00sqHkTTEdN9f7ml24zDXLuAsqHkTTEdN9f7ml24zDXLuA';
const INFLUXDB_BUCKET = process.env.INFLUXDB_BUCKET || 'tide_database';

interface InfluxDBQueryResult {
  records: any[];
  _raw?: string;
}

async function queryInfluxDB(sqlQuery: string): Promise<any[]> {
  if (!INFLUXDB_TOKEN) {
    throw new Error('INFLUXDB_TOKEN environment variable not set');
  }

  try {
    console.log(`[InfluxDB] Executing SQL query: ${sqlQuery.substring(0, 100)}...`);
    console.log(`[InfluxDB] URL: ${INFLUXDB_URL}`);
    console.log(`[InfluxDB] Token set: ${!!INFLUXDB_TOKEN}`);

    // InfluxDB SQL query endpoint
    const url = `${INFLUXDB_URL}/api/v2/query`;

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        Authorization: `Token ${INFLUXDB_TOKEN}`,
        'Content-Type': 'application/sql',
        Accept: 'application/json',
      },
      body: sqlQuery,
    });

    console.log(`[InfluxDB] Response status: ${response.status}`);

    if (!response.ok) {
      const text = await response.text();
      console.error(`[InfluxDB] Query failed (${response.status}): ${text.substring(0, 300)}`);
      throw new Error(`InfluxDB query failed: ${response.status}`);
    }

    const data = await response.json();
    const results: any[] = [];

    // Parse InfluxDB v2.x JSON response format
    if (data.results && Array.isArray(data.results)) {
      data.results.forEach((result: any) => {
        if (result.series && Array.isArray(result.series)) {
          result.series.forEach((series: any) => {
            const columns = series.columns || [];
            const values = series.values || [];

            values.forEach((row: any) => {
              const obj: any = {};
              columns.forEach((col: string, idx: number) => {
                obj[col] = row[idx];
              });
              results.push(obj);
            });
          });
        }
      });
    }

    console.log(`[InfluxDB] Query returned ${results.length} records`);
    return results;
  } catch (error) {
    console.error('InfluxDB query error:', error);
    throw error;
  }
}

export async function getLatestMessagesByUnit(timeRange: string = '-24h'): Promise<any[]> {
  try {
    const sqlQuery = `
      SELECT time, buoy_id, type_ FROM examplemessage WHERE time >= now() - interval '2 days'
      UNION ALL
      SELECT time, buoy_id, type_ FROM maximet501message WHERE time >= now() - interval '2 days'
      UNION ALL
      SELECT time, buoy_id, type_ FROM buoyprocessmessage WHERE time >= now() - interval '2 days'
      UNION ALL
      SELECT time, buoy_id, type_ FROM demobuoymessage WHERE time >= now() - interval '2 days'
      UNION ALL
      SELECT time, buoy_id, type_ FROM demopowermessage WHERE time >= now() - interval '2 days'
      UNION ALL
      SELECT time, buoy_id, type_ FROM demopressure2message WHERE time >= now() - interval '2 days'
      UNION ALL
      SELECT time, buoy_id, type_ FROM demopowersource2message WHERE time >= now() - interval '2 days'
      UNION ALL
      SELECT time, buoy_id, type_ FROM statsdatamessage WHERE time >= now() - interval '2 days'
      UNION ALL
      SELECT time, buoy_id, type_ FROM mainesstatus2message WHERE time >= now() - interval '2 days'
      ORDER BY time DESC LIMIT 1000
    `;

    const results = await queryInfluxDB(sqlQuery);
    console.log(`[getLatestMessagesByUnit] Retrieved ${results.length} records from all message types`);

    return results;
  } catch (error) {
    console.error('Failed to fetch latest messages:', error);
    return [];
  }
}

export async function getLatestGPSByUnit(timeRange: string = '-24h'): Promise<any[]> {
  try {
    const sqlQuery = `SELECT * FROM examplemessage WHERE latitude IS NOT NULL AND longitude IS NOT NULL AND time >= now() - interval '2 days' ORDER BY time DESC LIMIT 1000`;

    const results = await queryInfluxDB(sqlQuery);
    console.log(`[getLatestGPSByUnit] Retrieved ${results.length} GPS records`);
    return results;
  } catch (error) {
    console.error('Failed to fetch latest GPS:', error);
    return [];
  }
}

export async function getLatestSensorsByUnit(timeRange: string = '-24h'): Promise<any[]> {
  try {
    const sqlQuery = `SELECT * FROM examplemessage WHERE (temperature IS NOT NULL OR pressure IS NOT NULL OR humidity IS NOT NULL) AND time >= now() - interval '2 days' ORDER BY time DESC LIMIT 1000`;

    const results = await queryInfluxDB(sqlQuery);
    console.log(`[getLatestSensorsByUnit] Retrieved ${results.length} sensor records`);
    return results;
  } catch (error) {
    console.error('Failed to fetch latest sensors:', error);
    return [];
  }
}

export async function getUnitHealth(): Promise<any[]> {
  try {
    const sqlQuery = `SELECT * FROM examplemessage WHERE time >= now() - interval '24 hours' ORDER BY time DESC LIMIT 1000`;

    const results = await queryInfluxDB(sqlQuery);
    console.log(`[getUnitHealth] Retrieved ${results.length} health records`);
    return results;
  } catch (error) {
    console.error('Failed to fetch unit health:', error);
    return [];
  }
}

export async function getAllUnits(): Promise<string[]> {
  try {
    const sqlQuery = `SELECT DISTINCT buoy_id FROM examplemessage WHERE buoy_id IS NOT NULL ORDER BY buoy_id`;

    const results = await queryInfluxDB(sqlQuery);
    const units = new Set<string>();

    results.forEach((r: any) => {
      if (r.buoy_id && typeof r.buoy_id === 'string' && r.buoy_id.trim()) {
        units.add(r.buoy_id);
      }
    });

    const unitArray = Array.from(units).sort();
    console.log(`[getAllUnits] Found ${unitArray.length} units: ${unitArray.join(', ')}`);
    return unitArray;
  } catch (error) {
    console.error('Failed to fetch units:', error);
    return [];
  }
}

export async function getAllMeasurements(): Promise<string[]> {
  try {
    const sqlQuery = `SELECT 'examplemessage' as measurement`;

    const results = await queryInfluxDB(sqlQuery);
    const measurements = ['examplemessage'];

    console.log(`[getAllMeasurements] Found ${measurements.length} measurements: ${measurements.join(', ')}`);
    return measurements;
  } catch (error) {
    console.error('Failed to fetch measurements:', error);
    return ['examplemessage'];
  }
}
