import { RequestHandler } from "express";

// Proxy to external log server
export const getExternalLogs: RequestHandler = async (req, res) => {
  console.log("🚀 External logs API called at:", new Date().toISOString());
  console.log("📍 Request URL:", req.url);
  console.log("📍 Request method:", req.method);

  const externalServerUrl = process.env.EXTERNAL_LOG_SERVER_URL || "http://127.0.0.1:3000/logs";

  try {
    console.log(`Attempting to fetch from: ${externalServerUrl}`);

    // Try with a timeout and proper error handling
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5000); // 5 second timeout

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
    console.log(`Successfully fetched ${Array.isArray(data) ? data.length : 'unknown'} log entries`);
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

    console.error(`External log server error: ${errorMessage}`);
    console.error(`Attempted URL: ${externalServerUrl}`);
    console.log("📭 External server unavailable - returning sample data for development");

    // Return comprehensive sample data when Flask server is unavailable to prevent frontend errors
    const now = new Date();
    const sampleData = [
      {
        "time": new Date(now.getTime() - 60000).toISOString(),
        "server_received_at": new Date(now.getTime() - 59000).toISOString(),
        "origin": {"id": "2-01"},
        "dest": null,
        "msg": {
          "type_": "GpsMessage",
          "latitude": "42.3601",
          "longitude": "-71.0589",
          "altitude": "0"
        }
      },
      {
        "time": new Date(now.getTime() - 120000).toISOString(),
        "server_received_at": new Date(now.getTime() - 119000).toISOString(),
        "origin": {"id": "2-01"},
        "dest": null,
        "msg": {
          "type_": "VoltageMessage",
          "battery": "3.7"
        }
      },
      {
        "time": new Date(now.getTime() - 90000).toISOString(),
        "server_received_at": new Date(now.getTime() - 89000).toISOString(),
        "origin": {"id": "3-02"},
        "dest": null,
        "msg": {
          "type_": "GpsMessage",
          "latitude": "42.3611",
          "longitude": "-71.0579",
          "altitude": "5"
        }
      },
      {
        "time": new Date(now.getTime() - 30000).toISOString(),
        "server_received_at": new Date(now.getTime() - 29000).toISOString(),
        "origin": {"id": "3-02"},
        "dest": null,
        "msg": {
          "type_": "VoltageMessage",
          "battery": "3.9"
        }
      },
      {
        "time": new Date(now.getTime() - 45000).toISOString(),
        "server_received_at": new Date(now.getTime() - 44000).toISOString(),
        "origin": {"id": "3-06"},
        "dest": null,
        "msg": {
          "type_": "RxLiveStatusMessage",
          "detection_count": "12",
          "ping_count": "3",
          "line_voltage": "12.34"
        }
      },
      {
        "time": new Date(now.getTime() - 150000).toISOString(),
        "server_received_at": new Date(now.getTime() - 149000).toISOString(),
        "origin": {"id": "3-06"},
        "dest": null,
        "msg": {
          "type_": "RxLiveStatusMessage",
          "detection_count": "8",
          "ping_count": "2",
          "line_voltage": "12.28"
        }
      },
      {
        "time": now.toISOString(),
        "server_received_at": new Date(now.getTime() + 1000).toISOString(),
        "origin": {"id": "SYSTEM", "role": "system"},
        "dest": null,
        "msg": {
          "type_": "SystemMessage",
          "message": "Flask server unavailable - displaying sample data",
          "status": "development_mode"
        }
      }
    ];

    res.json(sampleData);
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
