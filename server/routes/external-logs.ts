import { RequestHandler } from "express";

// Proxy to external log server
export const getExternalLogs: RequestHandler = async (req, res) => {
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

    res.status(502).json({
      error: "External log server not available",
      details: errorMessage,
      url: externalServerUrl,
      suggestion: "Check if your Flask server is running on the specified URL, or enable Demo mode to see sample data."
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
