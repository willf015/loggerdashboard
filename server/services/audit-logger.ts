/**
 * Audit Logger Service
 * Logs all authentication and authorization events for IL2 compliance
 * Tracks user actions, security events, and system changes
 */

import { Request } from 'express';

export interface AuditLogEntry {
  event_type: string;
  user_id?: string;
  keycloak_sub?: string;
  username?: string;
  email?: string;
  ip_address?: string;
  user_agent?: string;
  status: 'SUCCESS' | 'FAILURE' | 'UNAUTHORIZED';
  status_code?: string;
  resource_type?: string;
  resource_id?: string;
  resource_name?: string;
  action: string;
  changes?: Record<string, unknown>;
  old_value?: Record<string, unknown>;
  new_value?: Record<string, unknown>;
  failure_reason?: string;
}

class AuditLogger {
  private dbPool: any; // PostgreSQL pool

  constructor(dbPool?: any) {
    this.dbPool = dbPool;
  }

  /**
   * Set the database pool for logging
   */
  setDbPool(pool: any): void {
    this.dbPool = pool;
  }

  /**
   * Extract IP address from request
   */
  private getIpAddress(req: Request): string {
    return (
      (req.headers['x-forwarded-for'] as string)?.split(',')[0].trim() ||
      req.socket.remoteAddress ||
      'unknown'
    );
  }

  /**
   * Extract user agent from request
   */
  private getUserAgent(req: Request): string {
    return (req.headers['user-agent'] as string) || 'unknown';
  }

  /**
   * Log an authentication event
   */
  async logLogin(
    req: Request,
    username: string,
    email: string,
    keycloakSub?: string,
    status: 'SUCCESS' | 'FAILURE' = 'SUCCESS',
    reason?: string
  ): Promise<void> {
    await this.log({
      event_type: 'LOGIN',
      username,
      email,
      keycloak_sub: keycloakSub,
      ip_address: this.getIpAddress(req),
      user_agent: this.getUserAgent(req),
      status,
      failure_reason: reason,
      action: 'login',
    });
  }

  /**
   * Log a logout event
   */
  async logLogout(req: Request, user_id: string, username: string): Promise<void> {
    await this.log({
      event_type: 'LOGOUT',
      user_id,
      username,
      ip_address: this.getIpAddress(req),
      user_agent: this.getUserAgent(req),
      status: 'SUCCESS',
      action: 'logout',
    });
  }

  /**
   * Log MFA configuration event
   */
  async logMFAEnabled(
    req: Request,
    user_id: string,
    username: string,
    method: string
  ): Promise<void> {
    await this.log({
      event_type: 'MFA_ENABLED',
      user_id,
      username,
      ip_address: this.getIpAddress(req),
      user_agent: this.getUserAgent(req),
      status: 'SUCCESS',
      resource_type: 'mfa',
      resource_name: method,
      action: 'enable',
    });
  }

  /**
   * Log MFA verification event
   */
  async logMFAVerified(
    req: Request,
    user_id: string,
    username: string,
    status: 'SUCCESS' | 'FAILURE' = 'SUCCESS',
    reason?: string
  ): Promise<void> {
    await this.log({
      event_type: 'MFA_VERIFIED',
      user_id,
      username,
      ip_address: this.getIpAddress(req),
      user_agent: this.getUserAgent(req),
      status,
      failure_reason: reason,
      action: 'verify',
    });
  }

  /**
   * Log failed authentication attempt
   */
  async logFailedAuth(
    req: Request,
    username: string,
    reason: string
  ): Promise<void> {
    await this.log({
      event_type: 'LOGIN_FAILED',
      username,
      ip_address: this.getIpAddress(req),
      user_agent: this.getUserAgent(req),
      status: 'FAILURE',
      failure_reason: reason,
      action: 'login',
    });
  }

  /**
   * Log session timeout event
   */
  async logSessionTimeout(
    user_id: string,
    username: string,
    ip_address: string
  ): Promise<void> {
    await this.log({
      event_type: 'SESSION_TIMEOUT',
      user_id,
      username,
      ip_address,
      status: 'SUCCESS',
      action: 'timeout',
    });
  }

  /**
   * Log unauthorized access attempt
   */
  async logUnauthorizedAccess(
    req: Request,
    username: string | undefined,
    resource: string,
    action: string,
    reason?: string
  ): Promise<void> {
    await this.log({
      event_type: 'UNAUTHORIZED_ACCESS',
      username,
      ip_address: this.getIpAddress(req),
      user_agent: this.getUserAgent(req),
      status: 'UNAUTHORIZED',
      resource_type: resource,
      action,
      failure_reason: reason || 'Access denied',
    });
  }

  /**
   * Log user creation
   */
  async logUserCreated(
    user_id: string,
    admin_id: string,
    username: string,
    email: string,
    roles?: string[]
  ): Promise<void> {
    await this.log({
      event_type: 'USER_CREATED',
      resource_type: 'user',
      resource_id: user_id,
      resource_name: username,
      action: 'create',
      new_value: { username, email, roles },
      status: 'SUCCESS',
      user_id: admin_id,
    });
  }

