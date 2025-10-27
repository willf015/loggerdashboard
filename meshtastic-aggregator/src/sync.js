/**
 * Data Synchronization Service
 * Periodically pulls data from configured meshtastic-api sources and aggregates them
 */

// Configured sources - can be set via environment or API
let configuredSources = [
  {
    sourceId: 'local-api',
    sourceUrl: process.env.LOCAL_MESHTASTIC_URL || 'http://localhost:8001',
    enabled: true
  }
];

// Function to fetch nodes from a meshtastic-api source
async function fetchNodesFromSource(source) {
  try {
    console.log(`🔍 Fetching nodes from ${source.sourceId} at ${source.sourceUrl}/api/nodes`);

    const response = await fetch(`${source.sourceUrl}/api/nodes`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      console.warn(`⚠️ Failed to fetch nodes from ${source.sourceId}: ${response.status} ${response.statusText}`);
      return null;
    }

    const data = await response.json();

    // Handle both array and object responses
    const nodes = Array.isArray(data) ? data : (data.nodes || []);

    console.log(`✅ Fetched ${nodes.length} nodes from ${source.sourceId}`);
    if (nodes.length > 0) {
      console.log(`   Sample node:`, nodes[0]);
    }
    return nodes;
  } catch (error) {
    console.error(`❌ Error fetching nodes from ${source.sourceId}: ${error.message}`);
    return null;
  }
}

