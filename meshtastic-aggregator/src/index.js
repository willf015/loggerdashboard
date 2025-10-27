import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { startPeriodicSync, addSource, removeSource, getSources } from './sync.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8002;

app.use(cors());
app.use(express.json());

// Log all requests BEFORE they are routed
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  const originalJson = res.json;
  res.json = function(data) {
    console.log(`  → Response: ${JSON.stringify(data).substring(0, 100)}`);
    return originalJson.call(this, data);
  };
  next();
});

// In-memory data store
// Structure:
// {
//   [sourceId]: {
//     sourceId: string,
//     sourceUrl: string,
//     lastUpdate: timestamp,
//     nodes: { [nodeId]: { ...nodeData, sourceId, sourceUrl, receivedAt } },
//     messages: [ { ...msgData, sourceId, sourceUrl, receivedAt } ],
//     networkStats: { ...stats, sourceId, sourceUrl, receivedAt }
//   }
// }
const dataStore = {};

// POST /api/push/nodes - Receive node data from a meshtastic-api source
app.post('/api/push/nodes', (req, res) => {
  const { sourceId, sourceUrl, nodes } = req.body;

  if (!sourceId || !sourceUrl || !Array.isArray(nodes)) {
    return res.status(400).json({ error: 'Missing required fields: sourceId, sourceUrl, nodes' });
  }

  if (!dataStore[sourceId]) {
    dataStore[sourceId] = {
      sourceId,
      sourceUrl,
      lastUpdate: Date.now(),
      nodes: {},
      messages: [],
      networkStats: null,
    };
  }

  const source = dataStore[sourceId];
  source.lastUpdate = Date.now();

  // Store nodes with source metadata
  nodes.forEach(node => {
    source.nodes[node.id] = {
      ...node,
      sourceId,
      sourceUrl,
      receivedAt: Date.now(),
    };
  });

  console.log(`📥 Received ${nodes.length} nodes from source: ${sourceId} (${sourceUrl})`);
  res.json({ success: true, received: nodes.length });
});

// POST /api/push/messages - Receive message/hop data from a meshtastic-api source
app.post('/api/push/messages', (req, res) => {
  const { sourceId, sourceUrl, messages } = req.body;

  if (!sourceId || !sourceUrl || !Array.isArray(messages)) {
    return res.status(400).json({ error: 'Missing required fields: sourceId, sourceUrl, messages' });
  }

  if (!dataStore[sourceId]) {
    dataStore[sourceId] = {
      sourceId,
      sourceUrl,
      lastUpdate: Date.now(),
      nodes: {},
      messages: [],
      networkStats: null,
    };
  }

  const source = dataStore[sourceId];
  source.lastUpdate = Date.now();

  const now = Date.now();
  const nowSeconds = Math.floor(now / 1000);

  // Store messages with source metadata
  const enrichedMessages = messages.map(msg => ({
    ...msg,
    sourceId,
    sourceUrl,
    receivedAt: now,
  }));

  // Update lastHeard for nodes that sent messages
  enrichedMessages.forEach(msg => {
    // Update from sender ID
    if (msg.from) {
      const senderId = `!${msg.from.toString(16).toLowerCase().padStart(8, '0')}`;
      if (source.nodes[senderId]) {
        source.nodes[senderId].lastHeard = nowSeconds;
        console.log(`📨 Updated lastHeard for node ${senderId} (${source.nodes[senderId].longName || source.nodes[senderId].shortName || senderId})`);
      }
    }

    // Also track nodes that routed the message
    if (msg.rxRssi || msg.rxSnr) {
      // This message was received by our device, update receiver lastHeard if we have the node
      // For now, we mainly care about the sender
    }
  });

  source.messages = [
    ...enrichedMessages,
    ...source.messages,
  ].slice(0, 1000); // Keep last 1000 messages

  console.log(`📥 Received ${messages.length} messages from source: ${sourceId} (${sourceUrl})`);
  res.json({ success: true, received: messages.length });
});

