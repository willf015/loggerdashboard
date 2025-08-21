/**
 * Shared code between client and server
 * Useful to share types between client and server
 * and/or small pure JS functions that can be used on both client and server
 */

/**
 * Example response type for /api/demo
 */
export interface DemoResponse {
  message: string;
}

/**
 * Log entry interface
 */
export interface LogEntry {
  id: number;
  time: string;
  origin: {
    id: string;
  };
  msg: {
    type_: string;
    [key: string]: any;
  };
}

/**
 * Request body for creating a new log
 */
export interface CreateLogRequest {
  time?: string;
  origin: {
    id: string;
  };
  msg: {
    type_: string;
    [key: string]: any;
  };
}
