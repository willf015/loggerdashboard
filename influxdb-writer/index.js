const mqtt = require('mqtt');
const zlib = require('zlib');
const { promisify } = require('util');
const { InfluxDB, Point } = require('@influxdata/influxdb-client');
const http = require('http');
const url = require('url');

const gunzip = promisify(zlib.gunzip);

const MQTT_URL = process.env.MQTT_URL || 'mqtt://meshtastic:meshtastic@10.10.0.10:1883';
const MQTT_TOPIC = process.env.MQTT_TOPIC || '#';
const INFLUXDB_URL = process.env.INFLUXDB_URL || 'http://localhost:8086';
const INFLUXDB_TOKEN = process.env.INFLUXDB_TOKEN || 'my-super-secret-token';
const INFLUXDB_ORG = process.env.INFLUXDB_ORG || 'default';
const INFLUXDB_BUCKET = process.env.INFLUXDB_BUCKET || 'tide';
const PORT = process.env.PORT || 7171;

class InfluxDBWriter {
  constructor() {
    this.client = null;
    this.writeClient = null;
    this.mqttClient = null;
    this.retryCount = 0;
    this.maxRetries = 10;
    this.messageCount = 0;
    this.errorCount = 0;
    this.writeBuffer = [];
    this.bufferSize = 100;
    this.lastFlush = Date.now();
    this.flushInterval = 5000;
  }

  async initialize() {
    console.log('🚀 InfluxDB Writer Service starting...');

    try {
      await this.connectToInfluxDB();
      console.log('✅ Connected to InfluxDB');
      
      await this.connectToMQTT();
      console.log('✅ Connected to MQTT');
      
      console.log('🎯 Service ready - collecting messages from MQTT');
      this.retryCount = 0;
      
      // Start periodic flush
      this.startPeriodicFlush();
    } catch (error) {
      console.error('❌ Initialization failed:', error.message);
      this.retryCount++;
      
      if (this.retryCount < this.maxRetries) {
        console.log(`🔄 Retrying in 5 seconds (attempt ${this.retryCount}/${this.maxRetries})...`);
        setTimeout(() => this.initialize(), 5000);
      } else {
        console.error('❌ Max retries exceeded, giving up');
        process.exit(1);
      }
    }
  }

  async connectToInfluxDB() {
    return new Promise((resolve, reject) => {
      try {
        console.log(`[InfluxDB] Configuring client...`);
        console.log(`[InfluxDB] URL: ${INFLUXDB_URL}`);
        console.log(`[InfluxDB] Org: ${INFLUXDB_ORG}`);
        console.log(`[InfluxDB] Bucket: ${INFLUXDB_BUCKET}`);
        console.log(`[InfluxDB] Token set: ${!!INFLUXDB_TOKEN}`);
        console.log(`[InfluxDB] Token length: ${INFLUXDB_TOKEN ? INFLUXDB_TOKEN.length : 0}`);

        this.client = new InfluxDB({ url: INFLUXDB_URL, token: INFLUXDB_TOKEN });
        this.writeClient = this.client.getWriteApi(INFLUXDB_ORG, INFLUXDB_BUCKET);

        console.log(`✅ [InfluxDB] Client configured successfully`);
        console.log(`📊 InfluxDB client configured: ${INFLUXDB_URL}`);
        console.log(`📦 Organization: ${INFLUXDB_ORG}, Bucket: ${INFLUXDB_BUCKET}`);

        resolve();
      } catch (error) {
        console.error(`❌ [InfluxDB] Configuration failed:`, error.message);
        reject(error);
      }
    });
  }

  async connectToMQTT() {
    return new Promise((resolve, reject) => {
      try {
        this.mqttClient = mqtt.connect(MQTT_URL, {
          connectTimeout: 30000,
          reconnectPeriod: 5000,
          clean: true,
          clientId: `influxdb-writer-${Date.now()}`,
        });

        this.mqttClient.on('connect', () => {
          console.log('[MQTT] ✅ MQTT client connected');
          console.log(`[MQTT] URL: ${MQTT_URL}`);

          this.mqttClient.subscribe(MQTT_TOPIC, (err) => {
            if (err) {
              console.error(`[MQTT] ❌ Failed to subscribe to topic "${MQTT_TOPIC}": ${err.message}`);
              reject(new Error(`Failed to subscribe: ${err.message}`));
            } else {
              console.log(`[MQTT] ✅ Subscribed to topic: ${MQTT_TOPIC}`);
              resolve();
            }
          });
        });

        this.mqttClient.on('message', async (topic, message) => {
          try {
            console.log(`[MQTT] 📨 Message event on topic "${topic}"`);
            await this.processMessage(message, topic);
          } catch (error) {
            this.errorCount++;
            console.error(`[MQTT] ❌ Error processing MQTT message: ${error.message}`);
          }
        });

        this.mqttClient.on('error', (err) => {
          console.error(`[MQTT] ❌ MQTT error: ${err.message}`);
          console.error(`[MQTT] Error code:`, err.code);
          reject(err);
        });

        this.mqttClient.on('close', () => {
          console.warn('[MQTT] ⚠️ MQTT connection closed');
        });

        this.mqttClient.on('reconnect', () => {
          console.log('[MQTT] 🔄 MQTT reconnecting...');
        });

        setTimeout(() => {
          if (!this.mqttClient.connected) {
            reject(new Error('MQTT connection timeout'));
          }
        }, 35000);
      } catch (error) {
        reject(error);
      }
    });
  }

