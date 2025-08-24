import { RequestHandler } from "express";

// Proxy to external log server
export const getExternalLogs: RequestHandler = async (req, res) => {
  const startTime = Date.now();
  console.log("🚀 External logs API called at:", new Date().toISOString());
  console.log("📍 Request URL:", req.url);
  console.log("📍 Request method:", req.method);

  const externalServerUrl = process.env.EXTERNAL_LOG_SERVER_URL || "http://127.0.0.1:3000/logs";

  try {
    console.log(`⏰ [${Date.now() - startTime}ms] Attempting to fetch from: ${externalServerUrl}`);

    // Try with a timeout and proper error handling
    // Reduced timeout to allow faster fallback when Flask server is unavailable
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 2000); // 2 second timeout

    const response = await fetch(externalServerUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'Dashboard-Backend/1.0'
      },
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`External server responded with ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    console.log(`⏰ [${Date.now() - startTime}ms] Successfully fetched ${Array.isArray(data) ? data.length : 'unknown'} log entries`);
    res.json(data);

  } catch (error) {
    let errorMessage = "Unknown error";
    if (error instanceof Error) {
      errorMessage = error.message;
      if (error.name === 'AbortError') {
        errorMessage = "Request timeout - Flask server took too long to respond";
      } else if (error.message.includes('fetch failed')) {
        errorMessage = "Connection failed - Flask server may not be running or accessible";
      }
    }

    console.error(`⏰ [${Date.now() - startTime}ms] External log server error: ${errorMessage}`);
    console.error(`Attempted URL: ${externalServerUrl}`);
    console.log(`📭 [${Date.now() - startTime}ms] External server unavailable - returning empty data`);

    // Return empty array when Flask server is unavailable - no fake data
    console.log(`✅ [${Date.now() - startTime}ms] Sending empty response - Flask server required for real data`);
    res.json([]);
  }
};

// Check external log server health
export const checkExternalServerHealth: RequestHandler = async (req, res) => {
  const externalServerUrl = process.env.EXTERNAL_LOG_SERVER_URL || "http://127.0.0.1:3000/health";
  const healthUrl = externalServerUrl.replace("/logs", "/health");

  try {
    console.log(`Checking external server health: ${healthUrl}`);

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000); // 3 second timeout for health check

    const response = await fetch(healthUrl, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'Dashboard-Backend-Health/1.0'
      },
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`Health check failed with ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    console.log("Flask server health check successful:", data);
    res.json({
      status: "healthy",
      flask_server: data,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error(`Flask server health check failed: ${error instanceof Error ? error.message : "Unknown error"}`);
    res.status(502).json({
      status: "unhealthy",
      error: error instanceof Error ? error.message : "Unknown error",
      timestamp: new Date().toISOString()
    });
  }
};

// Clear external log server data
export const clearExternalLogs: RequestHandler = async (req, res) => {
  const externalServerUrl = process.env.EXTERNAL_LOG_SERVER_URL || "http://127.0.0.1:3000/logs";
  const clearUrl = externalServerUrl.replace("/logs", "/logs/clear");

  try {
    console.log(`Attempting to clear external server: ${clearUrl}`);

    const response = await fetch(clearUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`External server responded with ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();
    console.log("Successfully cleared external server data");
    res.json(data);

  } catch (error) {
    console.error(`Failed to clear external server: ${error instanceof Error ? error.message : "Unknown error"}`);
    res.status(502).json({
      error: "Failed to clear external server",
      details: error instanceof Error ? error.message : "Unknown error",
      suggestion: "External server may not support clearing, or is not accessible."
    });
  }
};
