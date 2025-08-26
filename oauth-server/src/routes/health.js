import express from 'express';
import { TokenService } from '../models/Token.js';
import { ClientService } from '../models/Client.js';

export const healthRouter = express.Router();

// Basic health check
healthRouter.get('/', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: '1.0.0'
  });
});

// Detailed health check
healthRouter.get('/detailed', (req, res) => {
  try {
    const tokenStats = TokenService.getTokenStats();
    const clients = ClientService.listClients();
    
    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      version: '1.0.0',
      environment: process.env.NODE_ENV,
      memory: {
        used: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + ' MB',
        total: Math.round(process.memoryUsage().heapTotal / 1024 / 1024) + ' MB'
      },
      tokens: tokenStats,
      clients: {
        total: clients.length,
        active: clients.filter(c => c.isActive).length
      }
    });
  } catch (error) {
    res.status(500).json({
      status: 'unhealthy',
      timestamp: new Date().toISOString(),
      error: error.message
    });
  }
});
