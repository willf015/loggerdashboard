import 'dotenv/config';
import { createOAuthServer } from './src/server.js';
import { getConfig } from './config.js';
import { logger } from './src/utils/logger.js';
import { ClientService } from './src/models/Client.js';

const config = getConfig();

async function startServer() {
  try {
    // Initialize default OAuth clients
    logger.info('🔧 Initializing OAuth clients...');
    ClientService.initializeDefaultClients();

    // Initialize additional clients from environment
    initializeAdditionalClients();

    const app = createOAuthServer();

    const server = app.listen(config.server.port, () => {
      logger.info(`🔐 OAuth Server running on port ${config.server.port}`);
      logger.info(`📋 Environment: ${config.server.environment}`);
      logger.info(`🌐 CORS Origin: ${config.cors.origin}`);
      logger.info(`🔑 Default Client ID: ${config.defaultClients[0].clientId}`);
      logger.info(`🏗️  Server: ${config.jwt.issuer}`);

      if (config.server.environment === 'development') {
        logger.info('');
        logger.info('🧑‍💻 DEVELOPMENT MODE - Available Endpoints:');
        logger.info(`   📍 Server Info: http://localhost:${config.server.port}/`);
        logger.info(`   🔒 Token: http://localhost:${config.server.port}/oauth/token`);
        logger.info(`   🔍 Introspect: http://localhost:${config.server.port}/oauth/introspect`);
        logger.info(`   ⚕️  Health: http://localhost:${config.server.port}/health`);
        logger.info(`   👥 Clients: http://localhost:${config.server.port}/clients`);
        logger.info('');
        logger.info('🔑 Your Custom OAuth Credentials:');
        logger.info(`   Client ID: ${config.defaultClients[0].clientId}`);
        logger.info(`   Client Secret: ${config.defaultClients[0].clientSecret}`);
        logger.info('');
      }
    });

    // Graceful shutdown
    process.on('SIGTERM', () => {
      logger.info('SIGTERM received, shutting down gracefully');
      server.close(() => {
        logger.info('Process terminated');
        process.exit(0);
      });
    });

    process.on('SIGINT', () => {
      logger.info('SIGINT received, shutting down gracefully');
      server.close(() => {
        logger.info('Process terminated');
        process.exit(0);
      });
    });

  } catch (error) {
    logger.error('Failed to start OAuth server:', error);
    process.exit(1);
  }
}

/**
 * Initialize additional OAuth clients from environment variables
 */
function initializeAdditionalClients() {
  let clientNumber = 2;

  while (process.env[`CLIENT_${clientNumber}_ID`]) {
    const clientId = process.env[`CLIENT_${clientNumber}_ID`];
    const clientSecret = process.env[`CLIENT_${clientNumber}_SECRET`];
    const clientName = process.env[`CLIENT_${clientNumber}_NAME`] || `Client ${clientNumber}`;
    const clientScopes = (process.env[`CLIENT_${clientNumber}_SCOPES`] || 'read').split(',');

    if (clientId && clientSecret) {
      try {
        // Check if client already exists
        if (!ClientService.getClient(clientId)) {
          ClientService.createClientWithCredentials(clientId, clientSecret, clientName, clientScopes, {
            description: `Additional client configured via environment variables`,
            createdBy: 'environment'
          });
          logger.info(`✅ Initialized additional client: ${clientId} (${clientName})`);
        }
      } catch (error) {
        logger.warn(`❌ Failed to initialize client ${clientId}:`, error.message);
      }
    }

    clientNumber++;
  }
}

startServer();
