const LOG_LEVELS = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3
};

class Logger {
  constructor() {
    this.level = process.env.LOG_LEVEL || 'info';
    this.levelValue = LOG_LEVELS[this.level] || LOG_LEVELS.info;
  }

  log(level, message, meta = {}) {
    if (LOG_LEVELS[level] > this.levelValue) {
      return;
    }

    const timestamp = new Date().toISOString();
    const logEntry = {
      timestamp,
      level: level.toUpperCase(),
      message,
      ...meta
    };

    if (process.env.NODE_ENV === 'development') {
      // Pretty print for development
      console.log(`[${timestamp}] ${level.toUpperCase()}: ${message}`, 
        Object.keys(meta).length > 0 ? meta : '');
    } else {
      // JSON format for production
      console.log(JSON.stringify(logEntry));
    }
  }

  error(message, meta = {}) {
    this.log('error', message, meta);
  }

  warn(message, meta = {}) {
    this.log('warn', message, meta);
  }

  info(message, meta = {}) {
    this.log('info', message, meta);
  }

  debug(message, meta = {}) {
    this.log('debug', message, meta);
  }
}

export const logger = new Logger();