// Function to fetch network stats from a source (optional - meshtastic-api may not have this)
async function fetchStatsFromSource(source) {
  try {
    const response = await fetch(`${source.sourceUrl}/`, {
      method: 'GET',
      signal: AbortSignal.timeout(5000)
    });

    if (!response.ok) {
      console.warn(`⚠️ Failed to fetch root status from ${source.sourceId}: ${response.status}`);
      return null;
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.warn(`⚠️ Failed to fetch stats from ${source.sourceId}:`, error.message);
    return null;
  }
}

// Function to push nodes to local aggregator store
async function pushNodesToAggregator(source, nodes) {
  // This is called internally, we'll update the data store directly
  return {
    sourceId: source.sourceId,
    sourceUrl: source.sourceUrl,
    nodes
  };
}

// Main sync function - pulls from all sources and aggregates
async function syncAllSources(dataStore) {
  // Check if pull is disabled (useful when operating in push-only mode)
  const enablePull = process.env.ENABLE_PULL !== 'false';

  if (!enablePull) {
    console.log('ℹ️ Pull mechanism disabled (ENABLE_PULL=false) - waiting for push data only');
    return {
      success: true,
      message: 'Pull disabled - push-only mode'
    };
  }

  const activeSources = configuredSources.filter(s => s.enabled && s.sourceUrl);

  if (activeSources.length === 0) {
    console.log('⚠️ No active sources configured for synchronization');
    return {
      success: false,
      message: 'No active sources'
    };
  }

  console.log(`🔄 Sync cycle starting at ${new Date().toLocaleTimeString()}...`);
  console.log(`📊 Processing ${activeSources.length} active sources`);

  let successCount = 0;
  let failureCount = 0;

  for (const activeSource of activeSources) {
    try {
      console.log(`\n  📡 Syncing from ${activeSource.sourceId} (${activeSource.sourceUrl})`);

      // Fetch nodes
      const nodes = await fetchNodesFromSource(activeSource);

      if (nodes === null) {
        console.warn(`  ⚠️ Failed to fetch nodes from ${activeSource.sourceId}`);
        failureCount++;
        continue;
      }

      console.log(`  📥 Received ${nodes.length} nodes from source`);

      // Initialize source data if not exists
      if (!dataStore[activeSource.sourceId]) {
        console.log(`  🆕 Creating new dataStore entry for ${activeSource.sourceId}`);
        dataStore[activeSource.sourceId] = {
          sourceId: activeSource.sourceId,
          sourceUrl: activeSource.sourceUrl,
          lastUpdate: Date.now(),
          nodes: {},
          messages: [],
          networkStats: null,
        };
      }

      const source = dataStore[activeSource.sourceId];
      source.lastUpdate = Date.now();

      // Clear previous nodes (fresh sync)
      source.nodes = {};

      // Store nodes with source metadata
      nodes.forEach(node => {
        const nodeKey = node.id || node.num;
        source.nodes[nodeKey] = {
          ...node,
          sourceId: activeSource.sourceId,
          sourceUrl: activeSource.sourceUrl,
          receivedAt: Date.now(),
        };
      });

      console.log(`  ✅ Stored ${nodes.length} nodes in dataStore[${activeSource.sourceId}].nodes`);
      successCount++;

      // Fetch and store stats
      const stats = await fetchStatsFromSource(activeSource);
      if (stats) {
        dataStore[activeSource.sourceId].networkStats = {
          ...stats,
          sourceId: activeSource.sourceId,
          sourceUrl: activeSource.sourceUrl,
          receivedAt: Date.now(),
        };
        console.log(`  📊 Updated network stats from ${activeSource.sourceId}`);
      }
    } catch (error) {
      console.error(`  ❌ Sync error for ${activeSource.sourceId}:`, error.message);
      failureCount++;
    }
  }

  console.log(`\n✅ Sync cycle completed at ${new Date().toLocaleTimeString()}`);
  console.log(`📊 Results: ${successCount} successful, ${failureCount} failed`);
  console.log(`📊 Current dataStore:`, Object.entries(dataStore).map(([id, source]) => ({
    [id]: { nodes: Object.keys(source.nodes).length, lastUpdate: new Date(source.lastUpdate).toISOString() }
  })));

  return {
    success: successCount > 0,
    successCount,
    failureCount,
    dataStoreContents: Object.keys(dataStore)
  };
}

// Start periodic sync
function startPeriodicSync(dataStore, intervalMs = 30000) {
  const enablePull = process.env.ENABLE_PULL !== 'false';
  const localUrl = process.env.LOCAL_MESHTASTIC_URL || 'http://localhost:8001';

  console.log(`\n${'='.repeat(60)}`);
  console.log(`🔄 Starting Data Sync Service`);
  console.log(`   Sync Mode: ${enablePull ? 'PULL + PUSH' : 'PUSH-ONLY'}`);
  console.log(`   Sync Interval: ${intervalMs}ms`);
  if (enablePull) {
    console.log(`   Pulling from: ${localUrl}`);
    console.log(`📋 Configured sources: ${JSON.stringify(configuredSources, null, 2)}`);
  } else {
    console.log(`   ℹ️ Pull mechanism disabled - waiting for push data only`);
  }
  console.log(`${'='.repeat(60)}\n`);

  // Do initial sync immediately
  console.log(`⏱️ Running initial sync immediately...`);
  syncAllSources(dataStore).then(() => {
    console.log(`✅ Initial sync completed`);
    console.log(`📊 DataStore contents:`, Object.keys(dataStore));
    Object.entries(dataStore).forEach(([sourceId, source]) => {
      console.log(`   - ${sourceId}: ${Object.keys(source.nodes).length} nodes`);
    });
  }).catch(error => {
    console.error(`❌ Initial sync failed:`, error);
  });

  // Then set up interval
  const intervalId = setInterval(() => {
    console.log(`\n⏱️ Sync interval triggered`);
    syncAllSources(dataStore).then(() => {
      console.log(`✅ Sync cycle completed`);
      console.log(`📊 DataStore now has:`, Object.keys(dataStore));
    }).catch(error => {
      console.error(`❌ Sync cycle failed:`, error);
    });
  }, intervalMs);

  return intervalId;
}

// Add or update a source configuration
function addSource(sourceId, sourceUrl) {
  const existing = configuredSources.find(s => s.sourceId === sourceId);
  if (existing) {
    existing.sourceUrl = sourceUrl;
    existing.enabled = true;
  } else {
    configuredSources.push({
      sourceId,
      sourceUrl,
      enabled: true
    });
  }
  console.log(`➕ Source added/updated: ${sourceId} -> ${sourceUrl}`);
}

// Remove a source
function removeSource(sourceId) {
  configuredSources = configuredSources.filter(s => s.sourceId !== sourceId);
  console.log(`➖ Source removed: ${sourceId}`);
}

// Get all configured sources
function getSources() {
  return configuredSources;
}

export { startPeriodicSync, addSource, removeSource, getSources, syncAllSources };
