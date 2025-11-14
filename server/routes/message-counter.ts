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
