import { ClientService } from '../models/Client.js';
import { logger } from '../utils/logger.js';

export function validateClientCredentials(req, res, next) {
  try {
    let clientId, clientSecret;

    // Check for client credentials in request body (client_secret_post)
    if (req.body.client_id && req.body.client_secret) {
      clientId = req.body.client_id;
      clientSecret = req.body.client_secret;
    }
    // Check for client credentials in Authorization header (client_secret_basic)
    else if (req.headers.authorization && req.headers.authorization.startsWith('Basic ')) {
      const credentials = Buffer.from(req.headers.authorization.slice(6), 'base64').toString();
      const [id, secret] = credentials.split(':');
      clientId = id;
      clientSecret = secret;
    }

    if (!clientId || !clientSecret) {
      logger.warn('Missing client credentials in request');
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'Client credentials are required'
      });
    }

    // Verify client credentials
    const client = ClientService.verifyClient(clientId, clientSecret);
    if (!client) {
      logger.warn(`Invalid client credentials for: ${clientId}`);
      return res.status(401).json({
        error: 'invalid_client',
        error_description: 'Invalid client credentials'
      });
    }

    // Add client to request object
    req.client = client;
    next();

  } catch (error) {
    logger.error('Client validation error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Internal server error during client validation'
    });
  }
}

export function validateBearerToken(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        error: 'invalid_token',
        error_description: 'Bearer token is required'
      });
    }

    const token = authHeader.slice(7);
    // Token validation logic would go here
    // For now, just pass through
    req.token = token;
    next();

  } catch (error) {
    logger.error('Token validation error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Internal server error during token validation'
    });
  }
}
