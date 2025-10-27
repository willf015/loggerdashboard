import path from "path";
import https from "https";
import http from "http";
import fs from "fs";
import { createServer } from "./index";
import * as express from "express";

const app = createServer();
const port = process.env.PORT || 3000;

// In production, serve the built SPA files
const __dirname = import.meta.dirname;
const distPath = path.join(__dirname, "../spa");

// Serve static files
app.use(express.static(distPath));

// Handle React Router - serve index.html for all non-API routes
app.get(/./, (req, res) => {
  // Don't serve index.html for API routes
  if (req.path.startsWith("/api/") || req.path.startsWith("/health")) {
    return res.status(404).json({ error: "API endpoint not found" });
  }

  res.sendFile(path.join(distPath, "index.html"));
});

// Load SSL configuration
const certPath = process.env.SSL_CERT_PATH || "/etc/ssl/certs/server.crt";
const keyPath = process.env.SSL_KEY_PATH || "/etc/ssl/private/server.key";

const certExists = fs.existsSync(certPath);
const keyExists = fs.existsSync(keyPath);

let sslConfig: { enabled: boolean; cert: string; key: string };

if (certExists && keyExists) {
  try {
    const cert = fs.readFileSync(certPath, "utf-8");
    const key = fs.readFileSync(keyPath, "utf-8");
    sslConfig = { enabled: true, cert, key };
    console.log("✅ SSL certificates loaded successfully");
  } catch (error) {
    console.warn("⚠️ Failed to read SSL certificates:", error);
    sslConfig = { enabled: false, cert: "", key: "" };
  }
} else {
  console.log(
    "ℹ️ SSL certificates not found. HTTPS is disabled. To enable:"
  );
  console.log(
    "   1. Generate self-signed certificates: npm run generate-ssl-cert"
  );
  console.log(
    "   2. Or set SSL_CERT_PATH and SSL_KEY_PATH environment variables"
  );
  sslConfig = { enabled: false, cert: "", key: "" };
}

// Create and start the appropriate server
if (sslConfig.enabled) {
  const httpsServer = https.createServer(
    { key: sslConfig.key, cert: sslConfig.cert },
    app
  );

  httpsServer.listen(port, () => {
    console.log(`🔒 Secure HTTPS server running on port ${port}`);
    console.log(`📱 Frontend: https://localhost:${port}`);
    console.log(`🔧 API: https://localhost:${port}/api`);
  });
} else {
  const httpServer = http.createServer(app);

  httpServer.listen(port, () => {
    console.log(`🚀 HTTP server running on port ${port}`);
    console.log(`📱 Frontend: http://localhost:${port}`);
    console.log(`🔧 API: http://localhost:${port}/api`);
  });
}

// Graceful shutdown
process.on("SIGTERM", () => {
  console.log("🛑 Received SIGTERM, shutting down gracefully");
  process.exit(0);
});

process.on("SIGINT", () => {
  console.log("🛑 Received SIGINT, shutting down gracefully");
  process.exit(0);
});
