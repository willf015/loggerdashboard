import 'dotenv/config';
import crypto from 'crypto';

/**
 * OAuth Server Configuration
 * Supports different environments: development, staging, production
 */

const config = {
  // Server Configuration
  server: {
    port: process.env.PORT || 8090,
    environment: process.env.NODE_ENV || 'development',
    host: process.env.HOST || 'localhost'
  },

  // JWT Configuration
  jwt: {
    secret: process.env.JWT_SECRET || 'oauth-server-secret-change-in-production',
    issuer: process.env.JWT_ISSUER || 'your-oauth-server',
    audience: process.env.JWT_AUDIENCE || 'your-dashboard',
    algorithm: 'HS256'
  },

  // Token Configuration
  tokens: {
    accessTokenExpiresIn: parseInt(process.env.ACCESS_TOKEN_EXPIRES_IN) || 3600, // 1 hour
    refreshTokenExpiresIn: parseInt(process.env.REFRESH_TOKEN_EXPIRES_IN) || 2592000, // 30 days
    cleanupInterval: parseInt(process.env.TOKEN_CLEANUP_INTERVAL) || 3600000 // 1 hour
  },

  // CORS Configuration
  cors: {
    origin: process.env.CORS_ORIGIN || ['http://localhost:8080', 'http://localhost:8081'],
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
  },

  // Rate Limiting
  rateLimit: {
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW) || 900000, // 15 minutes
    max: parseInt(process.env.RATE_LIMIT_MAX) || 100, // 100 requests per window
    standardHeaders: true,
    legacyHeaders: false
  },

  // Logging
  logging: {
    level: process.env.LOG_LEVEL || 'info',
    format: process.env.LOG_FORMAT || 'combined'
  },

  // Database Configuration (for future use)
  database: {
    url: process.env.DATABASE_URL,
    type: process.env.DB_TYPE || 'memory', // memory, sqlite, postgres, mysql
    host: process.env.DB_HOST,
    port: process.env.DB_PORT,
    username: process.env.DB_USERNAME,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
  },

  // Default Clients
  defaultClients: [
    {
      clientId: process.env.DEFAULT_CLIENT_ID || 'tide',
      clientSecret: process.env.DEFAULT_CLIENT_SECRET || 'tide-secret-2025',
      name: process.env.DEFAULT_CLIENT_NAME || 'TIDE Dashboard',
      scopes: (process.env.DEFAULT_CLIENT_SCOPES || 'read,write,admin').split(','),
      metadata: {
        description: 'Default client for your application',
        createdBy: 'system'
      }
    },
    {
      clientId: 'demo',
      clientSecret: 'demo-secret-2025',
      name: 'Demo Client',
      scopes: ['read', 'write', 'admin'],
      metadata: {
        description: 'Demo client with extended token expiry',
        createdBy: 'system',
        tokenExpiresInSec: 14400
      }
    }
  ],

  // OAuth Scopes
  scopes: {
    available: ['read', 'write', 'admin', 'profile', 'email'],
    default: ['read'],
    descriptions: {
      read: 'Read access to resources',
      write: 'Write access to resources',
      admin: 'Administrative access',
      profile: 'Access to user profile information',
      email: 'Access to user email address'
    }
  },

  // Security Settings
  security: {
    bcryptRounds: parseInt(process.env.BCRYPT_ROUNDS) || 12,
    requireHttps: process.env.REQUIRE_HTTPS === 'true',
    cookieSecret: process.env.COOKIE_SECRET || generateSecureSecret()
  },

  // Cloud Deployment Settings
  cloud: {
    provider: process.env.CLOUD_PROVIDER, // aws, gcp, azure, netlify, vercel
    baseUrl: process.env.BASE_URL, // https://your-oauth-server.com
    healthCheckPath: process.env.HEALTH_CHECK_PATH || '/health',
    metricsEnabled: process.env.METRICS_ENABLED === 'true'
  }
};

/**
 * Generate a secure random secret
 */
function generateSecureSecret() {
  return crypto.randomBytes(32).toString('hex');
}

/**
 * Validate configuration
 */
function validateConfig() {
  const required = ['jwt.secret'];
  const errors = [];

  required.forEach(path => {
    const value = getNestedValue(config, path);
    if (!value || (typeof value === 'string' && value.includes('change-in-production'))) {
      errors.push(`Configuration missing or using default value: ${path}`);
    }
  });

  if (config.server.environment === 'production') {
    if (config.jwt.secret.includes('change-in-production')) {
      errors.push('JWT_SECRET must be changed for production');
    }
    if (!config.cloud.baseUrl) {
      errors.push('BASE_URL is required for production deployment');
    }
  }

  return errors;
}

/**
 * Get nested object value by path
 */
function getNestedValue(obj, path) {
  return path.split('.').reduce((current, key) => current && current[key], obj);
}

/**
 * Get environment-specific configuration
 */
export function getConfig() {
  const errors = validateConfig();
  
  if (errors.length > 0 && config.server.environment === 'production') {
    throw new Error(`Configuration errors:\n${errors.join('\n')}`);
  }
  
  if (errors.length > 0) {
    console.warn('Configuration warnings:', errors);
  }

  return config;
}

export default config;
