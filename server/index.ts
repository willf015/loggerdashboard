import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { getExternalLogs, clearExternalLogs, checkExternalServerHealth } from "./routes/external-logs";
import { getSystemConfig, updateSystemConfig } from "./routes/system-config";
import { getUnitConnection, updateUnitConnection, testUnitConnection } from "./routes/unit-connection";
import { checkEmailAlerts, testEmailAlert } from "./routes/email-alerts";
import { login, register, me, logout, listUsers, changePassword } from "./routes/auth";
import { oauthLogin, getOAuthTokenInfo, refreshOAuthToken } from "./routes/oauth";
import { authMiddleware } from "./auth/middleware";
import { initializeDefaultUser } from "./auth/users";
import { getAllExternalSettings, getUnitExternalSettings, patchUnitExternalSettings, putUnitExternalSettings, downloadExternalSettings, checkExternalSettingsHealth } from "./routes/external-settings";
import { getUnitPingStatus, runUnitPingNow } from './routes/pinger';
import { startPinger } from './services/pinger';
// Admin routes
import { submitAccountRequest, listAccountRequests, updateAccountRequestStatus, createUserAdmin, getUsersAdmin, updateUserAllowedUnits } from './routes/admin';
// Meshtastic routes
import { checkMeshtasticHealth, getMeshtasticStatus, getMeshtasticNodes, getMeshtasticNode, getMeshtasticNetworkStats, sendMeshtasticMessage, getMeshtasticChannels } from './routes/meshtastic';
// Meshtastic Aggregator routes
import { getAggregatorSources, getAggregatorNodes, getAggregatorNode, getAggregatorMessages, getAggregatorStats, getSourceNodes, getSourceMessages, checkAggregatorHealth, pingAggregator } from './routes/aggregator';
// Auth Database routes
import authDatabaseRoutes from './routes/auth-database';

export function createServer() {
  // Fix OAuth scope issue by removing problematic scope
  if (process.env.OAUTH_SCOPE === 'read,write,admin') {
    delete process.env.OAUTH_SCOPE;
    console.log("🔧 OAuth scope corrected - using default scope");
  }

  console.log("🚀 Creating Express server...");
  const app = express();

  // Initialize default user
  initializeDefaultUser();

  // Middleware
  app.use(cors());
  app.use(cookieParser());
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));

  // Add logging middleware
  app.use((req, res, next) => {
    console.log(`📊 ${req.method} ${req.url} - ${new Date().toISOString()}`);
    next();
  });

  // Authentication routes (public)
  app.post("/api/auth/login", login);
  app.post("/api/auth/register", register);
  app.post("/api/auth/logout", logout);

  // OAuth routes (public)
  app.post("/api/oauth/login", oauthLogin);
  app.get("/api/oauth/me", getOAuthTokenInfo);
  app.post("/api/oauth/refresh", refreshOAuthToken);



  // Protected routes require authentication
  app.get("/api/auth/me", authMiddleware, me);
  app.post("/api/auth/change-password", authMiddleware, changePassword);
  app.get("/api/auth/users", authMiddleware, listUsers);

  // Account request (public)
  app.post('/api/account-requests', submitAccountRequest);
  // Admin-only endpoints
  app.get('/api/admin/account-requests', authMiddleware, listAccountRequests);
  app.post('/api/admin/account-requests/:id/status', authMiddleware, updateAccountRequestStatus);
  app.post('/api/admin/users', authMiddleware, createUserAdmin);
  app.get('/api/admin/users', authMiddleware, getUsersAdmin);
  app.put('/api/admin/users/:id/allowed-units', authMiddleware, updateUserAllowedUnits);

  // External logs proxy (protected)
  app.get("/api/external-logs", authMiddleware, getExternalLogs);
  app.post("/api/external-logs/clear", authMiddleware, clearExternalLogs);
  app.get("/api/external-logs/health", authMiddleware, checkExternalServerHealth);

  // System configuration proxy routes (protected)
  app.get("/api/system-config/:endpoint", authMiddleware, getSystemConfig);
  app.post("/api/system-config/:endpoint", authMiddleware, updateSystemConfig);

  // Unit connection management (protected)
  app.get("/api/unit-connection", authMiddleware, getUnitConnection);
  app.post("/api/unit-connection", authMiddleware, updateUnitConnection);
  app.post("/api/unit-connection/test", authMiddleware, testUnitConnection);

  // Email alert management (protected)
  app.get("/api/email-alerts/check", authMiddleware, checkEmailAlerts);
  app.post("/api/email-alerts/test", authMiddleware, testEmailAlert);

  // External settings proxy (protected)
  app.get("/api/external-settings", authMiddleware, getAllExternalSettings);
  app.get("/api/external-settings/download", authMiddleware, downloadExternalSettings);
  // Public health endpoint for debugging connectivity to Flask settings
  app.get("/api/external-settings/health", checkExternalSettingsHealth);
  app.get("/api/external-settings/:unitId", authMiddleware, getUnitExternalSettings);
  app.patch("/api/external-settings/:unitId", authMiddleware, patchUnitExternalSettings);
  app.put("/api/external-settings/:unitId", authMiddleware, putUnitExternalSettings);

  // Unit IP ping status endpoints (protected)
  app.get('/api/unit-ping/status', getUnitPingStatus);
  app.post('/api/unit-ping/run', authMiddleware, runUnitPingNow);

  // Meshtastic network endpoints (public health check, protected for other operations)
  app.get('/api/meshtastic/health', checkMeshtasticHealth);
  app.get('/api/meshtastic/status', getMeshtasticStatus);
  app.get('/api/meshtastic/nodes', getMeshtasticNodes);
  app.get('/api/meshtastic/channels', getMeshtasticChannels);
  app.get('/api/meshtastic/nodes/:nodeId', getMeshtasticNode);
  app.get('/api/meshtastic/network/stats', getMeshtasticNetworkStats);
  app.post('/api/meshtastic/message', authMiddleware, sendMeshtasticMessage);

  // Meshtastic Aggregator endpoints (proxy to aggregator service)
  app.get('/api/aggregator/ping', pingAggregator);
  app.get('/api/aggregator/health', checkAggregatorHealth);
  app.get('/api/aggregator/sources', getAggregatorSources);
  app.get('/api/aggregator/nodes', getAggregatorNodes);
  app.get('/api/aggregator/nodes/:nodeId', getAggregatorNode);
  app.get('/api/aggregator/messages', getAggregatorMessages);
  app.get('/api/aggregator/stats', getAggregatorStats);
  app.get('/api/aggregator/source/:sourceId/nodes', getSourceNodes);
  app.get('/api/aggregator/source/:sourceId/messages', getSourceMessages);

  // Auth Database routes (protected)
  app.use('/api/auth-database', authDatabaseRoutes);

  // Start background pinger
  startPinger();

  return app;
}
