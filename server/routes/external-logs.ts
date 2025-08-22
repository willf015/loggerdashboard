import { RequestHandler } from "express";

// Generate demo GPS data for development/testing
function generateDemoGPSData() {
  const now = new Date();
  const demoLogs = [];

  // Charleston, SC area coordinates
  const charlestonLat = 32.7767;
  const charlestonLng = -79.9311;

  // Generate data for 3 buoys and 2 shore stations
  const units = [
    { id: "2-001", type: "buoy", baseLatOffset: 0.1, baseLngOffset: 0.1 },
    { id: "2-002", type: "buoy", baseLatOffset: -0.05, baseLngOffset: 0.15 },
    { id: "2-003", type: "buoy", baseLatOffset: 0.08, baseLngOffset: -0.12 },
    { id: "SS-101", type: "shore", baseLatOffset: 0.02, baseLngOffset: 0.02 },
    { id: "SS-102", type: "shore", baseLatOffset: -0.03, baseLngOffset: -0.05 }
  ];

  units.forEach(unit => {
    // Generate 10 GPS points over the last 2 hours for each unit
    for (let i = 0; i < 10; i++) {
      const timeOffset = i * 12 * 60 * 1000; // 12 minutes apart
      const timestamp = new Date(now.getTime() - timeOffset);

      // Add some realistic drift for buoys, minimal movement for shore stations
      const drift = unit.type === "buoy" ? (Math.random() - 0.5) * 0.01 : (Math.random() - 0.5) * 0.001;

      demoLogs.push({
        time: timestamp.toISOString(),
        origin: { id: unit.id },
        msg: {
          type_: "GpsMessage",
          latitude: charlestonLat + unit.baseLatOffset + drift,
          longitude: charlestonLng + unit.baseLngOffset + drift,
          altitude: 2.5 + Math.random() * 3, // 2.5-5.5m altitude
          satellites: 8 + Math.floor(Math.random() * 4), // 8-11 satellites
          accuracy: 1.2 + Math.random() * 0.8 // 1.2-2.0m accuracy
        }
      });
    }
  });

  // Sort by timestamp (newest first for dashboard display)
  demoLogs.sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime());

  console.log(`📍 Generated ${demoLogs.length} demo GPS data points for ${units.length} units`);
  return demoLogs;
}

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
    console.log("🧪 Serving demo GPS data instead...");

    // Serve demo GPS data when Flask server is unavailable
    const demoData = generateDemoGPSData();
    res.json(demoData);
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
