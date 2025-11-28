import { RequestHandler } from 'express';

async function fetchFromUnit(url: string, options: RequestInit = {}, timeout = 5000): Promise<any> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    return await response.json();
  } catch (error) {
    clearTimeout(timeoutId);
    throw error;
  }
}

export const getAggregatorFilters: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/filters`;
    const data = await fetchFromUnit(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch aggregator filters from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/filters',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getAggregatorPreview: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/preview`;
    const data = await fetchFromUnit(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch aggregator preview from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/preview',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const toggleAggregatorField: RequestHandler = async (req, res) => {
  const { ip, port, kit_type, field, enabled } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!kit_type || typeof kit_type !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid kit_type parameter' });
  }

  if (!field || typeof field !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid field parameter' });
  }

  if (enabled === undefined || typeof enabled !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid enabled parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';
  const enabledBool = enabled === 'true' || enabled === '1';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/filters/toggle?kit_type=${kit_type}&field=${field}&enabled=${enabledBool}`;
    const data = await fetchFromUnit(url, { method: 'POST' });
    res.json(data);
  } catch (error) {
    console.error(`Failed to toggle aggregator field at ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/filters/toggle',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getAlertFields: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/alerts/fields`;
    const data = await fetchFromUnit(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch alert fields from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/alerts/fields',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getAlerts: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/alerts`;
    const data = await fetchFromUnit(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch alerts from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/alerts',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const updateAlerts: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/alerts`;
    const data = await fetchFromUnit(url, {
      method: 'PUT',
      body: JSON.stringify(req.body),
    });
    res.json(data);
  } catch (error) {
    console.error(`Failed to update alerts at ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/alerts',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const toggleAlert: RequestHandler = async (req, res) => {
  const { ip, port, alert_name, enabled } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!alert_name || typeof alert_name !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid alert_name parameter' });
  }

  if (enabled === undefined || typeof enabled !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid enabled parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';
  const enabledBool = enabled === 'true' || enabled === '1';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/alerts/toggle?alert_name=${alert_name}&enabled=${enabledBool}`;
    const data = await fetchFromUnit(url, { method: 'POST' });
    res.json(data);
  } catch (error) {
    console.error(`Failed to toggle alert at ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/alerts/toggle',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const toggleGlobalAlerts: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/alerts/global-toggle`;
    const data = await fetchFromUnit(url, {
      method: 'POST',
      body: JSON.stringify(req.body),
    });
    res.json(data);
  } catch (error) {
    console.error(`Failed to toggle global alerts at ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/alerts/global-toggle',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const createAlert: RequestHandler = async (req, res) => {
  const { ip, port, alert_name } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!alert_name || typeof alert_name !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid alert_name parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/alerts/${alert_name}`;
    const data = await fetchFromUnit(url, {
      method: 'POST',
      body: JSON.stringify(req.body),
    });
    res.json(data);
  } catch (error) {
    console.error(`Failed to create alert at ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: `/aggregator/alerts/${alert_name}`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const updateAlert: RequestHandler = async (req, res) => {
  const { ip, port, alert_name } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!alert_name || typeof alert_name !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid alert_name parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/alerts/${alert_name}`;
    const data = await fetchFromUnit(url, {
      method: 'PUT',
      body: JSON.stringify(req.body),
    });
    res.json(data);
  } catch (error) {
    console.error(`Failed to update alert at ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: `/aggregator/alerts/${alert_name}`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const deleteAlert: RequestHandler = async (req, res) => {
  const { ip, port, alert_name } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!alert_name || typeof alert_name !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid alert_name parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/alerts/${alert_name}`;
    const data = await fetchFromUnit(url, { method: 'DELETE' });
    res.json(data);
  } catch (error) {
    console.error(`Failed to delete alert at ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: `/aggregator/alerts/${alert_name}`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getPresetFields: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/presets/fields`;
    const data = await fetchFromUnit(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch preset fields from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/presets/fields',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getPresetPreview: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/presets/preview`;
    const data = await fetchFromUnit(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch preset preview from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/presets/preview',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const togglePresetField: RequestHandler = async (req, res) => {
  const { ip, port, field, enabled } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!field || typeof field !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid field parameter' });
  }

  if (enabled === undefined || typeof enabled !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid enabled parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';
  const enabledBool = enabled === 'true' || enabled === '1';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/presets/status_minimal/toggle?field=${field}&enabled=${enabledBool}`;
    const data = await fetchFromUnit(url, { method: 'POST' });
    res.json(data);
  } catch (error) {
    console.error(`Failed to toggle preset field at ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/presets/status_minimal/toggle',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const toggleFullStatusField: RequestHandler = async (req, res) => {
  const { ip, port, field, enabled } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!field || typeof field !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid field parameter' });
  }

  if (enabled === undefined || typeof enabled !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid enabled parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';
  const enabledBool = enabled === 'true' || enabled === '1';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/presets/status_full/toggle?field=${field}&enabled=${enabledBool}`;
    const data = await fetchFromUnit(url, { method: 'POST' });
    res.json(data);
  } catch (error) {
    console.error(`Failed to toggle full status field at ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/presets/status_full/toggle',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const toggleSensorField: RequestHandler = async (req, res) => {
  const { ip, port, field, enabled } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!field || typeof field !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid field parameter' });
  }

  if (enabled === undefined || typeof enabled !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid enabled parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';
  const enabledBool = enabled === 'true' || enabled === '1';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/presets/sensor_summary/toggle?field=${field}&enabled=${enabledBool}`;
    const data = await fetchFromUnit(url, { method: 'POST' });
    res.json(data);
  } catch (error) {
    console.error(`Failed to toggle sensor field at ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/presets/sensor_summary/toggle',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getEncodingComparison: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/presets/encoding-comparison`;
    const data = await fetchFromUnit(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch encoding comparison from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/presets/encoding-comparison',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getChannelEncoding: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/channel-encoding`;
    const data = await fetchFromUnit(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch channel encoding from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/channel-encoding',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const updateChannelEncoding: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/channel-encoding`;
    const data = await fetchFromUnit(url, {
      method: 'PUT',
      body: JSON.stringify(req.body),
    });
    res.json(data);
  } catch (error) {
    console.error(`Failed to update channel encoding at ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit aggregator API',
      endpoint: '/aggregator/channel-encoding',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};