  async processMessage(message, topic) {
    try {
      console.log(`[MQTT] Raw message received on topic '${topic}', size: ${message.length} bytes`);

      // Check if message is gzip compressed
      let content = message;
      if (message.length > 2 && message[0] === 0x1f && message[1] === 0x8b) {
        try {
          content = await gunzip(message);
          console.log(`[MQTT] 🗜️  Decompressed gzip message on topic '${topic}', decompressed size: ${content.length} bytes`);
        } catch (decompressError) {
          console.error(`[MQTT] ❌ Failed to decompress gzip: ${decompressError.message}`);
          return;
        }
      }

      const contentStr = content.toString();
      console.log(`[MQTT] 📨 Message content: ${contentStr.substring(0, 150)}...`);

      // Handle JSON Lines format (newline-delimited JSON)
      const lines = contentStr.trim().split('\n').filter(line => line.length > 0);
      console.log(`[MQTT] Found ${lines.length} JSON lines in message`);

      for (const line of lines) {
        try {
          const messageObj = JSON.parse(line);
          console.log(`[MQTT] 📝 Parsed JSON object, unit_id: ${messageObj.origin?.id || messageObj.buoy_id || messageObj.unit_id || 'unknown'}`);
          await this.writeToInfluxDB(messageObj, topic);
        } catch (parseError) {
          console.error(`[MQTT] ❌ Failed to parse JSON: ${parseError.message}`);
        }
      }
    } catch (error) {
      console.error(`[MQTT] ❌ Error processing message: ${error.message}`);
    }
  }

