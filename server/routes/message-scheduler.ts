import { RequestHandler, Router } from 'express';

const router = Router();

/**
 * Helper function to make REST API calls with timeout
 */
async function fetchFromUnitAPI(
  url: string,
  method: string = 'GET',
  body?: any,
  timeout = 5000
): Promise<any> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const options: RequestInit = {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
    };

    if (body) {
      options.body = JSON.stringify(body);
    }

    const response = await fetch(url, options);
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

/**
 * GET /api/aggregator-config
 * Fetch aggregator configuration (which sensors to include)
 */
const getAggregatorConfig: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/config`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch aggregator config from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/aggregator/config',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * POST /api/aggregator-config
 * Set aggregator configuration
 */
const setAggregatorConfig: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/aggregator/config`;
    const data = await fetchFromUnitAPI(url, 'POST', req.body);
    res.json(data);
  } catch (error) {
    console.error(`Failed to set aggregator config on ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/aggregator/config',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/comms
 * Get all communication devices
 */
const getAllComms: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/comms`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch comms list from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/comms',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/comms/:deviceName
 * Get communication device configuration
 */
const getCommConfig: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { deviceName } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!deviceName || typeof deviceName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid deviceName parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/comms/${deviceName}`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch comms config for ${deviceName} from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/comms/${deviceName}`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * PUT /api/comms/:deviceName
 * Update communication device configuration
 */
const updateCommConfig: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { deviceName } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!deviceName || typeof deviceName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid deviceName parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/comms/${deviceName}`;
    const data = await fetchFromUnitAPI(url, 'PUT', req.body);
    res.json(data);
  } catch (error) {
    console.error(`Failed to update comms config for ${deviceName} on ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/comms/${deviceName}`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/comms/:deviceName/status
 * Get communication device status
 */
const getCommStatus: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { deviceName } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!deviceName || typeof deviceName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid deviceName parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/comms/${deviceName}/status`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch comms status for ${deviceName} from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/comms/${deviceName}/status`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/comms/:deviceName/config
 * Get communication device configuration
 */
const getCommDeviceConfig: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { deviceName } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!deviceName || typeof deviceName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid deviceName parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/comms/${deviceName}/config`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch config for ${deviceName} from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/comms/${deviceName}/config`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * PUT /api/comms/:deviceName/config
 * Update communication device configuration
 */
const updateCommDeviceConfig: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { deviceName } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!deviceName || typeof deviceName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid deviceName parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/comms/${deviceName}/config`;
    const data = await fetchFromUnitAPI(url, 'PUT', req.body);
    res.json(data);
  } catch (error) {
    console.error(`Failed to update config for ${deviceName} on ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/comms/${deviceName}/config`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/comms/:deviceName/status
 * Get communication device status (new endpoint)
 */
const getCommDeviceStatus: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { deviceName } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!deviceName || typeof deviceName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid deviceName parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/comms/${deviceName}/status`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch status for ${deviceName} from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/comms/${deviceName}/status`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * POST /api/comms/lte/test-connection
 * Test LTE MQTT connection
 */
const testLTEConnection: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/comms/lte/test_connection`;
    const data = await fetchFromUnitAPI(url, 'POST', {});
    res.json(data);
  } catch (error) {
    console.error(`Failed to test LTE connection on ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/comms/lte/test_connection',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/gateway/channels
 * Get all gateway channel routings
 */
const getGatewayChannels: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/gateway/channels`;
    const data = await fetchFromUnitAPI(url);
    // Handle wrapped response: {"channel_routing": {...}}
    const channels = data.channel_routing || data;
    res.json(channels);
  } catch (error) {
    console.error(`Failed to fetch gateway channels from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/gateway/channels',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * POST /api/gateway/channels
 * Add a new gateway channel routing
 */
const addGatewayChannel: RequestHandler = async (req, res) => {
  const { ip, port, channelName } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!channelName || typeof channelName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid channelName parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/gateway/channels?channel_name=${encodeURIComponent(channelName)}`;
    const data = await fetchFromUnitAPI(url, 'POST', req.body);
    res.json(data);
  } catch (error) {
    console.error(`Failed to add gateway channel ${channelName} on ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/gateway/channels',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * PUT /api/gateway/channels/:channelName
 * Update an existing gateway channel routing
 */
const updateGatewayChannel: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { channelName } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!channelName || typeof channelName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid channelName parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/gateway/channels/${encodeURIComponent(channelName)}`;
    const data = await fetchFromUnitAPI(url, 'PUT', req.body);
    res.json(data);
  } catch (error) {
    console.error(`Failed to update gateway channel ${channelName} on ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/gateway/channels/${channelName}`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * DELETE /api/gateway/channels/:channelName
 * Delete a gateway channel routing
 */
const deleteGatewayChannel: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { channelName } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!channelName || typeof channelName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid channelName parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/gateway/channels/${encodeURIComponent(channelName)}`;
    const data = await fetchFromUnitAPI(url, 'DELETE');
    res.json(data);
  } catch (error) {
    console.error(`Failed to delete gateway channel ${channelName} on ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/gateway/channels/${channelName}`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/gateway/channels/:channelName/rules
 * List all rules for a channel
 */
const getChannelRules: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { channelName } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!channelName || typeof channelName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid channelName parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/gateway/channels/${encodeURIComponent(channelName)}/rules`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch rules for channel ${channelName} from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/gateway/channels/${channelName}/rules`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/gateway/channels/:channelName/rules/:ruleId
 * Get a specific rule for a channel
 */
const getChannelRule: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { channelName, ruleId } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!channelName || typeof channelName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid channelName parameter' });
  }

  if (!ruleId || typeof ruleId !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ruleId parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/gateway/channels/${encodeURIComponent(channelName)}/rules/${encodeURIComponent(ruleId)}`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch rule ${ruleId} for channel ${channelName} from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/gateway/channels/${channelName}/rules/${ruleId}`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * POST /api/gateway/channels/:channelName/rules
 * Create a new rule for a channel
 */
const createChannelRule: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { channelName } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!channelName || typeof channelName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid channelName parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/gateway/channels/${encodeURIComponent(channelName)}/rules`;
    const data = await fetchFromUnitAPI(url, 'POST', req.body);
    res.json(data);
  } catch (error) {
    console.error(`Failed to create rule for channel ${channelName} on ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/gateway/channels/${channelName}/rules`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * PUT /api/gateway/channels/:channelName/rules/:ruleId
 * Update an existing rule
 */
const updateChannelRule: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { channelName, ruleId } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!channelName || typeof channelName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid channelName parameter' });
  }

  if (!ruleId || typeof ruleId !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ruleId parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/gateway/channels/${encodeURIComponent(channelName)}/rules/${encodeURIComponent(ruleId)}`;
    const data = await fetchFromUnitAPI(url, 'PUT', req.body);
    res.json(data);
  } catch (error) {
    console.error(`Failed to update rule ${ruleId} for channel ${channelName} on ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/gateway/channels/${channelName}/rules/${ruleId}`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * DELETE /api/gateway/channels/:channelName/rules/:ruleId
 * Delete a rule
 */
const deleteChannelRule: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { channelName, ruleId } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!channelName || typeof channelName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid channelName parameter' });
  }

  if (!ruleId || typeof ruleId !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ruleId parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/gateway/channels/${encodeURIComponent(channelName)}/rules/${encodeURIComponent(ruleId)}`;
    const data = await fetchFromUnitAPI(url, 'DELETE');
    res.json(data);
  } catch (error) {
    console.error(`Failed to delete rule ${ruleId} for channel ${channelName} on ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/gateway/channels/${channelName}/rules/${ruleId}`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * PATCH /api/gateway/channels/:channelName/rules/:ruleId/toggle
 * Toggle a rule (enable/disable)
 */
const toggleChannelRule: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { channelName, ruleId } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!channelName || typeof channelName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid channelName parameter' });
  }

  if (!ruleId || typeof ruleId !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ruleId parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/gateway/channels/${encodeURIComponent(channelName)}/rules/${encodeURIComponent(ruleId)}/toggle`;
    const data = await fetchFromUnitAPI(url, 'PATCH');
    res.json(data);
  } catch (error) {
    console.error(`Failed to toggle rule ${ruleId} for channel ${channelName} on ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/gateway/channels/${channelName}/rules/${ruleId}/toggle`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * PUT /api/gateway/channels/:channelName/rules/reorder
 * Reorder rules by changing priority
 */
const reorderChannelRules: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { channelName } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!channelName || typeof channelName !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid channelName parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/gateway/channels/${encodeURIComponent(channelName)}/rules/reorder`;
    const data = await fetchFromUnitAPI(url, 'PUT', req.body);
    res.json(data);
  } catch (error) {
    console.error(`Failed to reorder rules for channel ${channelName} on ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/gateway/channels/${channelName}/rules/reorder`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/buffer/config
 * Get buffer service configuration
 */
const getBufferConfig: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/buffer/config`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch buffer config from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/buffer/config',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * PUT /api/buffer/config
 * Update buffer service configuration
 */
const updateBufferConfig: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/buffer/config`;
    const data = await fetchFromUnitAPI(url, 'PUT', req.body);
    res.json(data);
  } catch (error) {
    console.error(`Failed to update buffer config on ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/buffer/config',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/buffer/status
 * Get buffer service status and statistics
 */
const getBufferStatus: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/buffer/status`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch buffer status from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/buffer/status',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/buffer/messages
 * Get buffer messages with optional filtering
 */
const getBufferMessages: RequestHandler = async (req, res) => {
  const { ip, port, limit, transmitted } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';
  const limitParam = limit ? `limit=${limit}` : '';
  const transmittedParam = transmitted ? `transmitted=${transmitted}` : '';
  const queryParts = [limitParam, transmittedParam].filter(Boolean);
  const queryString = queryParts.length > 0 ? `?${queryParts.join('&')}` : '';

  try {
    const url = `http://${ip}:${unitPort}/buffer/messages${queryString}`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    // If endpoint doesn't exist, return empty messages
    console.debug(`Buffer messages endpoint not available, returning empty list`);
    res.json({ messages: [], count: 0, total: 0 });
  }
};

/**
 * GET /api/pico/config
 * Get Pico sensor configuration
 */
const getPicoConfig: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/pico/config`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch pico config from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/pico/config',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * PUT /api/pico/config
 * Update Pico sensor configuration
 */
const updatePicoConfig: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/pico/config`;
    const data = await fetchFromUnitAPI(url, 'PUT', req.body);
    res.json(data);
  } catch (error) {
    console.error(`Failed to update pico config on ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/pico/config',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/pico/sensors
 * Get Pico sensor data and status
 */
const getPicoSensors: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/pico/sensors`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch pico sensors from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/pico/sensors',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/comms/registry
 * Get all registered communication devices
 * Falls back to extracting devices from gateway channels if /comms/registry is not available
 */
const getCommsRegistry: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    // Try direct endpoint first
    const url = `http://${ip}:${unitPort}/comms/registry`;
    try {
      const data = await fetchFromUnitAPI(url);
      return res.json(data);
    } catch (registryError) {
      // If registry endpoint doesn't exist, extract devices from gateway channels
      console.debug(`Comms registry endpoint not available, extracting devices from gateway channels`);
      const channelsUrl = `http://${ip}:${unitPort}/gateway/channels`;
      const channelsData = await fetchFromUnitAPI(channelsUrl);
      const channels = channelsData.channel_routing || channelsData;

      // Extract unique device names from the routing
      const deviceSet = new Set<string>();
      for (const routing of Object.values(channels) as any[]) {
        if (routing.target_comm) deviceSet.add(routing.target_comm);
        if (routing.fallback_comm) deviceSet.add(routing.fallback_comm);
      }

      const devices = Array.from(deviceSet).map((name) => ({ name }));
      return res.json({ devices });
    }
  } catch (error) {
    console.error(`Failed to fetch comms registry from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/comms/registry',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/comms/available
 * Get available communication devices
 */
const getCommsAvailable: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/comms/available`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch available comms from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/comms/available',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

// Register routes
router.get('/aggregator-config', getAggregatorConfig);
router.post('/aggregator-config', setAggregatorConfig);

router.get('/comms', getAllComms);
router.get('/comms/registry', getCommsRegistry);
router.get('/comms/available', getCommsAvailable);
router.get('/comms/:deviceName', getCommConfig);
router.put('/comms/:deviceName', updateCommConfig);
router.get('/comms/:deviceName/config', getCommDeviceConfig);
router.put('/comms/:deviceName/config', updateCommDeviceConfig);
router.get('/comms/:deviceName/status', getCommDeviceStatus);

router.post('/comms/lte/test-connection', testLTEConnection);

router.get('/gateway/channels', getGatewayChannels);
router.post('/gateway/channels', addGatewayChannel);
router.put('/gateway/channels/:channelName', updateGatewayChannel);
router.delete('/gateway/channels/:channelName', deleteGatewayChannel);

router.get('/gateway/channels/:channelName/rules', getChannelRules);
router.get('/gateway/channels/:channelName/rules/:ruleId', getChannelRule);
router.post('/gateway/channels/:channelName/rules', createChannelRule);
router.put('/gateway/channels/:channelName/rules/:ruleId', updateChannelRule);
router.delete('/gateway/channels/:channelName/rules/:ruleId', deleteChannelRule);
router.patch('/gateway/channels/:channelName/rules/:ruleId/toggle', toggleChannelRule);
router.put('/gateway/channels/:channelName/rules/reorder', reorderChannelRules);

/**
 * GET /api/gateway/buffers
 * List all active gateway buffers
 */
const getGatewayBuffers: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/gateway/buffers`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch gateway buffers from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/gateway/buffers',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/gateway/buffers/:channel/:ruleId
 * Get detailed buffer state for a specific channel and rule
 */
const getChannelBufferDetail: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { channel, ruleId } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/gateway/buffers/${encodeURIComponent(channel)}/${encodeURIComponent(ruleId)}`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(
      `Failed to fetch channel buffer detail from ${ip}:${unitPort}:`,
      error
    );
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/gateway/buffers/${channel}/${ruleId}`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/gateway/buffers/aggregate/:ruleId
 * Get details for a multi-channel aggregate buffer
 */
const getAggregateBufferDetail: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { ruleId } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/gateway/buffers/aggregate/${encodeURIComponent(ruleId)}`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(
      `Failed to fetch aggregate buffer detail from ${ip}:${unitPort}:`,
      error
    );
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/gateway/buffers/aggregate/${ruleId}`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

/**
 * GET /api/gateway/buffers/schedule
 * Get transmission schedule forecast
 */
const getBuffersSchedule: RequestHandler = async (req, res) => {
  const { ip, port, hours } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';
  const hoursParam = hours && typeof hours === 'string' ? `?hours=${hours}` : '';

  try {
    const url = `http://${ip}:${unitPort}/gateway/buffers/schedule${hoursParam}`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch buffers schedule from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/gateway/buffers/schedule',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

router.get('/gateway/buffers', getGatewayBuffers);
router.get('/gateway/buffers/schedule', getBuffersSchedule);
router.get('/gateway/buffers/aggregate/:ruleId', getAggregateBufferDetail);
router.get('/gateway/buffers/:channel/:ruleId', getChannelBufferDetail);

router.get('/buffer/config', getBufferConfig);
router.put('/buffer/config', updateBufferConfig);
router.get('/buffer/status', getBufferStatus);
router.get('/buffer/messages', getBufferMessages);

router.get('/pico/config', getPicoConfig);
router.put('/pico/config', updatePicoConfig);
router.get('/pico/sensors', getPicoSensors);

export default router;
