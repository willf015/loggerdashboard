import { logger } from '../utils/logger.js';

export function requireScope(requiredScope) {
  return (req, res, next) => {
    try {
      const client = req.client;
      
      if (!client) {
        return res.status(401).json({
          error: 'invalid_client',
          error_description: 'Client authentication required'
        });
      }

      if (!client.hasScope(requiredScope)) {
        logger.warn(`Client ${client.clientId} lacks required scope: ${requiredScope}`);
        return res.status(403).json({
          error: 'insufficient_scope',
          error_description: `The '${requiredScope}' scope is required for this operation`
        });
      }

      next();
    } catch (error) {
      logger.error('Scope validation error:', error);
      res.status(500).json({
        error: 'server_error',
        error_description: 'Internal server error during scope validation'
      });
    }
  };
}

// Convenience functions for common scopes
export const requireReadScope = requireScope('read');
export const requireWriteScope = requireScope('write');
export const requireAdminScope = requireScope('admin');
