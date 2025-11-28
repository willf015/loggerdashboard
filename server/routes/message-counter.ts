import { RequestHandler } from 'express';

interface MessageTimeUpdate {
  unitId: string;
  messageTime: string;
  timestamp: number;
}

// In-memory storage for unit last message times (persists across requests, cleared on server restart)
const unitMessageTimes = new Map<string, { messageTime: string; lastUpdate: number }>();

// Connected WebSocket clients (to be populated by main server)
let wsClients: any[] = [];

export const setWebSocketClients = (clients: any[]) => {
  wsClients = clients;
};

// Setup test unit with IP configuration
export const setupTestUnit: RequestHandler = async (req, res) => {
  try {
    const { unitId = 'test-unit', ipAddress = '192.168.1.1', port = '8000' } = req.body;

    if (!unitId || !ipAddress || !port) {
      return res.status(400).json({ error: 'Missing unitId, ipAddress, or port' });
    }

    // Register unit in message counter with current timestamp
    const now = new Date();
    unitMessageTimes.set(unitId, {
      messageTime: now.toISOString(),
      lastUpdate: Date.now(),
    });

    console.log(`✅ Test unit "${unitId}" registered with IP ${ipAddress}:${port}`);

    // Broadcast to WebSocket clients
    broadcastMessageTimeUpdate({
      unitId,
      messageTime: now.toISOString(),
      timestamp: Date.now(),
    });

    // Also configure the unit settings in the database
    try {
      const { query } = await import('../lib/db');
      await query(
        `INSERT INTO unit_settings (
          unit_id, ip_address, port, description, last_updated
        ) VALUES ($1, $2, $3, $4, NOW())
        ON CONFLICT (unit_id) DO UPDATE SET
          ip_address = $2,
          port = $3,
          description = $4,
          last_updated = NOW()`,
        [unitId, ipAddress, port, `Test unit configured via API`]
      );
      console.log(`✅ Unit settings saved for ${unitId}`);
    } catch (dbError) {
      console.warn(`⚠️ Could not save unit settings to database:`, dbError);
      // Don't fail the request - the unit is still registered in the counter
    }

    res.json({
      success: true,
      unit: {
        unitId,
        ipAddress,
        port,
        registered: true,
        messageTime: now.toISOString(),
        totalUnitsActive: unitMessageTimes.size,
      }
    });
  } catch (error) {
    console.error('❌ Error setting up test unit:', error);
    res.status(500).json({ error: 'Failed to setup test unit' });
  }
};

export const receiveCounterUpdate: RequestHandler = async (req, res) => {
  try {
    const { unitId, messageTime, timestamp } = req.body as MessageTimeUpdate;

    if (!unitId || !messageTime) {
      console.warn(`⚠️ Missing unitId or messageTime in request body:`, req.body);
      return res.status(400).json({ error: 'Missing unitId or messageTime' });
    }

    // Store the update
    unitMessageTimes.set(unitId, {
      messageTime,
      lastUpdate: timestamp || Date.now(),
    });

    // Log unit update with current map size
    console.log(`✅ Unit ${unitId}: last message at ${messageTime} (total units: ${unitMessageTimes.size})`);

    // Broadcast to any connected WebSocket clients
    broadcastMessageTimeUpdate({
      unitId,
      messageTime,
      timestamp: timestamp || Date.now(),
    });

    res.json({ success: true, received: { unitId, messageTime, stored: true, totalUnits: unitMessageTimes.size } });
  } catch (error) {
    console.error('❌ Error processing message time update:', error);
    res.status(500).json({ error: 'Failed to process message time update' });
  }
};

export const getCounters: RequestHandler = async (req, res) => {
  try {
    const counters: Record<string, any> = {};
    unitMessageTimes.forEach((value, key) => {
      counters[key] = value;
    });

    // Log first unit for debugging
    const firstUnitId = Array.from(unitMessageTimes.keys())[0];
    if (firstUnitId) {
      const firstUnit = unitMessageTimes.get(firstUnitId);
      console.log(`📊 GetCounters response: ${firstUnitId} = ${firstUnit?.messageTime}`);
    }

    res.json({
      timestamp: Date.now(),
      counters,
      totalUnits: unitMessageTimes.size,
    });
  } catch (error) {
    console.error('Error getting counters:', error);
    res.status(500).json({ error: 'Failed to get counters' });
  }
};

export const resetCounter: RequestHandler = async (req, res) => {
  try {
    const { unitId } = req.params;

    if (!unitId) {
      return res.status(400).json({ error: 'Missing unitId' });
    }

    unitMessageTimes.delete(unitId);
    console.log(`🔄 Reset message time for unit: ${unitId}`);

    res.json({ success: true, message: `Message time reset for ${unitId}` });
  } catch (error) {
    console.error('Error resetting message time:', error);
    res.status(500).json({ error: 'Failed to reset message time' });
  }
};

export const resetAllCounters: RequestHandler = async (req, res) => {
  try {
    const count = unitMessageTimes.size;
    unitMessageTimes.clear();
    console.log(`🔄 Reset all ${count} message times`);

    res.json({ success: true, message: `All message times reset (${count} units)` });
  } catch (error) {
    console.error('Error resetting all message times:', error);
    res.status(500).json({ error: 'Failed to reset message times' });
  }
};

function broadcastMessageTimeUpdate(update: MessageTimeUpdate) {
  if (!wsClients || wsClients.length === 0) {
    return;
  }

  wsClients.forEach((client) => {
    try {
      client.emit('message-time-update', {
        type: 'message-time-update',
        data: update,
        timestamp: Date.now(),
      });
    } catch (error) {
      console.warn('Failed to broadcast to client:', error);
    }
  });
}
