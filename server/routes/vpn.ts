import { RequestHandler } from 'express';

const VPN_ENDPOINT = process.env.VPN_CONNECTED_URL || 'http://10.10.0.1:5000/connected';

export const getVpnConnectedUnits: RequestHandler = async (req, res) => {
  try {
    console.log(`📡 Fetching VPN connected units from: ${VPN_ENDPOINT}`);

    const response = await fetch(VPN_ENDPOINT, {
      method: 'GET',
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json',
      },
    });

    if (!response.ok) {
      console.error(`❌ VPN endpoint returned ${response.status}: ${response.statusText}`);
      return res.status(response.status).json({
        error: `VPN endpoint returned ${response.status}`,
        details: response.statusText,
      });
    }

    const data = await response.json();
    console.log('📊 VPN endpoint response:', data);

    res.json({
      success: true,
      data,
      source: VPN_ENDPOINT,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('❌ Failed to fetch VPN connected units:', error);
    res.status(500).json({
      error: 'Failed to fetch VPN connected units',
      details: error instanceof Error ? error.message : 'Unknown error',
      endpoint: VPN_ENDPOINT,
    });
  }
};
