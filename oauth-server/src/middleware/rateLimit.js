import { logger } from '../utils/logger.js';

// Simple in-memory rate limiter (use Redis in production)
const clients = new Map();

export function rateLimit(req, res, next) {
  const clientIp = req.ip || req.connection.remoteAddress;
  const now = Date.now();
  const windowMs = 60 * 1000; // 1 minute window
  const maxRequests = 100; // Max requests per window

  // Clean up old entries
  if (clients.size > 1000) {
    const cutoff = now - windowMs * 2;
    for (const [ip, data] of clients.entries()) {
      if (data.resetTime < cutoff) {
        clients.delete(ip);
      }
    }
  }

  // Get or create client data
  let clientData = clients.get(clientIp);
  if (!clientData || now > clientData.resetTime) {
    clientData = {
      requests: 0,
      resetTime: now + windowMs
    };
    clients.set(clientIp, clientData);
  }

  // Check rate limit
  if (clientData.requests >= maxRequests) {
    logger.warn(`Rate limit exceeded for IP: ${clientIp}`);
    return res.status(429).json({
      error: 'rate_limit_exceeded',
      error_description: 'Too many requests. Please try again later.',
      retry_after: Math.ceil((clientData.resetTime - now) / 1000)
    });
  }

  // Increment request count
  clientData.requests++;

  // Add rate limit headers
  res.set({
    'X-RateLimit-Limit': maxRequests,
    'X-RateLimit-Remaining': Math.max(0, maxRequests - clientData.requests),
    'X-RateLimit-Reset': Math.ceil(clientData.resetTime / 1000)
  });

  next();
}
