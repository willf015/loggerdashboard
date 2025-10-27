#!/usr/bin/env node

import fs from "fs";
import path from "path";
import { execSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const certDir = path.join(__dirname, "..", "certs");
const certPath = path.join(certDir, "server.crt");
const keyPath = path.join(certDir, "server.key");

// Create certs directory if it doesn't exist
if (!fs.existsSync(certDir)) {
  fs.mkdirSync(certDir, { recursive: true });
  console.log(`📁 Created directory: ${certDir}`);
}

// Check if certificates already exist
if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
  console.log("✅ SSL certificates already exist:");
  console.log(`   Certificate: ${certPath}`);
  console.log(`   Private Key: ${keyPath}`);
  process.exit(0);
}

try {
  console.log("🔐 Generating self-signed SSL certificate...");
  console.log(`   Certificate will be valid for 365 days`);

  // Generate self-signed certificate using OpenSSL
  const command = `openssl req -x509 -newkey rsa:2048 -keyout "${keyPath}" -out "${certPath}" -days 365 -nodes -subj "/C=US/ST=State/L=City/O=Organization/CN=localhost"`;

  execSync(command, { stdio: "inherit" });

  console.log("\n✅ SSL certificates generated successfully!");
  console.log(`   Certificate: ${certPath}`);
  console.log(`   Private Key: ${keyPath}`);
  console.log(
    "\n📝 To use these certificates, set environment variables:"
  );
  console.log(`   export SSL_CERT_PATH="${certPath}"`);
  console.log(`   export SSL_KEY_PATH="${keyPath}"`);
  console.log("\n📝 Or copy them to system paths:");
  console.log(`   sudo mkdir -p /etc/ssl/certs /etc/ssl/private`);
  console.log(`   sudo cp "${certPath}" /etc/ssl/certs/server.crt`);
  console.log(`   sudo cp "${keyPath}" /etc/ssl/private/server.key`);
  console.log(`   sudo chmod 600 /etc/ssl/private/server.key`);
} catch (error) {
  console.error("❌ Failed to generate SSL certificates:");
  console.error(
    "   Make sure OpenSSL is installed on your system (apt-get install openssl or brew install openssl)"
  );
  process.exit(1);
}
