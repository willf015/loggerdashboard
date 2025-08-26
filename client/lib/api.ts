/**
 * Authenticated API utility functions
 * Provides centralized authenticated fetch functionality for all API calls
 */

// Get token from localStorage
const getAuthToken = (): string | null => {
  return localStorage.getItem('auth_token');
};

// Get token type from localStorage
export const getTokenType = (): 'jwt' | 'oauth' | null => {
  const type = localStorage.getItem('token_type');
  return type as 'jwt' | 'oauth' | null;
};

// Check if current token is OAuth
export const isOAuthToken = (): boolean => {
  return getTokenType() === 'oauth';
};

// Export getAuthToken for external use
export { getAuthToken };

// Authenticated fetch wrapper
export const authenticatedFetch = async (
  url: string,
  options: RequestInit = {}
): Promise<Response> => {
  const token = getAuthToken();

  if (!token) {
    throw new Error('No authentication token available');
  }

  const headers = {
    'Accept': 'application/json',
    'Content-Type': 'application/json',
    'Authorization': `Bearer ${token}`,
    ...options.headers,
  };

  const response = await fetch(url, {
    ...options,
    headers,
  });

  // If OAuth token is expired (401), log warning
  if (response.status === 401 && isOAuthToken()) {
    console.warn('OAuth token may be expired. Consider implementing token refresh.');
  }

  return response;
};

// Helper function for authenticated GET requests
export const authenticatedGet = async (url: string, options: RequestInit = {}): Promise<Response> => {
  return authenticatedFetch(url, {
    method: 'GET',
    ...options,
  });
};

// Helper function for authenticated POST requests
export const authenticatedPost = async (
  url: string,
  data?: any,
  options: RequestInit = {}
): Promise<Response> => {
  return authenticatedFetch(url, {
    method: 'POST',
    body: data ? JSON.stringify(data) : undefined,
    ...options,
  });
};

// Helper to handle common API response patterns
export const handleApiResponse = async <T>(response: Response): Promise<T> => {
  if (!response.ok) {
    let errorMessage = `HTTP ${response.status}: ${response.statusText}`;
    
    try {
      const errorData = await response.json();
      if (errorData.error) {
        errorMessage = errorData.error;
      }
    } catch {
      // Response might not be JSON
    }
    
    throw new Error(errorMessage);
  }

  return response.json();
};
