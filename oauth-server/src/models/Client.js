import bcrypt from 'bcrypt';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../utils/logger.js';
import { getConfig } from '../../config.js';

// In-memory client storage (use database in production)
const clients = new Map();

export class Client {
  constructor(clientId, clientSecret, name, scopes = ['read'], metadata = {}) {
    this.clientId = clientId;
    this.clientSecretHash = bcrypt.hashSync(clientSecret, 10);
    this.name = name;
    this.scopes = scopes;
    this.createdAt = new Date().toISOString();
    this.isActive = true;
    this.metadata = metadata;
  }

  // Verify client secret
  verifySecret(clientSecret) {
    return bcrypt.compareSync(clientSecret, this.clientSecretHash);
  }

  // Check if client has specific scope
  hasScope(scope) {
    return this.scopes.includes(scope);
  }

  // Get client info without sensitive data
  toJSON() {
    return {
      clientId: this.clientId,
      name: this.name,
      scopes: this.scopes,
      createdAt: this.createdAt,
      isActive: this.isActive,
      metadata: this.metadata
    };
  }
}

export class ClientService {
  // Create a new client
  static createClient(name, scopes = ['read'], metadata = {}) {
    const clientId = `client_${uuidv4().replace(/-/g, '')}`;
    const clientSecret = `secret_${uuidv4().replace(/-/g, '')}`;

    const client = new Client(clientId, clientSecret, name, scopes, metadata);
    clients.set(clientId, client);

    logger.info(`Created new client: ${clientId} (${name})`);

    return {
      clientId,
      clientSecret, // Return plain secret only on creation
      name,
      scopes,
      createdAt: client.createdAt,
      metadata
    };
  }

  // Create a client with specific credentials
  static createClientWithCredentials(clientId, clientSecret, name, scopes = ['read'], metadata = {}) {
    if (clients.has(clientId)) {
      throw new Error(`Client with ID ${clientId} already exists`);
    }

    const client = new Client(clientId, clientSecret, name, scopes, metadata);
    clients.set(clientId, client);

    logger.info(`Created client with custom credentials: ${clientId} (${name})`);

    return {
      clientId,
      clientSecret, // Return plain secret only on creation
      name,
      scopes,
      createdAt: client.createdAt,
      metadata
    };
  }

  // Get client by ID
  static getClient(clientId) {
    return clients.get(clientId);
  }

  // Verify client credentials
  static verifyClient(clientId, clientSecret) {
    const client = clients.get(clientId);
    if (!client || !client.isActive) {
      return null;
    }

    if (client.verifySecret(clientSecret)) {
      return client;
    }

    return null;
  }

  // List all clients (without secrets)
  static listClients() {
    return Array.from(clients.values()).map(client => client.toJSON());
  }

  // Update client
  static updateClient(clientId, updates) {
    const client = clients.get(clientId);
    if (!client) {
      return null;
    }

    if (updates.name) client.name = updates.name;
    if (updates.scopes) client.scopes = updates.scopes;
    if (updates.metadata) client.metadata = { ...client.metadata, ...updates.metadata };
    if (typeof updates.isActive === 'boolean') client.isActive = updates.isActive;

    logger.info(`Updated client: ${clientId}`);
    return client.toJSON();
  }

  // Delete client
  static deleteClient(clientId) {
    const deleted = clients.delete(clientId);
    if (deleted) {
      logger.info(`Deleted client: ${clientId}`);
    }
    return deleted;
  }

  // Initialize default clients
  static initializeDefaultClients() {
    // Initialize clients defined in config.defaultClients
    const { defaultClients } = getConfig();
    if (Array.isArray(defaultClients)) {
      for (const c of defaultClients) {
        const id = c.clientId;
        const secret = c.clientSecret;
        const name = c.name || id;
        const scopes = Array.isArray(c.scopes) ? c.scopes : ['read'];
        const metadata = c.metadata || {};
        if (!clients.has(id)) {
          const client = new Client(id, secret, name, scopes, metadata);
          clients.set(id, client);
          logger.info(`Initialized default client: ${id}`);
        }
      }
    }

    // Create example API client
    if (!clients.has('api-client-example')) {
      const apiClient = new Client(
        'api-client-example',
        'api-secret-example-12345',
        'Example API Client',
        ['read'],
        { description: 'Example client for API access' }
      );

      clients.set('api-client-example', apiClient);
      logger.info('Initialized example API client');
    }
  }
}
