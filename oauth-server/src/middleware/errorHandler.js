import { logger } from '../utils/logger.js';

export function errorHandler(err, req, res, next) {
  logger.error('Unhandled error:', {
    error: err.message,
    stack: err.stack,
    url: req.url,
    method: req.method,
    headers: req.headers,
    body: req.body
  });

  // Don't leak error details in production
  const isDevelopment = process.env.NODE_ENV === 'development';

  if (err.name === 'ValidationError') {
    return res.status(400).json({
      error: 'invalid_request',
      error_description: isDevelopment ? err.message : 'Request validation failed'
    });
  }

  if (err.name === 'JsonWebTokenError') {
    return res.status(401).json({
      error: 'invalid_token',
      error_description: 'Invalid JWT token'
    });
  }

  if (err.name === 'TokenExpiredError') {
    return res.status(401).json({
      error: 'invalid_token',
      error_description: 'Token has expired'
    });
  }

  // Default server error
  res.status(500).json({
    error: 'server_error',
    error_description: isDevelopment ? err.message : 'An internal server error occurred'
  });
}
