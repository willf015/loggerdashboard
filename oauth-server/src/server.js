import express from 'express';
import cors from 'cors';
import { tokenRouter } from './routes/token.js';
import { introspectRouter } from './routes/introspect.js';
import { clientRouter } from './routes/clients.js';
import { healthRouter } from './routes/health.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requestLogger } from './middleware/requestLogger.js';
import { rateLimit } from './middleware/rateLimit.js';
import { logger } from './utils/logger.js';
import { getConfig } from '../config.js';

export function createOAuthServer() {
  const config = getConfig();
  const app = express();

  // Middleware
  app.use(cors(config.cors));

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Serve static files for management interface
  app.use('/manage', express.static('public'));

  // Custom middleware
  app.use(requestLogger);
  app.use(rateLimit);

  // Health check (no rate limiting)
  app.use('/health', healthRouter);

  // OAuth 2.0 endpoints
  app.use('/oauth', tokenRouter);
  app.use('/oauth', introspectRouter);
  
  // Client management endpoints
  app.use('/clients', clientRouter);

  // OAuth 2.0 Discovery endpoint (RFC 8414)
  app.get('/.well-known/oauth-authorization-server', (req, res) => {
    const baseUrl = config.cloud.baseUrl || `${req.protocol}://${req.get('host')}`;

    res.json({
      issuer: config.jwt.issuer,
      token_endpoint: `${baseUrl}/oauth/token`,
      introspection_endpoint: `${baseUrl}/oauth/introspect`,
      grant_types_supported: ['client_credentials'],
      token_endpoint_auth_methods_supported: ['client_secret_post', 'client_secret_basic'],
      response_types_supported: [],
      scopes_supported: config.scopes.available,
      scopes_descriptions: config.scopes.descriptions,
      service_documentation: 'https://github.com/your-org/your-oauth-server'
    });
  });

  // Root endpoint
  app.get('/', (req, res) => {
    const baseUrl = config.cloud.baseUrl || `${req.protocol}://${req.get('host')}`;

    res.json({
      name: config.jwt.issuer,
      version: '1.0.0',
      status: 'running',
      environment: config.server.environment,
      endpoints: {
        token: `${baseUrl}/oauth/token`,
        introspect: `${baseUrl}/oauth/introspect`,
        discovery: `${baseUrl}/.well-known/oauth-authorization-server`,
        health: `${baseUrl}/health`,
        clients: `${baseUrl}/clients`,
        management: `${baseUrl}/manage`
      },
      supportedScopes: config.scopes.available,
      grantTypes: ['client_credentials']
    });
  });

  // Error handling
  app.use(errorHandler);

  // 404 handler
  app.use('*', (req, res) => {
    res.status(404).json({
      error: 'not_found',
      error_description: 'The requested endpoint was not found'
    });
  });

  return app;
}
