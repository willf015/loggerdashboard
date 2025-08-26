import express from 'express';
import { ClientService } from '../models/Client.js';
import { TokenService } from '../models/Token.js';
import { validateClientCredentials } from '../middleware/validateClient.js';
import { requireAdminScope } from '../middleware/requireScope.js';
import { logger } from '../utils/logger.js';

export const clientRouter = express.Router();

// Get all clients (admin only)
clientRouter.get('/', validateClientCredentials, requireAdminScope, (req, res) => {
  try {
    const clients = ClientService.listClients();
    res.json({
      clients,
      total: clients.length
    });
  } catch (error) {
    logger.error('List clients error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Failed to list clients'
    });
  }
});

// Create new client (admin only)
clientRouter.post('/', validateClientCredentials, requireAdminScope, (req, res) => {
  try {
    const { name, scopes, metadata } = req.body;

    if (!name) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'Client name is required'
      });
    }

    const validScopes = ['read', 'write', 'admin'];
    const clientScopes = scopes || ['read'];
    
    // Validate scopes
    const invalidScopes = clientScopes.filter(scope => !validScopes.includes(scope));
    if (invalidScopes.length > 0) {
      return res.status(400).json({
        error: 'invalid_scope',
        error_description: `Invalid scopes: ${invalidScopes.join(', ')}`
      });
    }

    const newClient = ClientService.createClient(name, clientScopes, metadata);
    
    logger.info(`Created new client: ${newClient.clientId} by ${req.client.clientId}`);
    
    res.status(201).json(newClient);

  } catch (error) {
    logger.error('Create client error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Failed to create client'
    });
  }
});

// Get specific client
clientRouter.get('/:clientId', validateClientCredentials, (req, res) => {
  try {
    const { clientId } = req.params;
    
    // Only allow clients to view their own info, unless they have admin scope
    if (req.client.clientId !== clientId && !req.client.hasScope('admin')) {
      return res.status(403).json({
        error: 'insufficient_scope',
        error_description: 'Insufficient permissions to view this client'
      });
    }

    const client = ClientService.getClient(clientId);
    if (!client) {
      return res.status(404).json({
        error: 'client_not_found',
        error_description: 'Client not found'
      });
    }

    res.json(client.toJSON());

  } catch (error) {
    logger.error('Get client error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Failed to get client'
    });
  }
});

// Update client (admin only, or self-update for non-critical fields)
clientRouter.put('/:clientId', validateClientCredentials, (req, res) => {
  try {
    const { clientId } = req.params;
    const { name, metadata } = req.body;

    // Check permissions
    const isSelf = req.client.clientId === clientId;
    const isAdmin = req.client.hasScope('admin');

    if (!isSelf && !isAdmin) {
      return res.status(403).json({
        error: 'insufficient_scope',
        error_description: 'Insufficient permissions to update this client'
      });
    }

    // Only allow certain updates for non-admin clients
    const updates = {};
    if (name) updates.name = name;
    if (metadata) updates.metadata = metadata;

    // Only admins can update scopes and active status
    if (isAdmin) {
      const { scopes, isActive } = req.body;
      if (scopes) updates.scopes = scopes;
      if (typeof isActive === 'boolean') updates.isActive = isActive;
    }

    const updatedClient = ClientService.updateClient(clientId, updates);
    if (!updatedClient) {
      return res.status(404).json({
        error: 'client_not_found',
        error_description: 'Client not found'
      });
    }

    logger.info(`Updated client: ${clientId} by ${req.client.clientId}`);
    res.json(updatedClient);

  } catch (error) {
    logger.error('Update client error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Failed to update client'
    });
  }
});

// Delete client (admin only)
clientRouter.delete('/:clientId', validateClientCredentials, requireAdminScope, (req, res) => {
  try {
    const { clientId } = req.params;

    // Don't allow deleting the requesting client
    if (req.client.clientId === clientId) {
      return res.status(400).json({
        error: 'invalid_request',
        error_description: 'Cannot delete the currently authenticated client'
      });
    }

    const deleted = ClientService.deleteClient(clientId);
    if (!deleted) {
      return res.status(404).json({
        error: 'client_not_found',
        error_description: 'Client not found'
      });
    }

    logger.info(`Deleted client: ${clientId} by ${req.client.clientId}`);
    res.status(204).send();

  } catch (error) {
    logger.error('Delete client error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Failed to delete client'
    });
  }
});

// Get client tokens (admin only or self)
clientRouter.get('/:clientId/tokens', validateClientCredentials, (req, res) => {
  try {
    const { clientId } = req.params;
    
    // Check permissions
    if (req.client.clientId !== clientId && !req.client.hasScope('admin')) {
      return res.status(403).json({
        error: 'insufficient_scope',
        error_description: 'Insufficient permissions to view tokens for this client'
      });
    }

    const tokens = TokenService.getClientTokens(clientId);
    res.json({
      clientId,
      tokens,
      total: tokens.length
    });

  } catch (error) {
    logger.error('Get client tokens error:', error);
    res.status(500).json({
      error: 'server_error',
      error_description: 'Failed to get client tokens'
    });
  }
});
