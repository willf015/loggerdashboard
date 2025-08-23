import { RequestHandler } from "express";

// In-memory storage for unit connection settings
// In a real application, you might want to persist this to a file or database
let unitConnectionSettings = {
  ip: process.env.UNIT_IP || 'localhost',
  port: process.env.UNIT_PORT || '8000'
};

// GET unit connection settings
export const getUnitConnection: RequestHandler = async (req, res) => {
  try {
    console.log('📥 Fetching unit connection settings');
    res.json(unitConnectionSettings);
  } catch (error) {
    console.error('❌ Error loading unit connection settings:', error);
    res.status(500).json({
      error: 'Failed to load unit connection settings',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};

// POST unit connection settings (updates)
export const updateUnitConnection: RequestHandler = async (req, res) => {
  try {
    const { ip, port } = req.body;

    if (!ip || !port) {
      return res.status(400).json({
        error: 'Missing required fields',
        details: 'Both ip and port are required'
      });
    }

    console.log(`📤 Updating unit connection settings: ${ip}:${port}`);
    
    // Update the in-memory settings
    unitConnectionSettings = { ip, port };
    
    // Update environment variables for the current process
    process.env.UNIT_IP = ip;
    process.env.UNIT_PORT = port;

    console.log('✅ Unit connection settings updated successfully');
    res.json(unitConnectionSettings);
  } catch (error) {
    console.error('❌ Error updating unit connection settings:', error);
    res.status(500).json({
      error: 'Failed to update unit connection settings',
      details: error instanceof Error ? error.message : 'Unknown error'
    });
  }
};

// Test unit connection
export const testUnitConnection: RequestHandler = async (req, res) => {
  console.log('📥 Unit connection test request received:', req.body);

  try {
    const { ip, port } = req.body;
    const testIP = ip || unitConnectionSettings.ip;
    const testPort = port || unitConnectionSettings.port;
    const testUrl = `http://${testIP}:${testPort}`;

    console.log(`🔄 Testing connection to ${testUrl}`);

    try {
      // Test the docs endpoint to see if the FastAPI server is running
      const response = await fetch(`${testUrl}/docs`, {
        method: 'GET',
        // Add timeout to prevent hanging
        signal: AbortSignal.timeout(5000) // 5 second timeout
      });

      if (response.ok) {
        console.log('✅ Unit connection test successful');
        const successResponse = {
          status: 'success',
          message: 'Unit connection successful',
          url: testUrl,
          tested_at: new Date().toISOString()
        };
        console.log('📤 Sending success response:', successResponse);
        res.json(successResponse);
      } else {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }
    } catch (fetchError) {
      console.log('❌ Unit connection test failed:', fetchError);
      const errorResponse = {
        status: 'error',
        message: 'Unit connection failed',
        url: testUrl,
        error: fetchError instanceof Error ? fetchError.message : 'Unknown error',
        tested_at: new Date().toISOString()
      };
      console.log('📤 Sending error response:', errorResponse);
      res.status(503).json(errorResponse);
    }
  } catch (error) {
    console.error('❌ Error testing unit connection:', error);
    const fatalErrorResponse = {
      status: 'error',
      message: 'Failed to test unit connection',
      error: error instanceof Error ? error.message : 'Unknown error'
    };
    console.log('📤 Sending fatal error response:', fatalErrorResponse);
    res.status(500).json(fatalErrorResponse);
  }
};
