import "dotenv/config";
import express from "express";
import cors from "cors";
import { getExternalLogs, clearExternalLogs } from "./routes/external-logs";
import { getSystemConfig, updateSystemConfig } from "./routes/system-config";

export function createServer() {
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));


  // External logs proxy
  app.get("/api/external-logs", getExternalLogs);
  app.post("/api/external-logs/clear", clearExternalLogs);

  // System configuration proxy routes
  app.get("/api/system-config/:endpoint", getSystemConfig);
  app.post("/api/system-config/:endpoint", updateSystemConfig);


  return app;
}
