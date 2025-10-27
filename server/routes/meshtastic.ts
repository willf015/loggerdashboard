import { RequestHandler } from "express";

// Get Meshtastic API base URL from environment or Docker service name
function getMeshtasticApiUrl(): string {
  const url = process.env.MESHTASTIC_API_URL || "http://localhost:8001";
  console.log(`📡 Using Meshtastic API URL: ${url}`);
  return url;
}

// Health check for Meshtastic API
export const checkMeshtasticHealth: RequestHandler = async (_req, res) => {
  const meshtasticUrl = getMeshtasticApiUrl();
  try {
    const response = await fetch(`${meshtasticUrl}/`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      throw new Error(`Health check failed: ${response.status}`);
    }

    const data = await response.json();
    console.log("✅ Meshtastic API health check successful");
    res.json({
      status: "healthy",
      meshtasticStatus: data.status,
      meshtasticConnected: data.status === "connected"
    });
  } catch (error) {
    console.error("❌ Meshtastic API health check failed:", error);
    res.status(503).json({
      status: "unhealthy",
      error: error instanceof Error ? error.message : "Unknown error",
      message: "Cannot connect to Meshtastic API"
    });
  }
};

// Get Meshtastic connection status
export const getMeshtasticStatus: RequestHandler = async (_req, res) => {
  const meshtasticUrl = getMeshtasticApiUrl();
  try {
    const response = await fetch(`${meshtasticUrl}/api/status`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      throw new Error(`Failed to get status: ${response.status}`);
    }

    const data = await response.json();
    console.log("📊 Meshtastic status retrieved successfully");
    res.json(data);
  } catch (error) {
    console.error("❌ Failed to get Meshtastic status:", error);
    res.status(503).json({
      status: "error",
      connected: false,
      error: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

// Get all nodes in the mesh
export const getMeshtasticNodes: RequestHandler = async (req, res) => {
  const meshtasticUrl = getMeshtasticApiUrl();
  const { channel } = req.query;

  try {
    const url = new URL(`${meshtasticUrl}/api/nodes`);
    if (channel !== undefined) {
      url.searchParams.append('channel', String(channel));
    }

    const response = await fetch(url.toString(), {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      throw new Error(`Failed to get nodes: ${response.status}`);
    }

    const data = await response.json();
    console.log(`📡 Retrieved ${data.count || 0} nodes from Meshtastic network${channel ? ` on channel ${channel}` : ''}`);
    res.json(data);
  } catch (error) {
    console.error("❌ Failed to get Meshtastic nodes:", error);
    res.status(503).json({
      nodes: [],
      count: 0,
      error: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

// Get available channels
export const getMeshtasticChannels: RequestHandler = async (_req, res) => {
  const meshtasticUrl = getMeshtasticApiUrl();
  try {
    const response = await fetch(`${meshtasticUrl}/api/nodes/channels`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      throw new Error(`Failed to get channels: ${response.status}`);
    }

    const data = await response.json();
    console.log(`📡 Retrieved available channels: ${data.channels.join(', ')}`);
    res.json(data);
  } catch (error) {
    console.error("❌ Failed to get Meshtastic channels:", error);
    res.status(503).json({
      channels: [],
      error: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

// Get specific node details
export const getMeshtasticNode: RequestHandler = async (req, res) => {
  const meshtasticUrl = getMeshtasticApiUrl();
  const { nodeId } = req.params;

  try {
    const response = await fetch(`${meshtasticUrl}/api/nodes/${nodeId}`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      throw new Error(`Failed to get node: ${response.status}`);
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error(`❌ Failed to get node ${nodeId}:`, error);
    res.status(503).json({
      error: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

// Get network statistics
export const getMeshtasticNetworkStats: RequestHandler = async (_req, res) => {
  const meshtasticUrl = getMeshtasticApiUrl();
  try {
    const response = await fetch(`${meshtasticUrl}/api/network/stats`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      throw new Error(`Failed to get network stats: ${response.status}`);
    }

    const data = await response.json();
    console.log("📊 Meshtastic network stats retrieved successfully");
    res.json(data);
  } catch (error) {
    console.error("❌ Failed to get Meshtastic network stats:", error);
    res.status(503).json({
      total_nodes: 0,
      nodes_with_position: 0,
      nodes_with_metrics: 0,
      average_snr: 0,
      average_rssi: 0,
      error: error instanceof Error ? error.message : "Unknown error"
    });
  }
};

// Send a message through the mesh
export const sendMeshtasticMessage: RequestHandler = async (req, res) => {
  const meshtasticUrl = getMeshtasticApiUrl();
  const { message, destination = "^all", channel = 0 } = req.body;

  if (!message) {
    res.status(400).json({ error: "Message is required" });
    return;
  }

  try {
    const params = new URLSearchParams();
    params.append('message', message);
    params.append('destination', destination);
    params.append('channel', String(channel));

    const response = await fetch(`${meshtasticUrl}/api/message/send?${params}`, {
      method: 'POST',
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      throw new Error(`Failed to send message: ${response.status}`);
    }

    const data = await response.json();
    console.log("📨 Message sent successfully via Meshtastic");
    res.json(data);
  } catch (error) {
    console.error("❌ Failed to send message via Meshtastic:", error);
    res.status(503).json({
      error: error instanceof Error ? error.message : "Unknown error",
      message: "Failed to send message through Meshtastic network"
    });
  }
};
