import { RequestHandler } from 'express';
import {
  getLatestMessagesByUnit,
  getLatestGPSByUnit,
  getLatestSensorsByUnit,
  getUnitHealth,
  getAllUnits,
} from '../services/influxdb';

const INFLUXDB_URL = process.env.INFLUXDB_URL || 'http://10.10.0.10:8888';

// Debug endpoint to test InfluxDB connectivity and schema
export const testInfluxDBConnection: RequestHandler = async (req, res) => {
  try {
    const token = process.env.INFLUXDB_TOKEN;
    const url = INFLUXDB_URL;

    console.log(`[testInfluxDBConnection] Testing InfluxDB at ${url}`);
    console.log(`[testInfluxDBConnection] Token set: ${!!token}`);
    console.log(`[testInfluxDBConnection] Token length: ${token?.length || 0}`);

    if (!token) {
      return res.json({
        status: 'error',
        message: 'INFLUXDB_TOKEN is not set in environment',
        tokenSet: false,
        timestamp: new Date().toISOString(),
      });
    }

    // Test with InfluxDB v3 SQL API
    const database = process.env.INFLUXDB_DATABASE || 'tide_database';
    const testQuery = `SELECT COUNT(*) FROM statusmessage`;

    const response = await fetch(`${url}/api/v1/query_sql`, {
      method: 'POST',
      headers: {
        Authorization: `Token ${token}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({
        database,
        sql: testQuery,
      }),
    });

    console.log(`[testInfluxDBConnection] Query URL: ${url}/api/v1/query_sql`);
    console.log(`[testInfluxDBConnection] Response status: ${response.status}`);

    const text = await response.text();
    console.log(`[testInfluxDBConnection] Response text (first 500 chars):`, text.substring(0, 500));

    let data: any;
    try {
      data = JSON.parse(text);
    } catch {
      console.log(`[testInfluxDBConnection] Response is not JSON:`, text);
      data = { raw: text };
    }

    const rawSample = text.substring(0, 200);

    const units = await getAllUnits();
    const messages = await getLatestMessagesByUnit('-24h');

    res.json({
      status: 'ok',
      influxdbUrl: url,
      tokenSet: !!token,
      rawSample: rawSample,
      units,
      unitCount: units.length,
      messageCount: messages.length,
      sampleMessage: messages[0] || null,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('[testInfluxDBConnection] Error:', error);
    res.status(500).json({
      status: 'error',
      error: error instanceof Error ? error.message : 'Unknown error',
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
