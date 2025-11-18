const mqtt = require('mqtt');
const axios = require('axios');
const zlib = require('zlib');
const { promisify } = require('util');

const gunzip = promisify(zlib.gunzip);

const MQTT_URL = process.env.MQTT_URL || 'mqtt://meshtastic:meshtastic@10.10.0.10:1883';
const MQTT_TOPIC = process.env.MQTT_TOPIC || '#';
const DASHBOARD_URL = process.env.DASHBOARD_URL || 'http://localhost:8080';
const PORT = process.env.PORT || 7500;

class MessageCounter {
  constructor() {
    this.counters = new Map();
    this.client = null;
    this.retryCount = 0;
    this.maxRetries = 10;
  }

  async initialize() {
    console.log('🚀 Dashboard Socket Service starting...');

    try {
      await this.connectToMQTT();
      console.log('✅ Connected to MQTT');
      console.log('🎯 Service ready - tracking units as they send messages');
      this.retryCount = 0;
    } catch (error) {
      console.error('❌ Initialization failed:', error.message);
      this.retryCount++;
      
      if (this.retryCount < this.maxRetries) {
        console.log(`�� Retrying in 5 seconds (attempt ${this.retryCount}/${this.maxRetries})...`);
        setTimeout(() => this.initialize(), 5000);
      } else {
        console.error('❌ Max retries exceeded, giving up');
        process.exit(1);
      }
    }
  }

  async connectToMQTT() {
    return new Promise((resolve, reject) => {
      try {
        this.client = mqtt.connect(MQTT_URL, {
          connectTimeout: 30000,
          reconnectPeriod: 5000,
          clean: true,
          clientId: `dashboard-socket-${Date.now()}`,
        });

        this.client.on('connect', () => {
          console.log('📡 MQTT client connected');
          
          // Subscribe to topic
          this.client.subscribe(MQTT_TOPIC, (err) => {
            if (err) {
              console.error('❌ Failed to subscribe to topic:', err);
              reject(new Error(`Failed to subscribe: ${err.message}`));
            } else {
              console.log(`✅ Subscribed to topic: ${MQTT_TOPIC}`);
              resolve();
            }
          });
        });

        this.client.on('message', async (topic, message) => {
          try {
            // Check if message is gzip compressed (starts with gzip magic bytes: 1f 8b)
            let content = message;
            if (message.length > 2 && message[0] === 0x1f && message[1] === 0x8b) {
              try {
                content = await gunzip(message);
                console.log(`🗜️  Decompressed gzip message on topic '${topic}'`);
              } catch (decompressError) {
                console.warn(`⚠️ Failed to decompress gzip: ${decompressError.message}`);
                return; // Skip this message if decompression fails
              }
            }

            const contentStr = content.toString();
            console.log(`📨 Message arrived on topic '${topic}': ${contentStr.substring(0, 80)}...`);
            this.processMessage(contentStr, topic);
          } catch (error) {
            console.error('❌ Error processing MQTT message:', error.message);
          }
        });

        this.client.on('error', (err) => {
          console.error('❌ MQTT error:', err.message);
          reject(err);
        });

        this.client.on('close', () => {
          console.warn('⚠️ MQTT connection closed');
        });

        this.client.on('reconnect', () => {
          console.log('🔄 MQTT reconnecting...');
        });

        // Set timeout for connection
        setTimeout(() => {
          if (!this.client.connected) {
            reject(new Error('MQTT connection timeout'));
          }
        }, 35000);
      } catch (error) {
        reject(error);
      }
    });
  }


  processMessage(messageString, topic) {
    try {
      // Handle JSON Lines format (newline-delimited JSON)
      const lines = messageString.trim().split('\n').filter(line => line.length > 0);
      
      lines.forEach(line => {
        try {
          const message = JSON.parse(line);
          this.updateCounterForMessage(message, topic);
        } catch (parseError) {
          // Silently skip non-JSON messages
        }
      });
    } catch (error) {
      console.error('❌ Error processing message:', error.message);
    }
  }

  updateCounterForMessage(message, topic) {
    try {
      // Extract unit ID from message
      const unitId = message.origin?.id || message.buoy_id || message.unit_id;

      if (!unitId) {
        return; // Skip messages without unit ID
      }

      // Extract messageTime only from message fields, don't default to current time
      let messageTime = message.time || message.server_received_at;

      // Ensure timestamp ends with Z if it's ISO format without timezone
      if (messageTime && typeof messageTime === 'string' && !messageTime.endsWith('Z') && messageTime.includes('T')) {
        messageTime = messageTime + 'Z';
      }

      // Initialize if first time seeing this unit
      if (!this.counters.has(unitId)) {
        if (messageTime) {
          this.counters.set(unitId, { lastMessageTime: messageTime });
          console.log(`📍 New unit discovered: ${unitId} at ${messageTime}`);
          this.broadcastUpdate(unitId, messageTime);
        } else {
          console.warn(`⚠️ New unit ${unitId} discovered but message has no time field`);
          return;
        }
      } else if (messageTime) {
        // Only update messageTime if the new message has a valid timestamp
        const current = this.counters.get(unitId);
        current.lastMessageTime = messageTime;
        this.broadcastUpdate(unitId, messageTime);
      } else {
        // Message received but no timestamp - just acknowledge the activity
        console.log(`���� Message from ${unitId} received (no timestamp in message)`);
      }
    } catch (error) {
      console.error('❌ Error updating message time:', error.message);
    }
  }