// POST /api/push/stats - Receive network stats from a meshtastic-api source
app.post('/api/push/stats', (req, res) => {
  const { sourceId, sourceUrl, stats } = req.body;

  if (!sourceId || !sourceUrl || !stats) {
    return res.status(400).json({ error: 'Missing required fields: sourceId, sourceUrl, stats' });
  }

  if (!dataStore[sourceId]) {
    dataStore[sourceId] = {
      sourceId,
      sourceUrl,
      lastUpdate: Date.now(),
      nodes: {},
      messages: [],
      networkStats: null,
    };
  }

  const source = dataStore[sourceId];
  source.lastUpdate = Date.now();

  source.networkStats = {
    ...stats,
    sourceId,
    sourceUrl,
    receivedAt: Date.now(),
  };

  console.log(`📊 Received network stats from source: ${sourceId} (${sourceUrl})`);
  res.json({ success: true });
});

// GET /api/sources - Get list of all sources
app.get('/api/sources', (req, res) => {
  const sources = Object.values(dataStore).map(source => ({
    sourceId: source.sourceId,
    sourceUrl: source.sourceUrl,
    lastUpdate: source.lastUpdate,
    nodeCount: Object.keys(source.nodes).length,
    messageCount: source.messages.length,
    hasNetworkStats: !!source.networkStats,
  }));

  res.json({ sources, count: sources.length });
});

// GET /api/aggregated/nodes - Get all nodes from all sources
app.get('/api/aggregated/nodes', (req, res) => {
  const allNodes = [];

  Object.values(dataStore).forEach(source => {
    Object.values(source.nodes).forEach(node => {
      allNodes.push(node);
    });
  });

  res.json({ nodes: allNodes, count: allNodes.length });
});

// GET /api/aggregated/nodes/:nodeId - Get a specific node from all sources (may have multiple entries)
app.get('/api/aggregated/nodes/:nodeId', (req, res) => {
  const { nodeId } = req.params;
  const nodeVariants = [];

  Object.values(dataStore).forEach(source => {
    const node = source.nodes[nodeId];
    if (node) {
      nodeVariants.push(node);
    }
  });

  if (nodeVariants.length === 0) {
    return res.status(404).json({ error: 'Node not found' });
  }

  res.json({ node: nodeVariants[0], variants: nodeVariants, count: nodeVariants.length });
});

// GET /api/aggregated/messages - Get messages from all sources
app.get('/api/aggregated/messages', (req, res) => {
  const { limit = 100, sourceId } = req.query;

  let allMessages = [];

  if (sourceId) {
    const source = dataStore[sourceId];
    if (!source) {
      return res.status(404).json({ error: 'Source not found' });
    }
    allMessages = source.messages;
  } else {
    Object.values(dataStore).forEach(source => {
      allMessages = allMessages.concat(source.messages);
    });
  }

  // Sort by most recent first and limit
  allMessages.sort((a, b) => new Date(b.receivedAt) - new Date(a.receivedAt));
  allMessages = allMessages.slice(0, parseInt(limit));

  res.json({ messages: allMessages, count: allMessages.length });
});

// GET /api/aggregated/stats - Get network stats from all sources
app.get('/api/aggregated/stats', (req, res) => {
  const stats = {};

  Object.entries(dataStore).forEach(([sourceId, source]) => {
    if (source.networkStats) {
      stats[sourceId] = source.networkStats;
    }
  });

  res.json({ stats, count: Object.keys(stats).length });
});

// GET /api/aggregated/stats/:sourceId - Get stats from specific source
app.get('/api/aggregated/stats/:sourceId', (req, res) => {
  const { sourceId } = req.params;
  const source = dataStore[sourceId];

  if (!source) {
    return res.status(404).json({ error: 'Source not found' });
  }

  res.json({ stats: source.networkStats || null, sourceId });
});

// GET /api/source/:sourceId/nodes - Get all nodes from a specific source
app.get('/api/source/:sourceId/nodes', (req, res) => {
  const { sourceId } = req.params;
  const source = dataStore[sourceId];

  if (!source) {
    return res.status(404).json({ error: 'Source not found' });
  }

  const nodes = Object.values(source.nodes);
  res.json({ nodes, count: nodes.length, sourceId, sourceUrl: source.sourceUrl });
});

