import jwt from 'jsonwebtoken';
import { v4 as uuidv4 } from 'uuid';
import { logger } from '../utils/logger.js';

// In-memory token storage (use Redis or database in production)
const tokens = new Map();

export class TokenService {
  // Generate access token
  static generateAccessToken(client, scopes = []) {
    const nowSec = Math.floor(Date.now() / 1000);
    const metaExpiry = client && client.metadata && typeof client.metadata.tokenExpiresInSec === 'number'
      ? client.metadata.tokenExpiresInSec
      : null;
    const envExpiry = parseInt(process.env.ACCESS_TOKEN_EXPIRES_IN || '3600');
    const expiresInSec = Number.isFinite(metaExpiry) && metaExpiry > 0 ? metaExpiry : envExpiry;

    const payload = {
      sub: client.clientId,
      client_id: client.clientId,
      client_name: client.name,
      scope: scopes.join(' '),
      aud: process.env.JWT_AUDIENCE || 'tide-dashboard',
      iss: process.env.JWT_ISSUER || 'tide-oauth-server',
      iat: nowSec,
      exp: nowSec + expiresInSec,
      jti: uuidv4()
    };

    const token = jwt.sign(payload, process.env.JWT_SECRET, {
      algorithm: 'HS256'
    });

    // Store token metadata
    const tokenInfo = {
      jti: payload.jti,
      clientId: client.clientId,
      scopes,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(payload.exp * 1000).toISOString(),
      isActive: true,
      tokenType: 'access_token'
    };

    tokens.set(payload.jti, tokenInfo);

    logger.info(`Generated access token for client: ${client.clientId}`);

    return {
      access_token: token,
      token_type: 'Bearer',
      expires_in: expiresInSec,
      scope: scopes.join(' '),
      jti: payload.jti
    };
  }

  // Verify and decode token
  static verifyToken(token) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const tokenInfo = tokens.get(decoded.jti);

      if (!tokenInfo || !tokenInfo.isActive) {
        return null;
      }

      return {
        valid: true,
        decoded,
        tokenInfo
      };
    } catch (error) {
      logger.warn(`Token verification failed: ${error.message}`);
      return {
        valid: false,
        error: error.message
      };
    }
  }

  // Introspect token (RFC 7662)
  static introspectToken(token) {
    const result = this.verifyToken(token);
    
    if (!result.valid) {
      return {
        active: false
      };
    }

    const { decoded, tokenInfo } = result;

    return {
      active: true,
      client_id: decoded.client_id,
      scope: decoded.scope,
      exp: decoded.exp,
      iat: decoded.iat,
      sub: decoded.sub,
      aud: decoded.aud,
      iss: decoded.iss,
      jti: decoded.jti,
      token_type: 'Bearer'
    };
  }

  // Revoke token
  static revokeToken(jti) {
    const tokenInfo = tokens.get(jti);
    if (tokenInfo) {
      tokenInfo.isActive = false;
      logger.info(`Revoked token: ${jti}`);
      return true;
    }
    return false;
  }

  // Clean up expired tokens
  static cleanupExpiredTokens() {
    const now = Date.now();
    let cleaned = 0;

    for (const [jti, tokenInfo] of tokens.entries()) {
      const expiresAt = new Date(tokenInfo.expiresAt).getTime();
      if (expiresAt < now) {
        tokens.delete(jti);
        cleaned++;
      }
    }

    if (cleaned > 0) {
      logger.info(`Cleaned up ${cleaned} expired tokens`);
    }

    return cleaned;
  }

  // Get token statistics
  static getTokenStats() {
    const now = Date.now();
    let active = 0;
    let expired = 0;

    for (const tokenInfo of tokens.values()) {
      const expiresAt = new Date(tokenInfo.expiresAt).getTime();
      if (tokenInfo.isActive && expiresAt > now) {
        active++;
      } else {
        expired++;
      }
    }

    return {
      total: tokens.size,
      active,
      expired
    };
  }

  // List all tokens for a client
  static getClientTokens(clientId) {
    const clientTokens = [];
    
    for (const tokenInfo of tokens.values()) {
      if (tokenInfo.clientId === clientId) {
        clientTokens.push({
          jti: tokenInfo.jti,
          scopes: tokenInfo.scopes,
          createdAt: tokenInfo.createdAt,
          expiresAt: tokenInfo.expiresAt,
          isActive: tokenInfo.isActive
        });
      }
    }

    return clientTokens;
  }
}

// Cleanup expired tokens every 5 minutes
setInterval(() => {
  TokenService.cleanupExpiredTokens();
}, 5 * 60 * 1000);
