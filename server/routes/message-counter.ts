import { RequestHandler } from 'express';

interface CounterUpdate {
  unitId: string;
  count: number;
  timestamp: number;
  messageTime?: string;
}

// In-memory storage for unit counts
const unitCounts = new Map<string, { count: number; lastUpdate: number; messageTime?: string }>();

// Connected WebSocket clients (to be populated by main server)
let wsClients: any[] = [];

export const setWebSocketClients = (clients: any[]) => {
  wsClients = clients;
};

export const receiveCounterUpdate: RequestHandler = async (req, res) => {
  try {
    const { unitId, count, timestamp, messageTime } = req.body as CounterUpdate;

    if (!unitId || count === undefined) {
      return res.status(400).json({ error: 'Missing unitId or count' });
    }

    // Store the update
    unitCounts.set(unitId, {
      count,
      lastUpdate: timestamp,
      messageTime,
    });

    // Log update with messageTime for debugging
    console.log(`📊 Counter update: ${unitId} = ${count}, messageTime: ${messageTime}`);

    // Broadcast to any connected WebSocket clients
    broadcastCounterUpdate({
      unitId,
      count,
      timestamp,
      messageTime,
    });

    res.json({ success: true, received: { unitId, count }, messageTime });
  } catch (error) {
    console.error('Error receiving counter update:', error);
    res.status(500).json({ error: 'Failed to process counter update' });
  }
};

export const getCounters: RequestHandler = async (req, res) => {
  try {
    const counters: Record<string, any> = {};
    unitCounts.forEach((value, key) => {
      counters[key] = value;
    });

    // Log first counter for debugging
    const firstUnitId = Array.from(unitCounts.keys())[0];
    if (firstUnitId) {
      const firstCounter = unitCounts.get(firstUnitId);
      console.log(`📊 GetCounters response: ${firstUnitId} = ${firstCounter?.count}, messageTime: ${firstCounter?.messageTime}`);
    }

    res.json({
      timestamp: Date.now(),
      counters,
      totalUnits: unitCounts.size,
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

    unitCounts.delete(unitId);
    console.log(`🔄 Reset counter for unit: ${unitId}`);

    res.json({ success: true, message: `Counter reset for ${unitId}` });
  } catch (error) {
    console.error('Error resetting counter:', error);
    res.status(500).json({ error: 'Failed to reset counter' });
  }
};

export const resetAllCounters: RequestHandler = async (req, res) => {
  try {
    const count = unitCounts.size;
    unitCounts.clear();
    console.log(`🔄 Reset all ${count} counters`);

    res.json({ success: true, message: `All counters reset (${count} units)` });
  } catch (error) {
    console.error('Error resetting all counters:', error);
    res.status(500).json({ error: 'Failed to reset counters' });
  }
};

function broadcastCounterUpdate(update: CounterUpdate) {
  if (!wsClients || wsClients.length === 0) {
    return;
  }

  wsClients.forEach((client) => {
    try {
      client.emit('message-counter-update', {
        type: 'counter-update',
        data: update,
        timestamp: Date.now(),
      });
    } catch (error) {
      console.warn('Failed to broadcast to client:', error);
    }
  });
}
