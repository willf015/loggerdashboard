/**
 * Authentication utilities
 */

export interface LoginResponse {
  success: boolean;
  token: string;
  user: {
    id: string;
    username: string;
    email?: string;
    allowedUnits?: string[];
    role?: string;
    roles?: string[];
  };
}

/**
 * Attempt to login with username and password
 */
export async function attemptLogin(username: string, password: string): Promise<LoginResponse> {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ username, password }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Login failed' }));
    throw new Error(error.error || `Login failed: ${response.statusText}`);
  }

  return response.json();
}

/**
 * Attempt to register a new user
 */
export async function attemptRegister(
  username: string,
  password: string,
  email?: string,
  organization?: string,
  justification?: string
): Promise<LoginResponse> {
  const response = await fetch('/api/auth/register', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      username,
      password,
      email,
      organization,
      justification,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Registration failed' }));
    throw new Error(error.error || `Registration failed: ${response.statusText}`);
  }

  return response.json();
}
