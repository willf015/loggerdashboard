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

  // Build headers from options.headers (which may be HeadersInit)
  const incomingHeaders = options.headers || {};
  const silent = typeof incomingHeaders === 'object' && (incomingHeaders as any)['X-Silent'] === '1';
  // Build headers excluding X-Silent control header
  const headers: Record<string, string> = {
    'Accept': 'application/json',
    'Content-Type': 'application/json',
    ...(typeof incomingHeaders === 'object'
      ? Object.fromEntries(Object.entries(incomingHeaders as Record<string, string>).filter(([k]) => k !== 'X-Silent'))
      : {}),
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  } else {
    // If there's no token, proceed without Authorization header but warn
    console.warn('No authentication token available — proceeding without Authorization header');
  }

  try {
    const response = await fetch(url, {
      // ensure headers and signal are preserved
      ...options,
      headers,
      credentials: 'same-origin',
    });

    // If OAuth token is expired (401), log warning
    if (response.status === 401 && isOAuthToken()) {
      console.warn('OAuth token may be expired. Consider implementing token refresh.');
    }

    return response;
  } catch (err) {
    // Normalize network/fetch errors to a readable Error and attempt a fallback for relative URLs
    let message = '';
    const aborted = err instanceof DOMException && err.name === 'AbortError';
    if (aborted) {
      message = 'Request aborted';
    } else if (err instanceof Error) {
      message = `${err.name}: ${err.message}`;
    } else {
      message = String(err);
    }

    if (!silent) {
      console.error('authenticatedFetch network error for', url, message, err);
    }

    // If this was an intentional abort (e.g., race winner), and we're in silent mode, skip fallback entirely
    if (silent && aborted) {
      return {
        ok: false,
        status: 0,
        statusText: message,
        headers: new Headers({ 'Content-Type': 'application/json', 'X-Network-Error': 'true' }),
        async json() { return { error: message }; },
        async text() { return JSON.stringify({ error: message }); }
      } as unknown as Response;
    }

    // If this looks like a relative path, attempt a fallback using window.location.origin
    if (typeof window !== 'undefined' && typeof url === 'string' && url.startsWith('/')) {
      try {
        const absolute = window.location.origin + url;
        if (!silent) console.warn('authenticatedFetch: retrying with absolute URL', absolute);
        const response2 = await fetch(absolute, {
          ...options,
          headers,
          credentials: 'same-origin',
        });
        if (response2) return response2;
      } catch (err2) {
        if (!silent) console.error('authenticatedFetch fallback failed for', url, err2);
      }
    }

    // Return a Response-like object indicating network failure (ok: false, status 0)
    return {
      ok: false,
      status: 0,
      statusText: message,
      headers: new Headers({ 'Content-Type': 'application/json', 'X-Network-Error': 'true' }),
      async json() {
        return { error: message };
      },
      async text() {
        return JSON.stringify({ error: message });
      }
    } as unknown as Response;
  }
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
