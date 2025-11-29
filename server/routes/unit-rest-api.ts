import { RequestHandler } from 'express';

// Helper function to make REST API calls with timeout
async function fetchFromUnitAPI(url: string, timeout = 5000): Promise<any> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeout);

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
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

export const getUnitSettings: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/api/v1/tide/settings`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch settings from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/api/v1/tide/settings',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getUnitRateLimits: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/api/v1/ratelimits/`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch rate limits from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/api/v1/ratelimits/',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getUnitRestApiConfig: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    // Fetch all configuration data in parallel
    const [settings, kits, rateLimits] = await Promise.allSettled([
      fetchFromUnitAPI(`http://${ip}:${unitPort}/api/v1/tide/settings`),
      fetchFromUnitAPI(`http://${ip}:${unitPort}/api/v1/kits/kits`),
      fetchFromUnitAPI(`http://${ip}:${unitPort}/api/v1/ratelimits/`),
    ]);

    // Return results with error handling for each endpoint
    res.json({
      settings: settings.status === 'fulfilled' ? settings.value : { error: settings.reason?.message },
      kits: kits.status === 'fulfilled' ? kits.value : { error: kits.reason?.message },
      rateLimits: rateLimits.status === 'fulfilled' ? rateLimits.value : { error: rateLimits.reason?.message },
    });
  } catch (error) {
    console.error(`Failed to fetch REST API config from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getKitPins: RequestHandler = async (req, res) => {
  const { ip, port, kitId } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!kitId || typeof kitId !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid kitId parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/api/v1/kits/${kitId}/pins`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch pins from kit ${kitId} at ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/api/v1/kits/${kitId}/pins`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const setKitPin: RequestHandler = async (req, res) => {
  const { ip, port, kitId } = req.query;
  const { pins } = req.body;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!kitId || typeof kitId !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid kitId parameter' });
  }

  if (!pins || typeof pins !== 'object') {
    return res.status(400).json({ error: 'Missing or invalid pins parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const url = `http://${ip}:${unitPort}/api/v1/kits/${kitId}/pins`;
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ pins }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    clearTimeout(timeoutId);
    console.error(`Failed to set pins for kit ${kitId} at ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/api/v1/kits/${kitId}/pins`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getBuoyConfig: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/buoy/config`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch buoy config from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/buoy/config',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const updateBuoyConfig: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const url = `http://${ip}:${unitPort}/buoy/config`;
    console.log(`Updating buoy config at ${url}`, req.body);

    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(req.body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Unit API error response: ${response.status} ${response.statusText}`, errorText);
      throw new Error(`HTTP ${response.status}: ${response.statusText} - ${errorText}`);
    }

    const data = await response.json();
    console.log('Buoy config update successful:', data);
    res.json(data);
  } catch (error) {
    clearTimeout(timeoutId);
    const errorMsg = error instanceof Error ? error.message : 'Unknown error';
    console.error(`Failed to update buoy config at ${ip}:${unitPort}:`, errorMsg);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/buoy/config',
      ip,
      port: unitPort,
      details: errorMsg,
    });
  }
};

export const updateAutoHostname: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 5000);

  try {
    const url = `http://${ip}:${unitPort}/system/auto-hostname`;
    const response = await fetch(url, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(req.body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    clearTimeout(timeoutId);
    console.error(`Failed to update auto-hostname at ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/system/auto-hostname',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getUnitKitsList: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/kits`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch kits from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: '/kits',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};

export const getHardwareComponents: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;
  const { kit_type } = req.params;

  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  if (!kit_type || typeof kit_type !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid kit_type parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/hardware/kit/${encodeURIComponent(kit_type)}/components`;
    const data = await fetchFromUnitAPI(url);
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch hardware components for ${kit_type} from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      endpoint: `/hardware/kit/${kit_type}/components`,
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};
