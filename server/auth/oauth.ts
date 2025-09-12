import type { OAuthConfig, OAuthTokenRequest, OAuthTokenResponse, TokenInfo } from '@shared/auth';

interface OAuthTokenStore {
  [clientId: string]: {
    accessToken: string;
    expiresAt: number;
    tokenType: string;
    scope?: string;
  };
}

// In-memory token store (in production, use Redis or database)
const tokenStore: OAuthTokenStore = {};

export class OAuthService {
  private config: OAuthConfig;

  constructor(config: OAuthConfig) {
    this.config = config;
  }

  /**
   * Exchange client credentials for an access token
   */
  async getAccessToken(): Promise<TokenInfo | null> {
    try {
      // Check if we have a valid cached token
      const cached = tokenStore[this.config.clientId];
      if (cached && cached.expiresAt > Date.now()) {
        console.log(`♻️  Using cached OAuth token for client: ${this.config.clientId}`);
        return {
          token: cached.accessToken,
          expiresAt: cached.expiresAt,
          tokenType: 'oauth'
        };
      }

      // Test OAuth server connectivity first
      console.log(`🔗 Testing connectivity to OAuth server at: ${this.config.tokenEndpoint}`);
      try {
        const healthUrl = this.config.tokenEndpoint.replace('/oauth/token', '/health');
        console.log(`🏥 Health check URL: ${healthUrl}`);

        const healthCheck = await fetch(healthUrl, {
          method: 'GET',
          signal: AbortSignal.timeout ? AbortSignal.timeout(5000) : undefined
        });

        console.log(`🏥 OAuth server health check: ${healthCheck.status} ${healthCheck.statusText}`);

        if (healthCheck.ok) {
          const healthData = await healthCheck.text();
          console.log(`🏥 Health response: ${healthData}`);
        }
      } catch (healthError) {
        console.error('🚨 OAuth server connectivity test failed:', {
          error: healthError.message,
          tokenEndpoint: this.config.tokenEndpoint,
          clientId: this.config.clientId
        });
      }

      // Request new token (only include scope if configured)
      const tokenRequest: OAuthTokenRequest = {
        grant_type: 'client_credentials',
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret
      };

      // Only add scope if it's explicitly configured and not empty
      if (this.config.scope && this.config.scope.trim()) {
        tokenRequest.scope = this.config.scope;
        console.log(`🎯 Including OAuth scope: ${this.config.scope}`);
      } else {
        console.log(`🎯 Using default OAuth scope (no scope specified)`);
      }

      console.log(`🌐 Making OAuth request to: ${this.config.tokenEndpoint}`);
      console.log(`📋 Request payload:`, tokenRequest);

      const response = await fetch(this.config.tokenEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json',
        },
        body: new URLSearchParams(tokenRequest as any).toString(),
      });

      console.log(`📡 OAuth server response status: ${response.status} ${response.statusText}`);

      // Read response body once, regardless of success or failure
      let responseText = '';
      try {
        responseText = await response.text();
      } catch (e) {
        console.error('Failed to read OAuth response body:', e);
        return null;
      }

      if (!response.ok) {
        console.error('OAuth token request failed:', response.status, response.statusText, responseText);
        return null;
      }

      // Parse the response text as JSON
      let tokenResponse: OAuthTokenResponse;
      try {
        tokenResponse = JSON.parse(responseText);
      } catch (parseError) {
        console.error('Failed to parse OAuth token response as JSON:', parseError, 'Response:', responseText);
        return null;
      }

      // Calculate expiration time (subtract 60 seconds for safety)
      const expiresAt = Date.now() + ((tokenResponse.expires_in - 60) * 1000);

      // Cache the token
      tokenStore[this.config.clientId] = {
        accessToken: tokenResponse.access_token,
        expiresAt,
        tokenType: tokenResponse.token_type,
        scope: tokenResponse.scope
      };

      return {
        token: tokenResponse.access_token,
        expiresAt,
        tokenType: 'oauth'
      };

    } catch (error) {
      console.error('Error getting OAuth access token:', error);
      return null;
    }
  }

  /**
   * Validate an OAuth token by making a request to the resource server
   */
  async validateToken(token: string): Promise<string | null> {
    try {
      // This would typically involve making a request to the OAuth server's introspection endpoint
      // or validating the token format if it's a JWT
      // For now, we'll search cached tokens for a match (supports tokens obtained for different clients)
      for (const key of Object.keys(tokenStore)) {
        const cached = tokenStore[key];
        if (cached && cached.accessToken === token && cached.expiresAt > Date.now()) {
          // Return the clientId associated with this token
          return key;
        }
      }
      return null;
    } catch (error) {
      console.error('Error validating OAuth token:', error);
      return null;
    }
  }

  /**
   * Clear cached token for this client
   */
  clearToken(): void {
    delete tokenStore[this.config.clientId];
  }
}

// Default OAuth configuration from environment variables
export function createOAuthService(): OAuthService | null {
  const clientId = process.env.OAUTH_CLIENT_ID;
  const clientSecret = process.env.OAUTH_CLIENT_SECRET;
  const tokenEndpoint = process.env.OAUTH_TOKEN_ENDPOINT;

  if (!clientId || !clientSecret || !tokenEndpoint) {
    console.warn('OAuth configuration missing. Set OAUTH_CLIENT_ID, OAUTH_CLIENT_SECRET, and OAUTH_TOKEN_ENDPOINT environment variables.');
    return null;
  }

  const config: OAuthConfig = {
    clientId,
    clientSecret,
    tokenEndpoint,
    scope: process.env.OAUTH_SCOPE
  };

  return new OAuthService(config);
}

// Helper to validate token against the in-memory token store (works even if oauthService isn't configured)
export function validateTokenStandalone(token: string): string | null {
  try {
    for (const key of Object.keys(tokenStore)) {
      const cached = tokenStore[key];
      if (cached && cached.accessToken === token && cached.expiresAt > Date.now()) {
        return key;
      }
    }
    return null;
  } catch (error) {
    console.error('Error validating token standalone:', error);
    return null;
  }
}

// Global OAuth service instance
export const oauthService = createOAuthService();
