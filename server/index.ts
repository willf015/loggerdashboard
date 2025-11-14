import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { getSystemConfig, updateSystemConfig } from "./routes/system-config";
import { getUnitConnection, updateUnitConnection, testUnitConnection } from "./routes/unit-connection";
import { checkEmailAlerts, testEmailAlert } from "./routes/email-alerts";
import { login, register, me, logout, listUsers, changePassword } from "./routes/auth";
import { oauthLogin, getOAuthTokenInfo, refreshOAuthToken } from "./routes/oauth";
import { authMiddleware } from "./auth/middleware";
import { initializeDefaultUser } from "./auth/users";
import { getAllExternalSettings, getUnitExternalSettings, patchUnitExternalSettings, putUnitExternalSettings, downloadExternalSettings, checkExternalSettingsHealth } from "./routes/external-settings";
import { getUnitPingStatus, runUnitPingNow, getVpnOnlineStatus } from './routes/pinger';
import { startPinger } from './services/pinger';
// Admin routes
import { submitAccountRequest, listAccountRequests, updateAccountRequestStatus, createUserAdmin, getUsersAdmin, updateUserAllowedUnits } from './routes/admin';
import { getPermissions, getAvailableFeatures, updatePermissions, resetPermissions } from './routes/admin-permissions';
// User page permissions routes
import {
  getAvailablePages,
  getUserPages,
  getAllUsersPagePermissions,
  grantPageAccess,
  revokePageAccess,
  grantMultiplePages,
  checkPageAccess
} from './routes/user-page-permissions';
// Role page permissions routes
import {
  getAvailableRoles,
  getAvailablePages as getRolePageAvailablePages,
  getRolePagePermissions,
  grantPageToRole,
  revokePageFromRole,
  updateRolePagePermissions
} from './routes/role-page-permissions';
// Meshtastic routes
import { checkMeshtasticHealth, getMeshtasticStatus, getMeshtasticNodes, getMeshtasticNode, getMeshtasticNetworkStats, sendMeshtasticMessage, getMeshtasticChannels } from './routes/meshtastic';
// Meshtastic Aggregator routes
import { getAggregatorSources, getAggregatorNodes, getAggregatorNode, getAggregatorMessages, getAggregatorStats, getSourceNodes, getSourceMessages, checkAggregatorHealth, pingAggregator } from './routes/aggregator';
// Unit kits proxy route
import { getUnitKits } from './routes/unit-kits';
// Unit REST API proxy routes
import { getUnitSettings, getUnitRateLimits, getUnitRestApiConfig, getKitPins, setKitPin } from './routes/unit-rest-api';
// InfluxDB query routes
import {
  getDashboardData,
  getUnitLatestMessages,
  getUnitGPS,
  getUnitSensors,
  getUnitsHealth,
  listAllUnits,
  testInfluxDBConnection,
} from './routes/influxdb-query';
// Message Counter routes
import {
  receiveCounterUpdate,
  getCounters,
  resetCounter,
  resetAllCounters,
} from './routes/message-counter';
// Unit Settings routes
import {
  initializeUnitSettingsTable,
  getAllUnitSettings,
  getUnitSettings,
  patchUnitSettings,
  putUnitSettings,
  deleteUnitSettings,
} from './routes/unit-settings';

