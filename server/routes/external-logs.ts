import { RequestHandler } from "express";

// Proxy to external log server
export const getExternalLogs: RequestHandler = async (req, res) => {
  const startTime = Date.now();
  console.log("🚀 External logs API called at:", new Date().toISOString());
  console.log("📍 Request URL:", req.url);
  console.log("📍 Request method:", req.method);

  let externalServerUrl = process.env.EXTERNAL_LOG_SERVER_URL || "http://127.0.0.1:3000/logs";
  try {
    const url = new URL(externalServerUrl);
    // Forward limit and since from client if present; default limit 2000
    const limit = (req.query.limit as string) || url.searchParams.get('limit') || '2000';
    url.searchParams.set('limit', String(limit));
    if (typeof req.query.since === 'string' && req.query.since) {
      url.searchParams.set('since', req.query.since);
    }
    externalServerUrl = url.toString();
  } catch {
    if (!externalServerUrl.includes('?') && /\/logs(\/?$)/.test(externalServerUrl)) {
      externalServerUrl += '?limit=2000';
    }
  }

  try {
    console.log(`⏰ [${Date.now() - startTime}ms] Attempting to fetch from: ${externalServerUrl}`);

    // Try with bounded retries/timeouts to avoid long client waits
    const maxAttempts = 2;
    let attempt = 0;
    let response: Response | null = null;
    let lastErr: any = null;

    while (attempt < maxAttempts) {
      attempt++;
      const controller = new AbortController();
      const timeoutMs = 3000; // 3s per attempt
      const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

      try {
        console.log(`Attempt ${attempt} to fetch external logs...`);
        response = await fetch(externalServerUrl, {
          method: 'GET',
          headers: {
            'Accept': 'application/json',
            'User-Agent': 'Dashboard-Backend/1.0'
          },
          signal: controller.signal
        });

        clearTimeout(timeoutId);

        if (!response.ok) {
          lastErr = new Error(`External server responded with ${response.status}: ${response.statusText}`);
          // For 5xx errors, break and return error immediately
          if (response.status >= 500) break;
          // otherwise try again
        } else {
          // success
          break;
        }
      } catch (err) {
        lastErr = err;
        clearTimeout(timeoutId);
        console.warn(`Attempt ${attempt} failed: ${err instanceof Error ? err.message : String(err)}`);
        if (attempt < maxAttempts) await new Promise(r => setTimeout(r, 300 * attempt));
      }
    }

    if (!response || !response.ok) {
      throw lastErr || new Error('Failed to fetch external logs after retries');
    }

    const data = await response.json();
    const logCount = Array.isArray(data) ? data.length : 0;

    // Analyze what units are in the data
    if (Array.isArray(data) && data.length > 0) {
      const unitCounts = new Map<string, number>();
      const unitLatestTimes = new Map<string, string>();
      const unitTypes = new Map<string, string>();

      data.forEach(log => {
        if (log.origin?.id) {
          const unitId = log.origin.id;
          unitCounts.set(unitId, (unitCounts.get(unitId) || 0) + 1);

          // Track latest message time
          const currentTime = log.server_received_at || log.time;
          if (!unitLatestTimes.has(unitId) ||
              new Date(currentTime) > new Date(unitLatestTimes.get(unitId) || '')) {
            unitLatestTimes.set(unitId, currentTime);
          }

          // Determine unit type
          let unitType = 'unknown';
          if (unitId.startsWith('1-')) unitType = 'drifter';
          else if (unitId.startsWith('2-')) unitType = 'buoy';
          else if (unitId.startsWith('3-')) unitType = 'shore-station';
          unitTypes.set(unitId, unitType);
        }
      });

      console.log(`⏰ [${Date.now() - startTime}ms] Successfully fetched ${logCount} log entries from ${unitCounts.size} units:`);

      // Sort units by type and show details
      const sortedUnits = Array.from(unitCounts.keys()).sort();
      const drifters = sortedUnits.filter(id => id.startsWith('1-'));
      const buoys = sortedUnits.filter(id => id.startsWith('2-'));
      const shoreStations = sortedUnits.filter(id => id.startsWith('3-'));
      const others = sortedUnits.filter(id => !id.startsWith('1-') && !id.startsWith('2-') && !id.startsWith('3-'));

      if (drifters.length > 0) {
        console.log(`  🌊 DRIFTERS (${drifters.length}): ${drifters.map(id => `${id}(${unitCounts.get(id)})`).join(', ')}`);
      }
      if (buoys.length > 0) {
        console.log(`  🔴 BUOYS (${buoys.length}): ${buoys.map(id => `${id}(${unitCounts.get(id)})`).join(', ')}`);
      }
      if (shoreStations.length > 0) {
        console.log(`  🏠 SHORE-STATIONS (${shoreStations.length}): ${shoreStations.map(id => `${id}(${unitCounts.get(id)})`).join(', ')}`);
      }
      if (others.length > 0) {
        console.log(`  ❓ OTHER UNITS (${others.length}): ${others.map(id => `${id}(${unitCounts.get(id)})`).join(', ')}`);
      }

      // Show the 3 most recent reports
      const recentReports = Array.from(unitLatestTimes.entries())
        .sort((a, b) => new Date(b[1]).getTime() - new Date(a[1]).getTime())
        .slice(0, 3);

      if (recentReports.length > 0) {
        console.log(`  ⏰ MOST RECENT: ${recentReports.map(([id, time]) => {
          const timeDiff = Math.round((Date.now() - new Date(time).getTime()) / 1000);
          return `${id}(${timeDiff}s ago)`;
        }).join(', ')}`);
      }
    } else {
      console.log(`⏰ [${Date.now() - startTime}ms] Successfully fetched ${logCount} log entries (empty dataset)`);
    }

    res.json(data);

  } catch (error) {
    let errorMessage = "Unknown error";
    if (error instanceof Error) {
      errorMessage = error.message;
      if (error.name === 'AbortError') {
        errorMessage = "Request timeout - external server took too long to respond";
      } else if (error.message.includes('fetch failed')) {
        errorMessage = "Connection failed - external server may not be running or accessible";
      }
    }

    console.error(`⏰ [${Date.now() - startTime}ms] External log server error: ${errorMessage}`);
    console.error(`Attempted URL: ${externalServerUrl}`);
    console.log(`📭 [${Date.now() - startTime}ms] External server unavailable - returning empty data`);

    // Return empty array when external server is unavailable - no fake data
    console.log(`✅ [${Date.now() - startTime}ms] Sending empty response - external server unavailable`);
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
    console.log("External server health check successful:", data);
    res.json({
      status: "healthy",
      external_server: data,
      timestamp: new Date().toISOString()
    });

  } catch (error) {
    console.error(`External server health check failed: ${error instanceof Error ? error.message : "Unknown error"}`);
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
