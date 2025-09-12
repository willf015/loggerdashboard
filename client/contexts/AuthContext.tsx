import { useState, useEffect, createContext, useContext, ReactNode } from 'react';
import type { User, LoginRequest, RegisterRequest, MeResponse, OAuthAuthRequest } from '@shared/auth';

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  tokenType: 'jwt' | 'oauth' | null;
  login: (credentials: LoginRequest) => Promise<{ success: boolean; error?: string }>;
  oauthLogin: (credentials: OAuthAuthRequest) => Promise<{ success: boolean; error?: string }>;
  register: (credentials: RegisterRequest) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  checkAuth: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const TOKEN_KEY = 'auth_token';

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [tokenType, setTokenType] = useState<'jwt' | 'oauth' | null>(null);

  const isAuthenticated = !!user;

  const getToken = () => localStorage.getItem(TOKEN_KEY);
  const setToken = (token: string, type: 'jwt' | 'oauth' = 'jwt') => {
    localStorage.setItem(TOKEN_KEY, token);
    localStorage.setItem('token_type', type);
    setTokenType(type);
  };
  const removeToken = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem('token_type');
    setTokenType(null);
  };
  const getTokenType = (): 'jwt' | 'oauth' | null => {
    const type = localStorage.getItem('token_type');
    return type as 'jwt' | 'oauth' | null;
  };

  const checkAuth = async () => {
    const token = getToken();
    if (!token) {
      setIsLoading(false);
      return;
    }

    try {
      const response = await fetch('/api/auth/me', {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
      });

      if (response.ok) {
        const contentType = response.headers.get('content-type');
        if (contentType && contentType.includes('application/json')) {
          try {
            const data: MeResponse = await response.json();
            setUser(data.user);
            setTokenType(getTokenType() || 'jwt');
          } catch (parseError) {
            console.error('Failed to parse auth check response:', parseError);
            removeToken();
          }
        } else {
          console.error('Auth check response is not JSON');
          removeToken();
        }
      } else {
        removeToken();
      }
    } catch (error) {
      console.error('Auth check failed:', error);
      removeToken();
    } finally {
      setIsLoading(false);
    }
  };

  const login = async (credentials: LoginRequest): Promise<{ success: boolean; error?: string }> => {
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(credentials),
      });

      // Check if response body can be read as JSON
      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        return { success: false, error: `Server error: ${response.status} ${response.statusText}` };
      }

      let data;
      try {
        data = await response.json();
      } catch (parseError) {
        console.error('Failed to parse response as JSON:', parseError);
        return { success: false, error: 'Invalid server response' };
      }

      if (response.ok && data.success) {
        setToken(data.token, 'jwt');
        setUser(data.user);
        return { success: true };
      } else {
        return { success: false, error: data.error || 'Login failed' };
      }
    } catch (error) {
      console.error('Login error:', error);
      return { success: false, error: 'Network error' };
    }
  };

  const register = async (credentials: RegisterRequest): Promise<{ success: boolean; error?: string }> => {
    try {
      const response = await fetch('/api/auth/register', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(credentials),
      });

      // Check if response body can be read as JSON
      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        return { success: false, error: `Server error: ${response.status} ${response.statusText}` };
      }

      let data;
      try {
        data = await response.json();
      } catch (parseError) {
        console.error('Failed to parse response as JSON:', parseError);
        return { success: false, error: 'Invalid server response' };
      }

      if (response.ok && data.success) {
        setToken(data.token, 'jwt');
        setUser(data.user);
        return { success: true };
      } else {
        return { success: false, error: data.error || 'Registration failed' };
      }
    } catch (error) {
      console.error('Registration error:', error);
      return { success: false, error: 'Network error' };
    }
  };

  const logout = () => {
    removeToken();
    setUser(null);
    // Optional: call the logout endpoint
    fetch('/api/auth/logout', { method: 'POST' }).catch(() => {
      // Ignore errors on logout
    });
  };

  useEffect(() => {
    checkAuth();
  }, []);

  const oauthLogin = async (credentials: OAuthAuthRequest): Promise<{ success: boolean; error?: string }> => {
    console.log('🚀 Starting OAuth login request:', {
      provider: credentials.oauthProvider,
      clientId: credentials.clientId ? `${credentials.clientId.substring(0, 8)}...` : 'missing',
      hasSecret: !!credentials.clientSecret
    });

    try {
      const response = await fetch('/api/oauth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(credentials),
      });

      console.log('📡 OAuth response received:', {
        status: response.status,
        statusText: response.statusText,
        contentType: response.headers.get('content-type'),
        ok: response.ok
      });

      // Read response text from a clone to avoid "body stream already read" errors if something else consumed it
      let responseText: string;
      try {
        responseText = await response.clone().text();
      } catch (readError) {
        console.error('Failed to read OAuth response:', readError);
        return { success: false, error: 'Failed to read server response' };
      }

      // Check if response is JSON
      const contentType = response.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        console.error('OAuth response is not JSON:', response.status, response.statusText, responseText);
        return { success: false, error: `Server error: ${response.status} ${response.statusText}` };
      }

      // Parse JSON from the text we already read
      let data;
      try {
        data = JSON.parse(responseText);
      } catch (parseError) {
        console.error('Failed to parse OAuth response as JSON:', parseError, 'Response text:', responseText);
        return { success: false, error: 'Invalid server response' };
      }

      if (response.ok && data.success) {
        console.log('✅ OAuth login successful, setting token and user');
        setToken(data.token, 'oauth');
        setUser(data.user);
        return { success: true };
      } else {
        console.error('❌ OAuth login failed:', {
          responseOk: response.ok,
          dataSuccess: data.success,
          error: data.error,
          fullData: data
        });
        return { success: false, error: data.error || 'OAuth login failed' };
      }
    } catch (error) {
      console.error('OAuth login error:', error);
      return { success: false, error: 'Network error' };
    }
  };

  const value: AuthContextType = {
    user,
    isLoading,
    isAuthenticated,
    tokenType,
    login,
    oauthLogin,
    register,
    logout,
    checkAuth,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
