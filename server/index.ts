import "dotenv/config";
import express from "express";
import cors from "cors";
import { handleDemo } from "./routes/demo";
import { getLogs, getLogById, createLog, updateLog, deleteLog } from "./routes/logs";
import { getExternalLogs, clearExternalLogs } from "./routes/external-logs";
import { getSystemConfig, updateSystemConfig } from "./routes/system-config";

export function createServer() {
  const app = express();

  // Middleware
  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  // Example API routes
  app.get("/api/ping", (_req, res) => {
    const ping = process.env.PING_MESSAGE ?? "ping";
    res.json({ message: ping });
  });

  app.get("/api/demo", handleDemo);

  // External logs proxy
  app.get("/api/external-logs", getExternalLogs);
  app.post("/api/external-logs/clear", clearExternalLogs);

  // System configuration proxy routes
  app.get("/api/system-config/:endpoint", getSystemConfig);
  app.post("/api/system-config/:endpoint", updateSystemConfig);

  // Logs API routes
  app.get("/api/logs", getLogs);
  app.get("/api/logs/:id", getLogById);
  app.post("/api/logs", createLog);
  app.put("/api/logs/:id", updateLog);
  app.delete("/api/logs/:id", deleteLog);

  return app;
}
