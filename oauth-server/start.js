import { ClientService } from './src/models/Client.js';
import { logger } from './src/utils/logger.js';

// Initialize default clients when server starts
try {
  logger.info('Initializing OAuth server...');
  ClientService.initializeDefaultClients();
  logger.info('OAuth server initialization complete');
} catch (error) {
  logger.error('Failed to initialize OAuth server:', error);
  process.exit(1);
}

// Now start the main server
import('./index.js');
