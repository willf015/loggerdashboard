import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { getSystemConfig, updateSystemConfig } from "./routes/system-config";
import { getUnitConnection, updateUnitConnection, testUnitConnection } from "./routes/unit-connection";
import { checkEmailAlerts, testEmailAlert } from "./routes/email-alerts";
import { login, register, me, logout, listUsers, changePassword } from "./routes/auth";
import { oauthLogin, getOAuthTokenInfo, refreshOAuthToken } from "./routes/oauth";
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
import { getUnitSettings, getUnitRateLimits, getUnitRestApiConfig, getKitPins, setKitPin, getBuoyConfig, updateBuoyConfig, updateAutoHostname, getUnitKitsList, getHardwareComponents } from './routes/unit-rest-api';
// Aggregator proxy routes
import {
  getAggregatorFilters,
  getAggregatorPreview,
  toggleAggregatorField,
  getAlertFields,
  getAlerts,
  updateAlerts,
  toggleAlert,
  toggleGlobalAlerts,
  createAlert,
  updateAlert,
  deleteAlert,
  getPresetFields,
  getPresetPreview,
  togglePresetField,
  toggleFullStatusField,
  toggleSensorField,
  getEncodingComparison,
  getChannelEncoding,
  updateChannelEncoding,
} from './routes/aggregator-proxy';
// Message Scheduler proxy routes
import messageSchedulerRouter from './routes/message-scheduler';
// Unit Builder routes
import {
  initializeUnitBuilderDB,
  getCategories,
  getKitsByCategory,
  getAllKits,
  validateConfiguration,
  saveConfiguration,
  getConfigurations,
  getConfiguration,
  deleteConfiguration
} from './routes/unit-builder';
// InfluxDB query routes
import {
  getDashboardData,
  getUnitLatestMessages,
  getUnitGPS,
  getUnitSensors,
  getUnitsHealth,
  listAllUnits,
  listAllMeasurements,
  testInfluxDBConnection,
  executeInfluxDBQuery,
  getAllMessages,
} from './routes/influxdb-query';
// Message Counter routes
import {
  receiveCounterUpdate,
  getCounters,
  resetCounter,
  resetAllCounters,
  setupTestUnit,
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
// VPN routes
import { getVpnConnectedUnits } from './routes/vpn';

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



  // Auth routes (public)
  app.get("/api/auth/me", me);
  app.post("/api/auth/change-password", changePassword);
  app.get("/api/auth/users", listUsers);

  // Account request (public)
  app.post('/api/account-requests', submitAccountRequest);
  // Admin endpoints (public)
  app.get('/api/admin/account-requests', listAccountRequests);
  app.post('/api/admin/account-requests/:id/status', updateAccountRequestStatus);
  app.post('/api/admin/users', createUserAdmin);
  app.get('/api/admin/users', getUsersAdmin);
  app.put('/api/admin/users/:id/allowed-units', updateUserAllowedUnits);

  // Admin role permissions management (public)
  app.get('/api/admin/permissions', getPermissions);
  app.get('/api/admin/features', getAvailableFeatures);
  app.put('/api/admin/permissions', updatePermissions);
  app.post('/api/admin/permissions/reset', resetPermissions);

  // User page permissions management (public)
  app.get('/api/user-page-permissions/pages', getAvailablePages);
  app.get('/api/user-page-permissions/user/:userId', getUserPages);
  app.get('/api/user-page-permissions/all', getAllUsersPagePermissions);
  app.post('/api/user-page-permissions/grant', grantPageAccess);
  app.post('/api/user-page-permissions/revoke', revokePageAccess);
  app.post('/api/user-page-permissions/grant-multiple', grantMultiplePages);
  app.get('/api/user-page-permissions/check/:pageId', checkPageAccess);

  // Role page permissions management (public)
  app.get('/api/role-page-permissions/roles', getAvailableRoles);
  app.get('/api/role-page-permissions/pages', getRolePageAvailablePages);
  app.get('/api/role-page-permissions', getRolePagePermissions);
  app.post('/api/role-page-permissions/grant', grantPageToRole);
  app.post('/api/role-page-permissions/revoke', revokePageFromRole);
  app.put('/api/role-page-permissions', updateRolePagePermissions);

  // System configuration proxy routes (public)
  app.get("/api/system-config/:endpoint", getSystemConfig);
  app.post("/api/system-config/:endpoint", updateSystemConfig);

  // Unit connection management (public)
  app.get("/api/unit-connection", getUnitConnection);
  app.post("/api/unit-connection", updateUnitConnection);
  app.post("/api/unit-connection/test", testUnitConnection);

  // Email alert management (public)
  app.get("/api/email-alerts/check", checkEmailAlerts);
  app.post("/api/email-alerts/test", testEmailAlert);

  // External settings proxy (public)
  app.get("/api/external-settings", getAllExternalSettings);
  app.get("/api/external-settings/download", downloadExternalSettings);
  app.get("/api/external-settings/health", checkExternalSettingsHealth);
  app.get("/api/external-settings/:unitId", getUnitExternalSettings);
  app.patch("/api/external-settings/:unitId", patchUnitExternalSettings);
  app.put("/api/external-settings/:unitId", putUnitExternalSettings);

  // Unit settings (database-backed)
  app.get("/api/unit-settings", getAllUnitSettings);
  app.get("/api/unit-settings/:unitId", getUnitSettings);
  app.patch("/api/unit-settings/:unitId", patchUnitSettings);
  app.put("/api/unit-settings/:unitId", putUnitSettings);
  app.delete("/api/unit-settings/:unitId", deleteUnitSettings);

  // Unit IP ping status endpoints (public)
  app.get('/api/unit-ping/status', getUnitPingStatus);
  app.post('/api/unit-ping/run', runUnitPingNow);

  // VPN online status endpoint
  app.get('/api/vpn/online', getVpnOnlineStatus);

  // Meshtastic network endpoints (public)
  app.get('/api/meshtastic/health', checkMeshtasticHealth);
  app.get('/api/meshtastic/status', getMeshtasticStatus);
  app.get('/api/meshtastic/nodes', getMeshtasticNodes);
  app.get('/api/meshtastic/channels', getMeshtasticChannels);
  app.get('/api/meshtastic/nodes/:nodeId', getMeshtasticNode);
  app.get('/api/meshtastic/network/stats', getMeshtasticNetworkStats);
  app.post('/api/meshtastic/message', sendMeshtasticMessage);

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

  // Unit REST API proxy endpoints (public)
  app.get('/api/unit-rate-limits', getUnitRateLimits);
  app.get('/api/unit-rest-api-config', getUnitRestApiConfig);
  app.get('/api/unit-kit-pins', getKitPins);
  app.post('/api/unit-kit-pins', setKitPin);
  app.get('/api/unit-buoy-config', getBuoyConfig);
  app.put('/api/unit-buoy-config', updateBuoyConfig);
  app.put('/api/unit-auto-hostname', updateAutoHostname);
  app.get('/api/unit-kits-list', getUnitKitsList);
  app.get('/api/hardware/kit/:kit_type/components', getHardwareComponents);

  // Aggregator proxy endpoints (public)
  app.get('/api/aggregator/filters', getAggregatorFilters);
  app.get('/api/aggregator/preview', getAggregatorPreview);
  app.post('/api/aggregator/filters/toggle', toggleAggregatorField);

  // Aggregator alerts proxy endpoints (public)
  app.get('/api/aggregator/alerts/fields', getAlertFields);
  app.get('/api/aggregator/alerts', getAlerts);
  app.put('/api/aggregator/alerts', updateAlerts);
  app.post('/api/aggregator/alerts/toggle', toggleAlert);
  app.post('/api/aggregator/alerts/global-toggle', toggleGlobalAlerts);
  app.post('/api/aggregator/alerts/custom', createAlert);
  app.put('/api/aggregator/alerts/custom', updateAlert);
  app.delete('/api/aggregator/alerts/custom', deleteAlert);

  // Aggregator presets proxy endpoints (public)
  app.get('/api/aggregator/presets/fields', getPresetFields);
  app.get('/api/aggregator/presets/preview', getPresetPreview);
  app.post('/api/aggregator/presets/toggle', togglePresetField);
  app.post('/api/aggregator/presets/status_full/toggle', toggleFullStatusField);
  app.post('/api/aggregator/presets/sensor_summary/toggle', toggleSensorField);
  app.get('/api/aggregator/presets/encoding-comparison', getEncodingComparison);

  // Aggregator channel encoding endpoints (public)
  app.get('/api/aggregator/channel-encoding', getChannelEncoding);
  app.put('/api/aggregator/channel-encoding', updateChannelEncoding);

  // Message Scheduler proxy endpoints (public)
  app.use('/api', messageSchedulerRouter);

  // InfluxDB query endpoints (public for dashboard display)
  app.get('/api/influxdb/test', testInfluxDBConnection);
  app.get('/api/influxdb/dashboard', getDashboardData);
  app.get('/api/influxdb/units', listAllUnits);
  app.get('/api/influxdb/measurements', listAllMeasurements);
  app.get('/api/influxdb/units/health', getUnitsHealth);
  app.get('/api/influxdb/units/:unitId/messages', getUnitLatestMessages);
  app.get('/api/influxdb/units/:unitId/gps', getUnitGPS);
  app.get('/api/influxdb/units/:unitId/sensors', getUnitSensors);
  app.get('/api/influxdb/all-messages', getAllMessages);
  app.post('/api/influxdb/query', executeInfluxDBQuery);

  // Message Counter endpoints (public)
  app.post('/api/message-counter/update', receiveCounterUpdate);
  app.get('/api/message-counter/counts', getCounters);
  app.post('/api/message-counter/reset/:unitId', resetCounter);
  app.post('/api/message-counter/reset-all', resetAllCounters);
  app.post('/api/message-counter/setup-test-unit', setupTestUnit);

  // VPN endpoints
  app.get('/api/vpn/connected', getVpnConnectedUnits);

  // Unit Builder endpoints
  app.post('/api/unit-builder/init', initializeUnitBuilderDB);
  app.get('/api/unit-builder/categories', getCategories);
  app.get('/api/unit-builder/kits', getAllKits);
  app.get('/api/unit-builder/kits/category/:categoryId', getKitsByCategory);
  app.post('/api/unit-builder/validate', validateConfiguration);
  app.post('/api/unit-builder/configurations', saveConfiguration);
  app.get('/api/unit-builder/configurations', getConfigurations);
  app.get('/api/unit-builder/configurations/:configId', getConfiguration);
  app.delete('/api/unit-builder/configurations/:configId', deleteConfiguration);

  // Start background pinger
  startPinger();

  return app;
}
