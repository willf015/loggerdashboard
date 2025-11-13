import { RequestHandler } from "express";

export const getUnitKits: RequestHandler = async (req, res) => {
  const { ip, port } = req.query;

  // Validate parameters
  if (!ip || typeof ip !== 'string') {
    return res.status(400).json({ error: 'Missing or invalid ip parameter' });
  }

  const unitPort = port && typeof port === 'string' ? port : '8000';

  try {
    const url = `http://${ip}:${unitPort}/api/v1/kits/kits`;
    
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);

    const response = await fetch(url, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
      signal: controller.signal,
    });

    clearTimeout(timeout);

    if (!response.ok) {
      return res.status(response.status).json({
        error: `Failed to fetch kits: ${response.status}`,
      });
    }

    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error(`Failed to fetch kits from ${ip}:${unitPort}:`, error);
    res.status(503).json({
      error: 'Failed to connect to unit API',
      details: error instanceof Error ? error.message : 'Unknown error',
    });
  }
};
