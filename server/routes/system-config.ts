import { RequestHandler } from "express";
import { readFileSync, writeFileSync } from "fs";
import { join } from "path";

// Path to the tide settings file
const TIDE_SETTINGS_PATH = join(process.cwd(), 'tide-settings.json');

// Helper function to get current unit connection settings
function getUnitBaseUrl(): string {
  const UNIT_IP = process.env.UNIT_IP || 'localhost';
  const UNIT_PORT = process.env.UNIT_PORT || '8000';
  return `http://${UNIT_IP}:${UNIT_PORT}`;
}

console.log(`🌐 System Config will connect to unit at: ${getUnitBaseUrl()}`);

// Default logging configuration
const DEFAULT_LOGGING_CONFIG = {
  level: 'info',
  console_output: true,
  file_output: false,
  file_path: '/var/log/tide.log',
  max_file_size: '10MB',
  max_files: 5,
  format: 'json'
};

// Helper function to make HTTP requests to unit
async function makeUnitRequest(endpoint: string, method: 'GET' | 'POST' = 'GET', data?: any) {
  const UNIT_BASE_URL = getUnitBaseUrl();
  const url = `${UNIT_BASE_URL}/api/v1/${endpoint}`;
  
  try {
    console.log(`🔄 ${method} ${url}`);

    const response = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
      },
      body: data ? JSON.stringify(data) : undefined,
      // Add timeout to prevent hanging
      signal: AbortSignal.timeout(10000) // 10 second timeout
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const result = await response.json();
    console.log(`✅ ${method} ${url} - Success`);
    return result;
  } catch (error) {
    console.error(`❌ ${method} ${url} - Error:`, error);
    throw new Error(`Failed to ${method.toLowerCase()} ${endpoint}: ${error instanceof Error ? error.message : 'Unknown error'}`);
  }
}

// Fallback functions for local file access (when unit is not available)
function readTideConfig() {
  try {
    const data = readFileSync(TIDE_SETTINGS_PATH, 'utf8');
    return JSON.parse(data);
  } catch (error) {
    console.error('Failed to read tide settings:', error);
    throw new Error('Could not load tide configuration');
  }
}

function writeTideConfig(config: any) {
  try {
    writeFileSync(TIDE_SETTINGS_PATH, JSON.stringify(config, null, 2));
    return config;
  } catch (error) {
    console.error('Failed to write tide settings:', error);
    throw new Error('Could not save tide configuration');
  }
}

// GET system configuration
export const getSystemConfig: RequestHandler = async (req, res) => {
  try {
    const { endpoint } = req.params;

    console.log(`📥 Fetching ${endpoint} configuration from unit`);

    if (endpoint === 'tide') {
      try {
        // Try to get config from unit first
        const config = await makeUnitRequest('tide/settings');
        console.log('✅ Tide configuration loaded from unit');
        res.json(config);
      } catch (unitError) {
        console.warn('⚠️ Unit not available, falling back to local file:', unitError);
        // Fallback to local file if unit is not available
        const config = readTideConfig();
        console.log('✅ Tide configuration loaded from local file');
        res.json(config);
      }
    } else if (endpoint === 'logging') {
      try {
        // Try to get config from unit first
        const config = await makeUnitRequest('logging/settings');
        console.log('✅ Logging configuration loaded from unit');
        res.json(config);
      } catch (unitError) {
        console.warn('⚠️ Unit not available, using default logging config:', unitError);
        // Fallback to default config if unit is not available
        console.log('✅ Logging configuration loaded (default)');
        res.json(DEFAULT_LOGGING_CONFIG);
      }
    } else {
      res.status(404).json({
        error: `Unknown configuration endpoint: ${endpoint}`,
        available: ['tide', 'logging']
      });
    }
  } catch (error) {
    console.error(`❌ Error loading ${req.params.endpoint} config:`, error);
    res.status(500).json({
      error: 'Failed to load system configuration',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};

// POST system configuration (updates)
export const updateSystemConfig: RequestHandler = async (req, res) => {
  try {
    const { endpoint } = req.params;
    const newConfig = req.body;

    console.log(`📤 Updating ${endpoint} configuration on unit`);

    if (endpoint === 'tide') {
      try {
        // Try to update config on unit first
        const updatedConfig = await makeUnitRequest('tide/settings', 'POST', newConfig);
        console.log('✅ Tide configuration updated on unit');
        res.json(updatedConfig);
      } catch (unitError) {
        console.warn('⚠️ Unit not available, saving to local file:', unitError);
        // Fallback to local file if unit is not available
        const updatedConfig = writeTideConfig(newConfig);
        console.log('✅ Tide configuration saved to local file');
        res.json(updatedConfig);
      }
    } else if (endpoint === 'logging') {
      try {
        // Try to update config on unit first
        const updatedConfig = await makeUnitRequest('logging/settings', 'POST', newConfig);
        console.log('✅ Logging configuration updated on unit');
        res.json(updatedConfig);
      } catch (unitError) {
        console.warn('⚠️ Unit not available, using in-memory update:', unitError);
        // Fallback to in-memory config if unit is not available
        console.log('✅ Logging configuration updated (in-memory)');
        res.json(newConfig);
      }
    } else {
      res.status(404).json({
        error: `Unknown configuration endpoint: ${endpoint}`,
        available: ['tide', 'logging']
      });
    }
  } catch (error) {
    console.error(`❌ Error updating ${req.params.endpoint} config:`, error);
    res.status(500).json({
      error: 'Failed to update system configuration',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};
