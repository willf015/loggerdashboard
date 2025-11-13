const mqtt = require('mqtt');
const axios = require('axios');
const zlib = require('zlib');
const { promisify } = require('util');

const gunzip = promisify(zlib.gunzip);

const MQTT_URL = process.env.MQTT_URL || 'mqtt://meshtastic:meshtastic@10.10.0.10:1883';
const MQTT_TOPIC = process.env.MQTT_TOPIC || '#';
const DASHBOARD_URL = process.env.DASHBOARD_URL || 'http://localhost:8080';
const PORT = process.env.PORT || 3002;

class MessageCounter {
  constructor() {
    this.counters = new Map();
    this.client = null;
    this.retryCount = 0;
    this.maxRetries = 10;
  }

  async initialize() {
    console.log('🚀 Starting Dashboard Socket Service (MQTT)');
    console.log(`📍 MQTT URL: mqtt://***@${MQTT_URL.split('@')[1] || '10.10.0.10:1883'}`);
    console.log(`📍 Topic: ${MQTT_TOPIC}`);
    console.log(`📍 Dashboard URL: ${DASHBOARD_URL}`);

    try {
      await this.connectToMQTT();
      console.log('✅ Connected to MQTT');
      
      // Load initial counts from InfluxDB
      await this.loadInitialCounts();
      console.log('✅ Loaded initial counts from InfluxDB');
      
      console.log('🎯 Service ready, listening for messages...');
      this.retryCount = 0;
    } catch (error) {
      console.error('❌ Initialization failed:', error.message);
      this.retryCount++;
      
      if (this.retryCount < this.maxRetries) {
        console.log(`⏳ Retrying in 5 seconds (attempt ${this.retryCount}/${this.maxRetries})...`);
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

  async loadInitialCounts() {
    try {
      // Get list of all units
      const unitsResponse = await axios.get(`${DASHBOARD_URL}/api/influxdb/units`, { timeout: 10000 });

      // Handle different response formats
      let units = [];
      if (Array.isArray(unitsResponse.data)) {
        units = unitsResponse.data;
      } else if (unitsResponse.data?.units && Array.isArray(unitsResponse.data.units)) {
        units = unitsResponse.data.units;
      }

      if (units.length === 0) {
        console.log('⚠️ No units found in InfluxDB, will create counters as messages arrive');
        return;
      }

      console.log(`📊 Found ${units.length} units, querying message counts...`);

      // Get actual message counts for each unit from InfluxDB
      for (const unitId of units) {
        try {
          const messagesResponse = await axios.get(
            `${DASHBOARD_URL}/api/influxdb/units/${unitId}/messages`,
            { timeout: 10000 }
          );

          // Handle different response formats
          let messages = [];
          if (Array.isArray(messagesResponse.data)) {
            messages = messagesResponse.data;
          } else if (messagesResponse.data?.messages && Array.isArray(messagesResponse.data.messages)) {
            messages = messagesResponse.data.messages;
          }

          const count = messages.length;
          const lastMessage = messages[0]; // Most recent first
          const lastMessageTime = lastMessage?.time || lastMessage?.server_received_at || new Date().toISOString();

          // Ensure lastMessageTime is in ISO format
          const isoTime = typeof lastMessageTime === 'string' ? lastMessageTime : new Date(lastMessageTime).toISOString();

          this.counters.set(unitId, {
            count,
            lastMessageTime: isoTime,
          });

          console.log(`  📬 ${unitId}: ${count} messages in InfluxDB`);
        } catch (error) {
          // If we can't get messages for this unit, initialize with 0
          this.counters.set(unitId, { count: 0, lastMessageTime: new Date().toISOString() });
          console.warn(`  ⚠️ ${unitId}: Could not load count, starting from 0`);
        }
      }

      console.log(`✅ Loaded ${units.length} units with initial counts from InfluxDB`);
    } catch (error) {
      console.warn('⚠️ Could not load initial counts from InfluxDB:', error.message);
      console.log('📊 Will create counters as messages arrive');
    }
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
      // Format: { "origin": { "id": "unit_name", ... }, "msg": { "type_": "..." }, ... }
      const unitId = message.origin?.id || message.buoy_id || message.unit_id;
      let messageTime = message.time || message.server_received_at || new Date().toISOString();

      // Ensure timestamp ends with Z if it's ISO format without timezone
      if (messageTime && typeof messageTime === 'string' && !messageTime.endsWith('Z') && messageTime.includes('T')) {
        messageTime = messageTime + 'Z';
      }

      const messageType = message.msg?.type_ || 'Unknown';

      if (!unitId) {
        return; // Skip messages without unit ID
      }

      // Initialize counter if first time seeing this unit
      if (!this.counters.has(unitId)) {
        this.counters.set(unitId, { count: 0, lastMessageTime: messageTime });
        console.log(`📍 New unit discovered: ${unitId} with messageTime: ${messageTime}`);
      }

      // Increment counter and update lastMessageTime
      const current = this.counters.get(unitId);
      current.count += 1;
      current.lastMessageTime = messageTime;

      // Log significant messages (every 10 or status messages)
      if (current.count % 10 === 0 || messageType === 'StatusMessage') {
        console.log(`📬 ${unitId}: ${current.count} messages, lastMessageTime: ${messageTime} (topic: ${topic}, type: ${messageType})`);
      }

      // Broadcast update with messageTime
      this.broadcastUpdate(unitId, current.count, messageTime);
    } catch (error) {
      console.error('❌ Error updating counter:', error.message);
    }
  }

  broadcastUpdate(unitId, count, messageTime) {
    try {
      // Send HTTP POST to dashboard server with update
      const payload = {
        unitId,
        count,
        timestamp: Date.now(),
        messageTime
      };

      console.log(`📤 Broadcasting update: ${unitId}, count: ${count}, messageTime: ${messageTime}`);

      axios.post(
        `${DASHBOARD_URL}/api/message-counter/update`,
        payload,
        { timeout: 5000 }
      ).catch(error => {
        // Log only on first failure to avoid spam
        if (error.code === 'ECONNREFUSED' && this.lastConnectionError !== 'ECONNREFUSED') {
          console.warn('⚠️ Dashboard server not responding, will retry silently');
          this.lastConnectionError = 'ECONNREFUSED';
        }
      });
    } catch (error) {
      console.warn('⚠️ Failed to broadcast update:', error.message);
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
const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    const stats = counter.getStats();
    const statusCode = stats.mqttConnected ? 200 : 503;
    res.writeHead(statusCode, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: stats.mqttConnected ? 'ok' : 'unhealthy', stats }));
  } else if (req.url === '/stats') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(counter.getStats()));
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
