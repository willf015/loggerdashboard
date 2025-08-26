import express from 'express';
import { TokenService } from '../models/Token.js';
import { validateClientCredentials } from '../middleware/validateClient.js';
import { logger } from '../utils/logger.js';

export const introspectRouter = express.Router();

// OAuth 2.0 Token Introspection Endpoint (RFC 7662)
introspectRouter.post('/introspect', validateClientCredentials, async (req, res) => {
  try {
    const { token, token_type_hint } = req.body;

    if (!token) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'Missing token parameter'
      });
    }

    // Introspect the token
    const introspectionResult = TokenService.introspectToken(token);
    
    logger.info(`Token introspection by client ${req.client.clientId}: active=${introspectionResult.active}`);

    res.json(introspectionResult);

  } catch (error) {
    logger.error('Token introspection error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'An internal server error occurred'
    });
  }
});

// Public token validation endpoint (simplified)
introspectRouter.get('/validate', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({
        valid: false,
        error: 'missing_token'
      });
    }

    const token = authHeader.slice(7);
    const verification = TokenService.verifyToken(token);

    if (!verification.valid) {
      return res.json({
        valid: false,
        error: verification.error
      });
    }

    res.json({
      valid: true,
      client_id: verification.decoded.client_id,
      scope: verification.decoded.scope,
      expires_at: verification.decoded.exp
    });

  } catch (error) {
    logger.error('Token validation error:', error);
    res.status(500).json({
      valid: false,
      error: 'server_error'
    });
  }
});
