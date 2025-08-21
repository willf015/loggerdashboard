import { RequestHandler } from "express";

const EXTERNAL_API_BASE = 'http://localhost:8000';

// Proxy handler for GET requests
export const getSystemConfig: RequestHandler = async (req, res) => {
  try {
    const { endpoint } = req.params;
    const targetUrl = `${EXTERNAL_API_BASE}/api/v1/${endpoint}/settings`;
    
    const response = await fetch(targetUrl);
    
    if (!response.ok) {
      return res.status(response.status).json({
        error: `Failed to fetch from external API: ${response.statusText}`,
        target: targetUrl
      });
    }
    
    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('System config proxy error:', error);
    res.status(500).json({
      error: 'Failed to connect to external system configuration API',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};

// Proxy handler for POST requests (updates)
export const updateSystemConfig: RequestHandler = async (req, res) => {
  try {
    const { endpoint } = req.params;
    const targetUrl = `${EXTERNAL_API_BASE}/api/v1/${endpoint}/settings`;
    
    const response = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(req.body),
    });
    
    if (!response.ok) {
      return res.status(response.status).json({
        error: `Failed to update external API: ${response.statusText}`,
        target: targetUrl
      });
    }
    
    const data = await response.json();
    res.json(data);
  } catch (error) {
    console.error('System config update proxy error:', error);
    res.status(500).json({
      error: 'Failed to connect to external system configuration API',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};