  /**
   * Log user update
   */
  async logUserUpdated(
    user_id: string,
    admin_id: string,
    username: string,
    oldValue: Record<string, unknown>,
    newValue: Record<string, unknown>
  ): Promise<void> {
    const changes: Record<string, unknown> = {};

    for (const key in oldValue) {
      if (oldValue[key] !== newValue[key]) {
        changes[key] = {
          old: oldValue[key],
          new: newValue[key],
        };
      }
    }

    await this.log({
      event_type: 'USER_UPDATED',
      resource_type: 'user',
      resource_id: user_id,
      resource_name: username,
      action: 'update',
      changes,
      old_value: oldValue,
      new_value: newValue,
      status: 'SUCCESS',
      user_id: admin_id,
    });
  }

  /**
   * Log role assignment
   */
  async logRoleAssigned(
    admin_id: string,
    user_id: string,
    username: string,
    role_name: string
  ): Promise<void> {
    await this.log({
      event_type: 'ROLE_ASSIGNED',
      user_id: admin_id,
      resource_type: 'user_role',
      resource_id: user_id,
      resource_name: `${username} -> ${role_name}`,
      action: 'assign',
      new_value: { role: role_name },
      status: 'SUCCESS',
    });
  }

  /**
   * Log role revocation
   */
  async logRoleRevoked(
    admin_id: string,
    user_id: string,
    username: string,
    role_name: string
  ): Promise<void> {
    await this.log({
      event_type: 'ROLE_REVOKED',
      user_id: admin_id,
      resource_type: 'user_role',
      resource_id: user_id,
      resource_name: `${username} <- ${role_name}`,
      action: 'revoke',
      old_value: { role: role_name },
      status: 'SUCCESS',
    });
  }

  /**
   * Log permission change
   */
  async logPermissionChanged(
    admin_id: string,
    resource: string,
    action: string,
    role_name: string,
    operation: 'grant' | 'revoke'
  ): Promise<void> {
    await this.log({
      event_type: `PERMISSION_${operation.toUpperCase()}ED`,
      user_id: admin_id,
      resource_type: 'permission',
      resource_name: `${role_name}:${resource}:${action}`,
      action: operation,
      status: 'SUCCESS',
    });
  }

  /**
   * Log unit access change
   */
  async logUnitAccessChanged(
    admin_id: string,
    user_id: string,
    username: string,
    unit_id: string,
    access_level: string
  ): Promise<void> {
    await this.log({
      event_type: 'UNIT_ACCESS_CHANGED',
      user_id: admin_id,
      resource_type: 'unit_access',
      resource_id: user_id,
      resource_name: `${username}:${unit_id}`,
      action: 'update',
      new_value: { unit_id, access_level },
      status: 'SUCCESS',
    });
  }

  /**
   * Log password change
   */
  async logPasswordChanged(
    user_id: string,
    username: string,
    ip_address: string,
    status: 'SUCCESS' | 'FAILURE' = 'SUCCESS'
  ): Promise<void> {
    await this.log({
      event_type: 'PASSWORD_CHANGED',
      user_id,
      username,
      ip_address,
      status,
      action: 'update',
      resource_type: 'password',
    });
  }

  /**
   * Log suspicious activity (brute force, etc.)
   */
  async logSuspiciousActivity(
    req: Request,
    username: string,
    activity_type: string,
    details: string
  ): Promise<void> {
    await this.log({
      event_type: 'SUSPICIOUS_ACTIVITY',
      username,
      ip_address: this.getIpAddress(req),
      user_agent: this.getUserAgent(req),
      status: 'FAILURE',
      resource_type: 'security',
      resource_name: activity_type,
      action: 'detect',
      failure_reason: details,
    });
  }

  /**
   * Log API request (low-level detail logging)
   */
  async logApiRequest(
    req: Request,
    user_id: string | undefined,
    method: string,
    path: string,
    status_code: number,
    duration_ms: number,
    response_size?: number
  ): Promise<void> {
    // Only log non-successful requests or sensitive operations
    if (status_code >= 400) {
      await this.log({
        event_type: 'API_REQUEST',
        user_id,
        ip_address: this.getIpAddress(req),
        user_agent: this.getUserAgent(req),
        status: status_code >= 500 ? 'FAILURE' : 'UNAUTHORIZED',
        resource_type: 'api',
        resource_name: `${method} ${path}`,
        action: method.toLowerCase(),
        new_value: { status_code, duration_ms, response_size },
      });
    }
  }

  /**
   * Generic log function
   */
  private async log(entry: AuditLogEntry): Promise<void> {
    if (!this.dbPool) {
      console.warn('AuditLogger: No database pool configured');
      return;
    }

    try {
      const query = `
        INSERT INTO audit_logs (
          event_type,
          user_id,
          keycloak_sub,
          username,
          email,
          ip_address,
          user_agent,
          status,
          status_code,
          resource_type,
          resource_id,
          resource_name,
          action,
          changes,
          old_value,
          new_value,
          failure_reason
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17
        )
      `;

      const values = [
        entry.event_type,
        entry.user_id,
        entry.keycloak_sub,
        entry.username,
        entry.email,
        entry.ip_address,
        entry.user_agent,
        entry.status,
        entry.status_code,
        entry.resource_type,
        entry.resource_id,
        entry.resource_name,
        entry.action,
        entry.changes ? JSON.stringify(entry.changes) : null,
        entry.old_value ? JSON.stringify(entry.old_value) : null,
        entry.new_value ? JSON.stringify(entry.new_value) : null,
        entry.failure_reason,
      ];

      await this.dbPool.query(query, values);
    } catch (error) {
      console.error('Failed to log audit entry:', error);
      // Do not throw - logging should not break the application
    }
  }
}

export const auditLogger = new AuditLogger();

export default AuditLogger;