export function createServer() {
  const app = express();

  // Initialize default user
  initializeDefaultUser();

  // Initialize database tables
  initializeUnitSettingsTable();

  // Middleware
  app.use(cors());

  app.use(cookieParser());
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true, limit: '5mb' }));

  // Add logging middleware for message-counter only
  app.use((req, res, next) => {
    if (req.url.includes('message-counter')) {
      console.log(`🔵 ${req.method} ${req.url}`);
    }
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

  // Admin role permissions management (protected - admin only)
  app.get('/api/admin/permissions', authMiddleware, getPermissions);
  app.get('/api/admin/features', authMiddleware, getAvailableFeatures);
  app.put('/api/admin/permissions', authMiddleware, updatePermissions);
  app.post('/api/admin/permissions/reset', authMiddleware, resetPermissions);

  // User page permissions management (protected - admin can manage, users can view own)
  app.get('/api/user-page-permissions/pages', authMiddleware, getAvailablePages);
  app.get('/api/user-page-permissions/user/:userId', authMiddleware, getUserPages);
  app.get('/api/user-page-permissions/all', authMiddleware, getAllUsersPagePermissions);
  app.post('/api/user-page-permissions/grant', authMiddleware, grantPageAccess);
  app.post('/api/user-page-permissions/revoke', authMiddleware, revokePageAccess);
  app.post('/api/user-page-permissions/grant-multiple', authMiddleware, grantMultiplePages);
  app.get('/api/user-page-permissions/check/:pageId', authMiddleware, checkPageAccess);

  // Role page permissions management (protected - admin only)
  app.get('/api/role-page-permissions/roles', authMiddleware, getAvailableRoles);
  app.get('/api/role-page-permissions/pages', authMiddleware, getRolePageAvailablePages);
  app.get('/api/role-page-permissions', authMiddleware, getRolePagePermissions);
  app.post('/api/role-page-permissions/grant', authMiddleware, grantPageToRole);
  app.post('/api/role-page-permissions/revoke', authMiddleware, revokePageFromRole);
  app.put('/api/role-page-permissions', authMiddleware, updateRolePagePermissions);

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

  // External settings proxy (public for GET, protected for mutations)
  app.get("/api/external-settings", getAllExternalSettings);
  app.get("/api/external-settings/download", downloadExternalSettings);
  // Public health endpoint for external settings
  app.get("/api/external-settings/health", checkExternalSettingsHealth);
  app.get("/api/external-settings/:unitId", getUnitExternalSettings);
  app.patch("/api/external-settings/:unitId", authMiddleware, patchUnitExternalSettings);
  app.put("/api/external-settings/:unitId", authMiddleware, putUnitExternalSettings);

  // Unit settings (database-backed)
  app.get("/api/unit-settings", getAllUnitSettings);
  app.get("/api/unit-settings/:unitId", getUnitSettings);
  app.patch("/api/unit-settings/:unitId", patchUnitSettings);
  app.put("/api/unit-settings/:unitId", putUnitSettings);
  app.delete("/api/unit-settings/:unitId", deleteUnitSettings);

  // Unit IP ping status endpoints (protected)
  app.get('/api/unit-ping/status', getUnitPingStatus);
  app.post('/api/unit-ping/run', authMiddleware, runUnitPingNow);

  // VPN online status endpoint
  app.get('/api/vpn/online', getVpnOnlineStatus);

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

  // Unit kits proxy endpoint (public)
  app.get('/api/unit-kits', getUnitKits);

  // Unit REST API proxy endpoints (protected)
  app.get('/api/unit-rate-limits', authMiddleware, getUnitRateLimits);
  app.get('/api/unit-rest-api-config', authMiddleware, getUnitRestApiConfig);
  app.get('/api/unit-kit-pins', authMiddleware, getKitPins);
  app.post('/api/unit-kit-pins', authMiddleware, setKitPin);

  // InfluxDB query endpoints (public for dashboard display)
  app.get('/api/influxdb/test', testInfluxDBConnection);
  app.get('/api/influxdb/dashboard', getDashboardData);
  app.get('/api/influxdb/units', listAllUnits);
  app.get('/api/influxdb/units/health', getUnitsHealth);
  app.get('/api/influxdb/units/:unitId/messages', getUnitLatestMessages);
  app.get('/api/influxdb/units/:unitId/gps', getUnitGPS);
  app.get('/api/influxdb/units/:unitId/sensors', getUnitSensors);

  // Message Counter endpoints (from message-counter service)
  app.post('/api/message-counter/update', receiveCounterUpdate); // Receives updates from message-counter container
  app.get('/api/message-counter/counts', getCounters); // Get all current counts
  app.post('/api/message-counter/reset/:unitId', authMiddleware, resetCounter); // Reset specific unit counter
  app.post('/api/message-counter/reset-all', authMiddleware, resetAllCounters); // Reset all counters

  // Start background pinger
  startPinger();

  return app;
}
