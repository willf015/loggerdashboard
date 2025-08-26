import "dotenv/config";
import express from "express";
import cors from "cors";
import { getExternalLogs, clearExternalLogs, checkExternalServerHealth } from "./routes/external-logs";
import { getSystemConfig, updateSystemConfig } from "./routes/system-config";
import { getUnitConnection, updateUnitConnection, testUnitConnection } from "./routes/unit-connection";
import { checkEmailAlerts, testEmailAlert } from "./routes/email-alerts";

export function createServer() {
  console.log("🚀 Creating Express server...");
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Add logging middleware
  app.use((req, res, next) => {
    console.log(`📊 ${req.method} ${req.url} - ${new Date().toISOString()}`);
    next();
  });


  // External logs proxy
  app.get("/api/external-logs", getExternalLogs);
  app.post("/api/external-logs/clear", clearExternalLogs);
  app.get("/api/external-logs/health", checkExternalServerHealth);

  // System configuration proxy routes
  app.get("/api/system-config/:endpoint", getSystemConfig);
  app.post("/api/system-config/:endpoint", updateSystemConfig);

  // Unit connection management
  app.get("/api/unit-connection", getUnitConnection);
  app.post("/api/unit-connection", updateUnitConnection);
  app.post("/api/unit-connection/test", testUnitConnection);

  // Email alert management
  app.get("/api/email-alerts/check", checkEmailAlerts);
  app.post("/api/email-alerts/test", testEmailAlert);

  return app;
}
