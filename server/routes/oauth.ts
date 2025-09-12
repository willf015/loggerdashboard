import { Request, Response } from 'express';
import { OAuthService } from '../auth/oauth';
import type { OAuthAuthRequest, TokenInfo } from '@shared/auth';

/**
 * OAuth login endpoint - exchanges client credentials for access token
 */
export async function oauthLogin(req: Request, res: Response): Promise<void> {
  console.log('🔐 OAuth login request received:', {
    provider: req.body?.oauthProvider,
    clientId: req.body?.clientId ? `${req.body.clientId.substring(0, 8)}...` : 'missing',
    hasSecret: !!req.body?.clientSecret
  });

  try {
    const { oauthProvider, clientId, clientSecret }: OAuthAuthRequest = req.body;

    if (!clientId || !clientSecret) {
      console.error('❌ Missing OAuth credentials');
      res.status(400).json({
        success: false,
        error: 'Client ID and secret are required'
      });
      return;
    }

    // Get token endpoint for the provider
    const tokenEndpoint = getTokenEndpointForProvider(oauthProvider);
    console.log(`🔍 OAuth provider: ${oauthProvider}, token endpoint: ${tokenEndpoint}`);

    if (!tokenEndpoint) {
      console.error(`❌ No token endpoint configured for provider: ${oauthProvider}`);
      res.status(400).json({
        success: false,
        error: `Unsupported OAuth provider: ${oauthProvider}`
      });
      return;
    }

    // Create OAuth service for this request
    const oauthService = new OAuthService({
      clientId,
      clientSecret,
      tokenEndpoint,
      scope: process.env.OAUTH_SCOPE
    });

    console.log(`🔑 Attempting OAuth token request for client: ${clientId}`);

    // Try to get access token from configured OAuth server
    let tokenInfo = null;
    try {
      tokenInfo = await oauthService.getAccessToken();
    } catch (e) {
      console.warn('OAuth service getAccessToken error:', e);
      tokenInfo = null;
    }

    // If token couldn't be obtained from external OAuth server, allow a local credentials fallback
    if (!tokenInfo) {
      console.log('🔁 OAuth token not obtained from external provider, attempting local credentials fallback');
      try {
        const { validateUser } = await import('../auth/users');
        const { generateToken } = await import('../auth/middleware');
        const localUser = await validateUser(clientId, clientSecret);
        if (localUser) {
          const jwt = generateToken(localUser.id, localUser.username);
          const expiresAt = Date.now() + 24 * 60 * 60 * 1000;
          console.log(`✅ Local credentials fallback succeeded for user: ${localUser.username}`);
          const responseData = {
            success: true,
            token: jwt,
            tokenType: 'jwt',
            expiresAt,
            user: {
              id: localUser.id,
              username: localUser.username,
              email: localUser.email,
              allowedUnits: (localUser as any).allowedUnits || []
            }
          };
          res.setHeader('Content-Type', 'application/json');
          res.json(responseData);
          return;
        }
      } catch (err) {
        console.warn('Local credentials fallback error:', err);
      }

      console.error(`❌ OAuth token request failed for client: ${clientId}`);
      res.status(401).json({
        success: false,
        error: 'Failed to obtain access token'
      });
      return;
    }

    console.log(`✅ OAuth token obtained successfully for client: ${clientId}`);

    // Return the token info
    const responseData = {
      success: true,
      token: tokenInfo.token,
      tokenType: tokenInfo.tokenType,
      expiresAt: tokenInfo.expiresAt,
      user: {
        id: `oauth_${clientId}`,
        // Use clientId as username to allow mapping to admin role when clientId === 'tide'
        username: clientId,
        email: undefined
      }
    };

    console.log('📤 Sending OAuth success response');
    res.setHeader('Content-Type', 'application/json');
    res.json(responseData);

  } catch (error) {
    console.error('❌ OAuth login error:', error);
    const errorResponse = {
      success: false,
      error: 'Internal server error'
    };
    console.log('📤 Sending OAuth error response:', errorResponse);
    res.setHeader('Content-Type', 'application/json');
    res.status(500).json(errorResponse);
  }
}

/**
 * Get OAuth token info endpoint
 */
export async function getOAuthTokenInfo(req: Request, res: Response): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;

    if (!token) {
      res.status(401).json({ error: 'No token provided' });
      return;
    }

    // In a real implementation, you would validate the token with the OAuth server
    // For now, we'll return basic info
    res.json({
      success: true,
      tokenType: 'oauth',
      user: {
        id: 'oauth_user',
        username: 'OAuth User',
        email: undefined
      }
    });

  } catch (error) {
    console.error('Get OAuth token info error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Internal server error' 
    });
  }
}

/**
 * Get token endpoint URL for different OAuth providers
 */
function getTokenEndpointForProvider(provider: string): string | null {
  console.log(`🔧 Environment variables:`, {
    OAUTH_TOKEN_ENDPOINT: process.env.OAUTH_TOKEN_ENDPOINT,
    OAUTH_CLIENT_ID: process.env.OAUTH_CLIENT_ID,
    OAUTH_CLIENT_SECRET: process.env.OAUTH_CLIENT_SECRET ? '***' : 'missing',
    NODE_ENV: process.env.NODE_ENV
  });

  const endpoints: { [key: string]: string } = {
    'custom': process.env.OAUTH_TOKEN_ENDPOINT || '',
    'auth0': process.env.AUTH0_DOMAIN ? `${process.env.AUTH0_DOMAIN}/oauth/token` : '',
    'okta': process.env.OKTA_DOMAIN ? `${process.env.OKTA_DOMAIN}/oauth2/default/v1/token` : '',
    'azure': 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    'google': 'https://oauth2.googleapis.com/token'
  };

  const endpoint = endpoints[provider] || null;
  console.log(`🎯 Selected endpoint for '${provider}': ${endpoint}`);

  if (provider === 'custom' && !endpoint) {
    console.error('❌ No OAUTH_TOKEN_ENDPOINT configured for custom provider!');
  }

  return endpoint;
}

/**
 * Refresh OAuth token endpoint
 */
export async function refreshOAuthToken(req: Request, res: Response): Promise<void> {
  try {
    const { clientId, clientSecret, refreshToken } = req.body;

    if (!clientId || !clientSecret) {
      res.status(400).json({ 
        success: false, 
        error: 'Client credentials are required' 
      });
      return;
    }

    // Note: Client credentials flow doesn't use refresh tokens
    // This endpoint would be used for authorization code flow
    res.status(400).json({ 
      success: false, 
      error: 'Refresh tokens are not used in client credentials flow' 
    });

  } catch (error) {
    console.error('OAuth token refresh error:', error);
    res.status(500).json({ 
      success: false, 
      error: 'Internal server error' 
    });
  }
}
