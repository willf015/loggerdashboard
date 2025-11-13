export interface User {
  id: string;
  username: string;
  email?: string;
  // Optional list of allowed unit IDs (permissions)
  allowedUnits?: string[];
  // Role for the user (admin, user, operator, etc.)
  role?: string;
  // List of roles if user has multiple
  roles?: string[];
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface RegisterRequest {
  username: string;
  password: string;
  email?: string;
}

export interface AuthResponse {
  success: boolean;
  token: string;
  user: User;
}

export interface AuthError {
  error: string;
}

export interface MeResponse {
  success: boolean;
  user: User;
}

// OAuth Types
export interface OAuthConfig {
  clientId: string;
  clientSecret: string;
  tokenEndpoint: string;
  scope?: string;
}

export interface OAuthTokenRequest {
  grant_type: 'client_credentials';
  client_id: string;
  client_secret: string;
  scope?: string;
}

export interface OAuthTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  scope?: string;
}

export interface OAuthAuthRequest {
  oauthProvider: string;
  clientId: string;
  clientSecret: string;
}

export interface TokenInfo {
  token: string;
  expiresAt: number;
  tokenType: 'oauth' | 'jwt';
}