  async writeToInfluxDB(messageObj, mqttTopic) {
    try {
      // Extract unit ID
      const unitId = messageObj.origin?.id || messageObj.buoy_id || messageObj.unit_id || 'unknown';

      if (!unitId || unitId === 'unknown') {
        console.warn(`[InfluxDB] ⚠️ Message has no unit ID, skipping`);
        return;
      }

      console.log(`[InfluxDB] 📤 Writing message from unit: ${unitId}`);

      // Extract timestamp
      let timestamp = messageObj.time || messageObj.server_received_at || new Date().toISOString();
      if (typeof timestamp === 'string' && !timestamp.endsWith('Z') && timestamp.includes('T')) {
        timestamp = timestamp + 'Z';
      }

      console.log(`[InfluxDB] 🕐 Message timestamp: ${timestamp}`);

      // Create a point for this message
      const point = new Point(mqttTopic.replace(/\//g, '_'))
        .tag('unit_id', unitId)
        .tag('mqtt_topic', mqttTopic)
        .timestamp(new Date(timestamp).getTime() * 1000000); // nanoseconds

      console.log(`[InfluxDB] 📍 Point created: measurement=${mqttTopic}, tags=[unit_id=${unitId}]`);

      // Add all message fields as fields (converting to strings or numbers)
      let fieldCount = 0;
      for (const [key, value] of Object.entries(messageObj)) {
        if (key === 'origin' || key === 'buoy_id' || key === 'unit_id' || key === 'time' || key === 'server_received_at') {
          continue; // Skip already-used fields
        }

        if (value === null || value === undefined) {
          continue; // Skip null/undefined
        }

        const fieldName = String(key).replace(/[^a-zA-Z0-9_]/g, '_');

        if (typeof value === 'number') {
          point.floatField(fieldName, value);
          fieldCount++;
        } else if (typeof value === 'boolean') {
          point.booleanField(fieldName, value);
          fieldCount++;
        } else if (typeof value === 'string') {
          // Only add as field if it's a reasonable length
          if (value.length < 1000) {
            point.stringField(fieldName, value);
            fieldCount++;
          }
        }
      }

      console.log(`[InfluxDB] 📊 Added ${fieldCount} fields to point`);

      // Add to write buffer
      this.writeBuffer.push(point);
      this.messageCount++;

      console.log(`[InfluxDB] 💾 Buffered (total: ${this.writeBuffer.length}/${this.bufferSize}, messages: ${this.messageCount})`);

      if (this.writeBuffer.length >= this.bufferSize) {
        console.log(`[InfluxDB] ⚡ Buffer full, triggering flush...`);
        await this.flushBuffer();
      }
    } catch (error) {
      this.errorCount++;
      console.error(`[InfluxDB] ❌ Error writing to InfluxDB: ${error.message}`);
      console.error(`[InfluxDB] Error stack:`, error.stack);
    }
  }

  async flushBuffer() {
    if (this.writeBuffer.length === 0) {
      console.log(`[InfluxDB] 📭 Buffer is empty, nothing to flush`);
      return;
    }

    try {
      const pointsToWrite = [...this.writeBuffer];
      this.writeBuffer = [];

      console.log(`[InfluxDB] 📤 Flushing ${pointsToWrite.length} points to InfluxDB...`);
      console.log(`[InfluxDB] 🔗 URL: ${INFLUXDB_URL}`);
      console.log(`[InfluxDB] 🔐 Org: ${INFLUXDB_ORG}, Bucket: ${INFLUXDB_BUCKET}`);

      await this.writeClient.writePoints(pointsToWrite);
      console.log(`[InfluxDB] ✅ writePoints() completed`);

      await this.writeClient.flush();
      console.log(`[InfluxDB] ✅ flush() completed`);

      console.log(`✅ Successfully wrote ${pointsToWrite.length} points to InfluxDB`);
      this.lastFlush = Date.now();
    } catch (error) {
      this.errorCount++;
      console.error(`[InfluxDB] ❌ Error flushing to InfluxDB: ${error.message}`);
      console.error(`[InfluxDB] Error code:`, error.code);
      console.error(`[InfluxDB] Error status:`, error.statusCode);
      console.error(`[InfluxDB] Error stack:`, error.stack);
      // Re-add points to buffer for retry
      this.writeBuffer.unshift(...pointsToWrite);
      console.log(`[InfluxDB] Re-queued ${pointsToWrite.length} points for retry`);
    }
  }

  startPeriodicFlush() {
    setInterval(async () => {
      const bufferLen = this.writeBuffer.length;
      const timeSinceLastFlush = Date.now() - this.lastFlush;

      if (bufferLen > 0) {
        console.log(`[InfluxDB] ⏱️  Periodic flush check: ${bufferLen} pending points (${(timeSinceLastFlush / 1000).toFixed(1)}s since last flush)`);
        if (timeSinceLastFlush > this.flushInterval) {
          await this.flushBuffer();
        }
      } else {
        console.log(`[InfluxDB] ⏱️  Periodic flush check: buffer empty`);
      }
    }, this.flushInterval);
  }

  getStats() {
    return {
      timestamp: Date.now(),
      messageCount: this.messageCount,
      errorCount: this.errorCount,
      bufferedPoints: this.writeBuffer.length,
      mqttConnected: this.mqttClient ? this.mqttClient.connected : false,
      uptime: process.uptime(),
    };
  }

  shutdown() {
    console.log('🛑 Shutting down gracefully');
    
    // Final flush before exit
    this.flushBuffer()
      .then(() => {
        if (this.mqttClient) {
          this.mqttClient.end();
        }
        process.exit(0);
      })
      .catch(() => {
        process.exit(1);
      });
  }
}

// Initialize and start the service
const writer = new InfluxDBWriter();
writer.initialize();

// HTTP health check server
const server = http.createServer((req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;

  if (pathname === '/health') {
    const stats = writer.getStats();
    const statusCode = stats.mqttConnected ? 200 : 503;
    res.writeHead(statusCode, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: stats.mqttConnected ? 'ok' : 'unhealthy', stats }));
  } else if (pathname === '/stats') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(writer.getStats()));
  } else if (pathname === '/flush' && req.method === 'POST') {
    writer.flushBuffer().then(() => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, message: 'Flushed buffer' }));
    }).catch((error) => {
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: error.message }));
    });
  } else if (pathname === '/debug') {
    const stats = writer.getStats();
    const debugInfo = {
      status: 'debug',
      timestamp: Date.now(),
      mqtt: {
        connected: stats.mqttConnected,
        url: MQTT_URL,
        topic: MQTT_TOPIC,
      },
      influxdb: {
        url: INFLUXDB_URL,
        bucket: INFLUXDB_BUCKET,
        org: INFLUXDB_ORG,
      },
      stats: {
        messagesProcessed: stats.messageCount,
        errors: stats.errorCount,
        bufferedPoints: stats.bufferedPoints,
        uptime: Math.floor(stats.uptime),
      },
      instructions: {
        flush: 'POST /flush to manually flush buffer to InfluxDB',
        stats: 'GET /stats to see current statistics',
      },
    };
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(debugInfo, null, 2));
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(PORT, () => {
  console.log(`📡 Health check server listening on port ${PORT}`);
});

// Graceful shutdown
process.on('SIGTERM', () => writer.shutdown());
process.on('SIGINT', () => writer.shutdown());