// GET /api/source/:sourceId/messages - Get messages from a specific source
app.get('/api/source/:sourceId/messages', (req, res) => {
  const { sourceId } = req.params;
  const { limit = 100 } = req.query;

  const source = dataStore[sourceId];
  if (!source) {
    return res.status(404).json({ error: 'Source not found' });
  }

  const messages = source.messages.slice(0, parseInt(limit));
  res.json({ messages, count: messages.length, sourceId, sourceUrl: source.sourceUrl });
});

// GET /api/health - Health check
app.get('/api/health', (req, res) => {
  const sources = Object.values(dataStore);
  res.json({
    status: 'ok',
    uptime: process.uptime(),
    sourcesCount: sources.length,
    totalNodes: sources.reduce((sum, s) => sum + Object.keys(s.nodes).length, 0),
    totalMessages: sources.reduce((sum, s) => sum + s.messages.length, 0),
  });
});

// Source management endpoints
app.get('/api/sources-config', (req, res) => {
  res.json({ sources: getSources() });
});

app.post('/api/sources-config', (req, res) => {
  const { sourceId, sourceUrl } = req.body;
  if (!sourceId || !sourceUrl) {
    return res.status(400).json({ error: 'sourceId and sourceUrl required' });
  }
  addSource(sourceId, sourceUrl);
  res.json({ success: true, sources: getSources() });
});

app.delete('/api/sources-config/:sourceId', (req, res) => {
  const { sourceId } = req.params;
  removeSource(sourceId);
  res.json({ success: true, sources: getSources() });
});

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    name: 'Meshtastic Aggregator',
    version: '1.0.0',
    endpoints: {
      health: 'GET /api/health',
      sources: 'GET /api/sources',
      sourcesConfig: 'GET /api/sources-config',
      aggregatedNodes: 'GET /api/aggregated/nodes',
      aggregatedNode: 'GET /api/aggregated/nodes/:nodeId',
      aggregatedMessages: 'GET /api/aggregated/messages',
      aggregatedStats: 'GET /api/aggregated/stats',
      sourceMessages: 'GET /api/source/:sourceId/messages',
      sourceNodes: 'GET /api/source/:sourceId/nodes',
      sourceStats: 'GET /api/aggregated/stats/:sourceId',
      pushNodes: 'POST /api/push/nodes',
      pushMessages: 'POST /api/push/messages',
      pushStats: 'POST /api/push/stats',
      addSourceConfig: 'POST /api/sources-config',
      removeSourceConfig: 'DELETE /api/sources-config/:sourceId',
    },
  });
});

// Start periodic sync from configured sources
const syncInterval = startPeriodicSync(dataStore, parseInt(process.env.SYNC_INTERVAL_MS || '30000'));

const server = app.listen(PORT, () => {
  console.log(`\n${'='.repeat(60)}`);
  console.log(`🌐 Meshtastic Aggregator running on port ${PORT}`);
  console.log(`📍 API available at http://localhost:${PORT}`);
  console.log(`🔄 Data sync running (every ${process.env.SYNC_INTERVAL_MS || 30000}ms)`);
  console.log(`🗂️ Data store initialized`);
  console.log(`📝 Current dataStore contents:`, Object.keys(dataStore));
  console.log(`📝 Environment variables:`);
  console.log(`   - PORT: ${process.env.PORT}`);
  console.log(`   - LOCAL_MESHTASTIC_URL: ${process.env.LOCAL_MESHTASTIC_URL}`);
  console.log(`   - SYNC_INTERVAL_MS: ${process.env.SYNC_INTERVAL_MS}`);
  console.log(`${'='.repeat(60)}\n`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('📭 SIGTERM received, shutting down gracefully...');
  server.close(() => {
    console.log('🛑 Server closed');
    process.exit(0);
  });
});
