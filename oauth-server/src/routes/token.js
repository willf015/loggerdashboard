import express from 'express';
import { ClientService } from '../models/Client.js';
import { TokenService } from '../models/Token.js';
import { validateClientCredentials } from '../middleware/validateClient.js';
import { logger } from '../utils/logger.js';

export const tokenRouter = express.Router();

// OAuth 2.0 Token Endpoint (RFC 6749 Section 3.2)
tokenRouter.post('/token', validateClientCredentials, async (req, res) => {
  try {
    const { grant_type, scope } = req.body;
    const client = req.client; // Set by validateClientCredentials middleware

    // Only support client_credentials grant type
    if (grant_type !== 'client_credentials') {
      return res.status(400).json({
        error: 'unsupported_grant_type',
        error_description: 'Only client_credentials grant type is supported'
      });
    }

    // Parse and validate scopes
    const requestedScopes = scope ? scope.split(' ') : ['read'];
    const allowedScopes = requestedScopes.filter(s => client.hasScope(s));

    if (allowedScopes.length === 0) {
      return res.status(400).json({
        error: 'invalid_scope',
        error_description: 'Client does not have permission for any of the requested scopes'
      });
    }

    // Generate access token
    const tokenResponse = TokenService.generateAccessToken(client, allowedScopes);

    logger.info(`Issued token for client ${client.clientId} with scopes: ${allowedScopes.join(', ')}`);

    res.json(tokenResponse);

  } catch (error) {
    logger.error('Token endpoint error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'An internal server error occurred'
    });
  }
});

// Token revocation endpoint (RFC 7009)
tokenRouter.post('/revoke', validateClientCredentials, async (req, res) => {
  try {
    const { token, token_type_hint } = req.body;

    if (!token) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'Missing token parameter'
      });
    }

    // Verify the token belongs to the client
    const verification = TokenService.verifyToken(token);
    if (!verification.valid) {
      // Return success even for invalid tokens (RFC 7009 Section 2)
      return res.status(200).send();
    }

    const { decoded } = verification;
    if (decoded.client_id !== req.client.clientId) {
      return res.status(400).json({
        error: 'invalid_client',
        error_description: 'Token does not belong to the authenticated client'
      });
    }

    // Revoke the token
    TokenService.revokeToken(decoded.jti);
    logger.info(`Revoked token ${decoded.jti} for client ${req.client.clientId}`);

    res.status(200).send();

  } catch (error) {
    logger.error('Token revocation error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'An internal server error occurred'
    });
  }
});
