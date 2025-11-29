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

// Create a Response-like fallback object for error handling
const createErrorResponse = (status: number, statusText: string, message: string): Response => {
  const responseInit: ResponseInit = { status, statusText };
  const body = JSON.stringify({ error: message });

  // Try to create a real Response object if possible
  try {
    return new Response(body, {
      status,
      statusText,
      headers: { 'Content-Type': 'application/json', 'X-Network-Error': 'true' }
    });
  } catch {
    // Fallback for environments where Response constructor might not work
    return {
      ok: status >= 200 && status < 300,
      status,
      statusText,
      headers: new Headers({ 'Content-Type': 'application/json', 'X-Network-Error': 'true' }),
      async json() { return { error: message }; },
      async text() { return body; },
      async blob() { return new Blob([body], { type: 'application/json' }); },
      async arrayBuffer() { return new TextEncoder().encode(body).buffer; },
      clone() { return this; },
    } as unknown as Response;
  }
};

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
  }
  // Keycloak authentication removed - proceed without auth header

  try {
    const response = await fetch(url, {
      // ensure headers and signal are preserved
      ...options,
      headers,
      credentials: 'same-origin',
    });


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

    // Suppress logging for AbortError and network errors during reload - these are expected
    if (!silent && !(aborted)) {
      console.debug('authenticatedFetch network error for', url, message, err);
    }

    // If this was an intentional abort (e.g., race winner), and we're in silent mode, skip fallback entirely
    if (silent && aborted) {
      return createErrorResponse(0, message, message);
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
    return createErrorResponse(0, message, message);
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

// Helper function for authenticated PUT requests
export const authenticatedPut = async (
  url: string,
  data?: any,
  options: RequestInit = {}
): Promise<Response> => {
  return authenticatedFetch(url, {
    method: 'PUT',
    body: data ? JSON.stringify(data) : undefined,
    ...options,
  });
};

// Helper function for authenticated DELETE requests
export const authenticatedDelete = async (
  url: string,
  options: RequestInit = {}
): Promise<Response> => {
  return authenticatedFetch(url, {
    method: 'DELETE',
    ...options,
  });
};

// Helper to handle common API response patterns
export const handleApiResponse = async <T>(response: Response): Promise<T> => {
  // Handle error responses (status 0 indicates network error from createErrorResponse)
  if (response.status === 0) {
    const errorMsg = response.statusText || 'Network error';
    throw new Error(errorMsg);
  }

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

  try {
    return response.json();
  } catch (err) {
    throw new Error(`Failed to parse response: ${err instanceof Error ? err.message : String(err)}`);
  }
};

/**
 * Message Scheduler API helpers
 * Provides methods to interact with message scheduler endpoints
 */
export const messageSchedulerAPI = {
  // Aggregator Config
  getAggregatorConfig: async (ip: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/aggregator-config?ip=${ip}${portStr}`);
  },

  setAggregatorConfig: async (ip: string, config: any, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedPost(`/api/aggregator-config?ip=${ip}${portStr}`, config);
  },

  // Communication Devices
  getAllComms: async (ip: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/comms?ip=${ip}${portStr}`);
  },

  getCommsRegistry: async (ip: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/comms/registry?ip=${ip}${portStr}`);
  },

  getCommsAvailable: async (ip: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/comms/available?ip=${ip}${portStr}`);
  },

  getCommConfig: async (ip: string, deviceName: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/comms/${deviceName}?ip=${ip}${portStr}`);
  },

  updateCommConfig: async (ip: string, deviceName: string, config: any, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedPut(`/api/comms/${deviceName}?ip=${ip}${portStr}`, config);
  },

  getCommDeviceConfig: async (ip: string, deviceName: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/comms/${deviceName}/config?ip=${ip}${portStr}`);
  },

  updateCommDeviceConfig: async (ip: string, deviceName: string, config: any, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedPut(`/api/comms/${deviceName}/config?ip=${ip}${portStr}`, config);
  },

  getCommDeviceStatus: async (ip: string, deviceName: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/comms/${deviceName}/status?ip=${ip}${portStr}`);
  },

  // LTE Connection Test
  testLTEConnection: async (ip: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedPost(`/api/comms/lte/test-connection?ip=${ip}${portStr}`, {});
  },

  // Gateway Channels
  getGatewayChannels: async (ip: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/gateway/channels?ip=${ip}${portStr}`);
  },

  addGatewayChannel: async (ip: string, channelName: string, routing: any, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedPost(`/api/gateway/channels?channel_name=${encodeURIComponent(channelName)}&ip=${ip}${portStr}`, routing);
  },

  updateGatewayChannel: async (ip: string, channelName: string, routing: any, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedPut(`/api/gateway/channels/${encodeURIComponent(channelName)}?ip=${ip}${portStr}`, routing);
  },

  deleteGatewayChannel: async (ip: string, channelName: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedDelete(`/api/gateway/channels/${encodeURIComponent(channelName)}?ip=${ip}${portStr}`);
  },

  // Channel Rules
  getChannelRules: async (ip: string, channelName: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/gateway/channels/${encodeURIComponent(channelName)}/rules?ip=${ip}${portStr}`);
  },

  getChannelRule: async (ip: string, channelName: string, ruleId: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/gateway/channels/${encodeURIComponent(channelName)}/rules/${encodeURIComponent(ruleId)}?ip=${ip}${portStr}`);
  },

  createChannelRule: async (ip: string, channelName: string, rule: any, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedPost(`/api/gateway/channels/${encodeURIComponent(channelName)}/rules?ip=${ip}${portStr}`, rule);
  },

  updateChannelRule: async (ip: string, channelName: string, ruleId: string, rule: any, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedPut(`/api/gateway/channels/${encodeURIComponent(channelName)}/rules/${encodeURIComponent(ruleId)}?ip=${ip}${portStr}`, rule);
  },

  deleteChannelRule: async (ip: string, channelName: string, ruleId: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedDelete(`/api/gateway/channels/${encodeURIComponent(channelName)}/rules/${encodeURIComponent(ruleId)}?ip=${ip}${portStr}`);
  },

  toggleChannelRule: async (ip: string, channelName: string, ruleId: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedFetch(`/api/gateway/channels/${encodeURIComponent(channelName)}/rules/${encodeURIComponent(ruleId)}/toggle?ip=${ip}${portStr}`, {
      method: 'PATCH',
    });
  },

  reorderChannelRules: async (ip: string, channelName: string, ruleOrder: { rule_order: string[] }, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedPut(`/api/gateway/channels/${encodeURIComponent(channelName)}/rules/reorder?ip=${ip}${portStr}`, ruleOrder);
  },

  // Gateway Buffers
  getGatewayBuffers: async (ip: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/gateway/buffers?ip=${ip}${portStr}`);
  },

  getChannelBufferDetail: async (ip: string, channel: string, ruleId: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/gateway/buffers/${encodeURIComponent(channel)}/${encodeURIComponent(ruleId)}?ip=${ip}${portStr}`);
  },

  getAggregateBufferDetail: async (ip: string, ruleId: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/gateway/buffers/aggregate/${encodeURIComponent(ruleId)}?ip=${ip}${portStr}`);
  },

  getBuffersSchedule: async (ip: string, hours?: number, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    const hoursStr = hours ? `&hours=${hours}` : '';
    return authenticatedGet(`/api/gateway/buffers/schedule?ip=${ip}${portStr}${hoursStr}`);
  },

  // Buffer Configuration
  getBufferConfig: async (ip: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/buffer/config?ip=${ip}${portStr}`);
  },

  updateBufferConfig: async (ip: string, config: any, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedPut(`/api/buffer/config?ip=${ip}${portStr}`, config);
  },

  getBufferStatus: async (ip: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/buffer/status?ip=${ip}${portStr}`);
  },

  getBufferMessages: async (ip: string, limit?: number, transmitted?: boolean, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    const limitStr = limit ? `&limit=${limit}` : '';
    const transmittedStr = transmitted !== undefined ? `&transmitted=${transmitted}` : '';
    return authenticatedGet(`/api/buffer/messages?ip=${ip}${portStr}${limitStr}${transmittedStr}`);
  },

  // Pico Configuration
  getPicoConfig: async (ip: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/pico/config?ip=${ip}${portStr}`);
  },

  updatePicoConfig: async (ip: string, config: any, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedPut(`/api/pico/config?ip=${ip}${portStr}`, config);
  },

  getPicoSensors: async (ip: string, port?: number) => {
    const portStr = port ? `&port=${port}` : '';
    return authenticatedGet(`/api/pico/sensors?ip=${ip}${portStr}`);
  },
};