  broadcastUpdate(unitId, messageTime) {
    try {
      // Send HTTP POST to dashboard server with update
      const payload = {
        unitId,
        messageTime,
        timestamp: Date.now(),
      };

      const url = `${DASHBOARD_URL}/api/message-counter/update`;
      console.log(`📤 Broadcasting to ${url}: ${unitId} at ${messageTime}`);

      axios.post(url, payload, { timeout: 5000 })
        .then(response => {
          console.log(`✅ Successfully posted to dashboard: ${unitId}`);
        })
        .catch(error => {
          const errorMsg = error.response?.status ? `HTTP ${error.response.status}` : error.code || error.message;
          console.warn(`❌ Failed to deliver to dashboard: ${unitId} - ${errorMsg}`);
          if (error.response?.data) {
            console.warn(`   Response: ${JSON.stringify(error.response.data)}`);
          }
        });
    } catch (error) {
      console.warn('❌ Failed to broadcast update:', error.message);
    }
  }

  getStats() {
    return {
      timestamp: Date.now(),
      totalUnits: this.counters.size,
      units: Object.fromEntries(this.counters),
      uptime: process.uptime(),
      mqttConnected: this.client ? this.client.connected : false,
    };
  }

  shutdown() {
    console.log('🛑 Shutting down gracefully');
    if (this.client) {
      this.client.end();
    }
    process.exit(0);
  }
}

// Initialize and start the service
const counter = new MessageCounter();
counter.initialize();

// Simple HTTP health check endpoint
const http = require('http');
const url = require('url');
const querystring = require('querystring');

const server = http.createServer((req, res) => {
  const parsedUrl = url.parse(req.url, true);
  const pathname = parsedUrl.pathname;
  const query = parsedUrl.query;

  if (pathname === '/health') {
    const stats = counter.getStats();
    const statusCode = stats.mqttConnected ? 200 : 503;
    res.writeHead(statusCode, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: stats.mqttConnected ? 'ok' : 'unhealthy', stats }));
  } else if (pathname === '/stats') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(counter.getStats()));
  } else if (pathname === '/test/inject' && req.method === 'POST') {
    // Debug endpoint: manually inject test data
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });
    req.on('end', () => {
      try {
        const payload = JSON.parse(body);
        const { unitId, messageTime } = payload;

        if (!unitId) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Missing unitId' }));
          return;
        }

        const time = messageTime || new Date().toISOString();
        console.log(`🧪 TEST INJECT: ${unitId} at ${time}`);
        counter.updateCounterForMessage({ origin: { id: unitId }, time }, 'test/inject');

        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ success: true, unitId, messageTime: time }));
      } catch (error) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: error.message }));
      }
    });
  } else if (pathname === '/test/clear' && req.method === 'POST') {
    // Debug endpoint: clear all counters
    counter.counters.clear();
    console.log('🧹 TEST CLEAR: All counters cleared');
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ success: true, message: 'Counters cleared' }));
  } else if (pathname === '/debug') {
    // Debug endpoint: show connection status and instructions
    const stats = counter.getStats();
    const debugInfo = {
      status: 'debug',
      timestamp: Date.now(),
      mqtt: {
        connected: stats.mqttConnected,
        url: MQTT_URL,
        topic: MQTT_TOPIC,
      },
      counters: {
        total: stats.totalUnits,
        units: Object.keys(stats.units).length > 0 ? Object.keys(stats.units) : 'No units tracked yet',
      },
      instructions: {
        testInject: 'POST /test/inject with JSON body {"unitId": "test-unit", "messageTime": "2024-01-01T12:00:00Z"}',
        testClear: 'POST /test/clear to clear all counters',
        checkDashboard: 'GET /api/message-counter/counts on main dashboard to see all units',
      },
      mqttStatus: stats.mqttConnected
        ? 'Connected - waiting for messages on topic: ' + MQTT_TOPIC
        : 'DISCONNECTED - Check MQTT_URL in environment: ' + MQTT_URL,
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
process.on('SIGTERM', () => counter.shutdown());
process.on('SIGINT', () => counter.shutdown());
