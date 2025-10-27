import { RequestHandler } from "express";

// Get aggregator URL from environment
function getAggregatorUrl(): string {
  const envUrl = process.env.MESHTASTIC_AGGREGATOR_URL;
  const isLocalDev = process.env.RUNNING_LOCALLY === 'true';

  // Use appropriate default based on environment
  let defaultUrl = isLocalDev ? "http://localhost:8002" : "http://meshtastic-aggregator:8002";

  const url = envUrl || defaultUrl;

  console.log(`📡 [getAggregatorUrl] Environment: ${isLocalDev ? 'LOCAL_DEV' : 'DOCKER'}`);
  console.log(`📡 [getAggregatorUrl] MESHTASTIC_AGGREGATOR_URL env var: ${envUrl || 'NOT SET'}`);
  console.log(`📡 [getAggregatorUrl] Default fallback: ${defaultUrl}`);
  console.log(`📡 [getAggregatorUrl] Using final URL: ${url}`);

  return url;
}

// Proxy GET requests to aggregator
const proxyAggregatorGet: RequestHandler = async (req, res) => {
  const aggregatorUrl = getAggregatorUrl();
  const path = req.path.replace(/^\/api\/aggregator/, '');

  try {
    const url = new URL(`${aggregatorUrl}/api${path}`);
    
    // Copy query parameters
    Object.entries(req.query).forEach(([key, value]) => {
      url.searchParams.append(key, String(value));
    });

    const response = await fetch(url.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    const data = await response.json();
    res.status(response.status).json(data);
  } catch (error) {
    console.error("❌ Failed to proxy aggregator request:", error);
    res.status(503).json({
      error: error instanceof Error ? error.message : "Failed to connect to aggregator",
      message: "Meshtastic aggregator is unavailable"
    });
  }
};

// Get all sources
export const getAggregatorSources: RequestHandler = async (_req, res) => {
  const aggregatorUrl = getAggregatorUrl();
  console.log(`\n📡 [getAggregatorSources] Starting request...`);
  console.log(`📡 [getAggregatorSources] Aggregator URL: ${aggregatorUrl}`);

  try {
    const fetchUrl = `${aggregatorUrl}/api/sources`;
    console.log(`📡 [getAggregatorSources] Attempting fetch to: ${fetchUrl}`);
    console.log(`📡 [getAggregatorSources] Timeout: 5000ms`);

    const response = await fetch(fetchUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    console.log(`📡 [getAggregatorSources] Response received`);
    console.log(`📡 [getAggregatorSources] Status: ${response.status} ${response.statusText}`);
    console.log(`📡 [getAggregatorSources] Content-Type: ${response.headers.get('content-type')}`);

    if (!response.ok) {
      console.error(`❌ [getAggregatorSources] Non-ok status from aggregator: ${response.status}`);
      const errorText = await response.text();
      console.error(`❌ [getAggregatorSources] Error body: ${errorText}`);
      throw new Error(`Aggregator error: ${response.status} - ${errorText}`);
    }

    const data = await response.json();
    console.log(`📡 [getAggregatorSources] Response data: ${JSON.stringify(data).substring(0, 200)}`);
    console.log(`✅ [getAggregatorSources] Success - returning data`);
    res.json(data);
  } catch (error) {
    console.error(`❌ [getAggregatorSources] Error caught:`, error);
    console.error(`❌ [getAggregatorSources] Error type:`, error instanceof Error ? error.constructor.name : typeof error);
    console.error(`❌ [getAggregatorSources] Error message:`, error instanceof Error ? error.message : String(error));

    res.status(503).json({
      sources: [],
      count: 0,
      error: error instanceof Error ? error.message : "Unknown error",
      debug: {
        aggregatorUrl: getAggregatorUrl(),
        timestamp: new Date().toISOString()
      }
    });
  }
};

// Get aggregated nodes
export const getAggregatorNodes: RequestHandler = async (req, res) => {
  const aggregatorUrl = getAggregatorUrl();

  try {
    const response = await fetch(`${aggregatorUrl}/api/aggregated/nodes`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      throw new Error(`Aggregator error: ${response.status}`);
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error("❌ Failed to get aggregated nodes:", error);
    res.status(503).json({
      nodes: [],
      count: 0,
      error: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

// Get specific node from all sources
export const getAggregatorNode: RequestHandler = async (req, res) => {
  const aggregatorUrl = getAggregatorUrl();
  const { nodeId } = req.params;

  try {
    const response = await fetch(`${aggregatorUrl}/api/aggregated/nodes/${nodeId}`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    const data = await response.json();
    res.status(response.status).json(data);
  } catch (error) {
    console.error("❌ Failed to get aggregated node:", error);
    res.status(503).json({
      error: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

// Get aggregated messages
export const getAggregatorMessages: RequestHandler = async (req, res) => {
  const aggregatorUrl = getAggregatorUrl();
  const { limit = 100, sourceId } = req.query;

  try {
    let url = `${aggregatorUrl}/api/aggregated/messages?limit=${limit}`;
    if (sourceId) {
      url += `&sourceId=${sourceId}`;
    }

    const response = await fetch(url, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      throw new Error(`Aggregator error: ${response.status}`);
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error("❌ Failed to get aggregated messages:", error);
    res.status(503).json({
      messages: [],
      count: 0,
      error: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

// Get aggregated stats
export const getAggregatorStats: RequestHandler = async (req, res) => {
  const aggregatorUrl = getAggregatorUrl();

  try {
    const response = await fetch(`${aggregatorUrl}/api/aggregated/stats`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      throw new Error(`Aggregator error: ${response.status}`);
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error("❌ Failed to get aggregated stats:", error);
    res.status(503).json({
      stats: {},
      count: 0,
      error: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

// Get nodes from specific source
export const getSourceNodes: RequestHandler = async (req, res) => {
  const aggregatorUrl = getAggregatorUrl();
  const { sourceId } = req.params;

  try {
    const response = await fetch(`${aggregatorUrl}/api/source/${sourceId}/nodes`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    const data = await response.json();
    res.status(response.status).json(data);
  } catch (error) {
    console.error("❌ Failed to get source nodes:", error);
    res.status(503).json({
      nodes: [],
      count: 0,
      error: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

// Get messages from specific source
export const getSourceMessages: RequestHandler = async (req, res) => {
  const aggregatorUrl = getAggregatorUrl();
  const { sourceId } = req.params;
  const { limit = 100 } = req.query;

  try {
    const response = await fetch(
      `${aggregatorUrl}/api/source/${sourceId}/messages?limit=${limit}`,
      {
        method: 'GET',
        signal: AbortSignal.timeout(5000)
      }
    );

    const data = await response.json();
    res.status(response.status).json(data);
  } catch (error) {
    console.error("❌ Failed to get source messages:", error);
    res.status(503).json({
      messages: [],
      count: 0,
      error: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

// Simple ping to verify aggregator connectivity
export const pingAggregator: RequestHandler = async (_req, res) => {
  const aggregatorUrl = getAggregatorUrl();
  console.log(`\n🏓 [pingAggregator] Pinging aggregator...`);
  console.log(`🏓 [pingAggregator] URL: ${aggregatorUrl}`);

  try {
    const fetchUrl = `${aggregatorUrl}/`;
    console.log(`🏓 [pingAggregator] Fetching root endpoint: ${fetchUrl}`);

    const response = await fetch(fetchUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    console.log(`🏓 [pingAggregator] Response status: ${response.status}`);

    const data = await response.json();
    console.log(`🏓 [pingAggregator] Root data: ${JSON.stringify(data)}`);

    res.json({
      message: 'Aggregator is reachable',
      aggregatorStatus: data,
      connectionOk: response.ok,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error(`❌ [pingAggregator] Error:`, error);
    res.status(503).json({
      message: 'Aggregator is unreachable',
      error: error instanceof Error ? error.message : 'Unknown error',
      timestamp: new Date().toISOString()
    });
  }
};

// Health check for aggregator
export const checkAggregatorHealth: RequestHandler = async (_req, res) => {
  const aggregatorUrl = getAggregatorUrl();
  console.log(`\n📡 [checkAggregatorHealth] Checking aggregator health...`);
  console.log(`📡 [checkAggregatorHealth] Aggregator URL: ${aggregatorUrl}`);

  try {
    const fetchUrl = `${aggregatorUrl}/api/health`;
    console.log(`📡 [checkAggregatorHealth] Fetching: ${fetchUrl}`);

    const response = await fetch(fetchUrl, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    console.log(`📡 [checkAggregatorHealth] Response status: ${response.status}`);

    const data = await response.json();
    console.log(`📡 [checkAggregatorHealth] Health data: ${JSON.stringify(data)}`);

    res.json({
      ...data,
      aggregatorUrl,
      connectionOk: response.ok
    });
  } catch (error) {
    console.error(`❌ [checkAggregatorHealth] Error:`, error);
    res.status(503).json({
      status: 'error',
      error: error instanceof Error ? error.message : 'Unknown error',
      aggregatorUrl,
      connectionOk: false
    });
  }
};

export { proxyAggregatorGet };
