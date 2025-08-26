import serverlessExpress from 'serverless-http';
import { createOAuthServer } from '../../oauth-server/src/server.js';

// Initialize OAuth server
const app = createOAuthServer();

// Initialize serverless clients if in production
if (process.env.NODE_ENV === 'production') {
  // Import and initialize client service
  const { ClientService } = await import('../../oauth-server/src/models/Client.js');
  ClientService.initializeDefaultClients();
}

// Export serverless handler
export const handler = serverlessExpress(app);
