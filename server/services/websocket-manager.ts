import { Server as SocketIOServer } from 'socket.io';
import { createServer as createHttpServer, Server as HttpServer } from 'http';
import { Express } from 'express';

export interface UnitUpdate {
  unitId: string;
  lastMessageTime: number; // Unix timestamp in ms
  messageCount: number;
  status: 'online' | 'offline' | 'warning';
  lastMessageType?: string;
}

export interface DashboardUpdate {
  type: 'unit-update' | 'batch-update';
  timestamp: number;
  data: UnitUpdate | UnitUpdate[];
}

class WebSocketManager {
  private io: SocketIOServer | null = null;
  private httpServer: HttpServer | null = null;
  private connectedClients: Set<string> = new Set();
  private unitLastSeen: Map<string, { time: number; count: number }> = new Map();

  initializeWebSocket(expressApp: Express, port: number = 3001): SocketIOServer {
    // Create HTTP server
    this.httpServer = createHttpServer(expressApp);

    // Initialize Socket.IO
    this.io = new SocketIOServer(this.httpServer, {
      cors: {
        origin: process.env.CORS_ORIGIN || '*',
        credentials: true,
      },
      transports: ['websocket', 'polling'],
      pingInterval: 10000,
      pingTimeout: 5000,
    });

    // Connection handlers
    this.io.on('connection', (socket) => {
      console.log(`[WebSocket] Client connected: ${socket.id}`);
      this.connectedClients.add(socket.id);

      // Send current state on connection
      socket.emit('connected', {
        clientId: socket.id,
        timestamp: Date.now(),
      });

      // Listen for subscribe to updates
      socket.on('subscribe-dashboard', () => {
        console.log(`[WebSocket] Client ${socket.id} subscribed to dashboard updates`);
        socket.join('dashboard');
      });

      socket.on('unsubscribe-dashboard', () => {
        console.log(`[WebSocket] Client ${socket.id} unsubscribed from dashboard updates`);
        socket.leave('dashboard');
      });

      // Disconnect handler
      socket.on('disconnect', () => {
        console.log(`[WebSocket] Client disconnected: ${socket.id}`);
        this.connectedClients.delete(socket.id);
      });
    });

    // Start listening
    if (this.httpServer) {
      this.httpServer.listen(port, () => {
        console.log(`[WebSocket] Server listening on port ${port}`);
      });
    }

    return this.io;
  }

  broadcastDashboardUpdate(update: DashboardUpdate): void {
    if (!this.io) {
      console.warn('[WebSocket] Socket.IO not initialized');
      return;
    }

    this.io.to('dashboard').emit('dashboard-update', update);
    console.log(`[WebSocket] Broadcast to ${this.connectedClients.size} clients`);
  }

  broadcastUnitUpdate(unit: UnitUpdate): void {
    const update: DashboardUpdate = {
      type: 'unit-update',
      timestamp: Date.now(),
      data: unit,
    };
    this.broadcastDashboardUpdate(update);
  }

  broadcastBatchUpdate(units: UnitUpdate[]): void {
    const update: DashboardUpdate = {
      type: 'batch-update',
      timestamp: Date.now(),
      data: units,
    };
    this.broadcastDashboardUpdate(update);
  }

  getConnectedClientsCount(): number {
    return this.connectedClients.size;
  }

  trackUnitActivity(unitId: string, timestamp: number): void {
    this.unitLastSeen.set(unitId, {
      time: timestamp,
      count: (this.unitLastSeen.get(unitId)?.count || 0) + 1,
    });
  }

  getUnitActivity(unitId: string): { time: number; count: number } | undefined {
    return this.unitLastSeen.get(unitId);
  }

  // Optional: Listen to RabbitMQ and broadcast updates
  async setupRabbitMQListener(rabbitMQUrl: string, queueNames: string[]): Promise<void> {
    try {
      // This would be implemented when RabbitMQ client is available
      console.log(`[WebSocket] RabbitMQ listener would connect to: ${rabbitMQUrl}`);
      console.log(`[WebSocket] Listening to queues: ${queueNames.join(', ')}`);
      // Implementation would go here
    } catch (error) {
      console.error('[WebSocket] Failed to setup RabbitMQ listener:', error);
    }
  }
}

export const wsManager = new WebSocketManager();
