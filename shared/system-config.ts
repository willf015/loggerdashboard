// Types for the Tide REST API configuration system

export interface TideConfiguration {
  name: string | null;
  role: string;
  use_serial: boolean;
  serial_read_delay: number;
  checkin_delay: number;
  setting_refresh: number;
  timeout_seconds: number;
  use_fahrenheit: boolean;
  grafana: boolean;
  debug: boolean;
  sensors: {
    gps: boolean;
    humidity: boolean;
    weather: boolean;
    weather_station: number;
    anemometer: boolean;
    rx_live: boolean;
    rx_live_serial_number: number;
    ping: boolean;
    voltage: boolean;
    battery_voltage_m: number;
    battery_voltage_b: number;
    ais_adsb: boolean;
    ais_adsb_scan_duration: number;
  };
}

export interface LoggingConfiguration {
  level: string;
  console_output: boolean;
  file_output: boolean;
  file_path: string;
  max_file_size: string;
  max_files: number;
  format: string;
}

export interface SystemConfigResponse<T> {
  data: T;
  message?: string;
  status: 'success' | 'error';
}

export interface ValidationError {
  detail: Array<{
    loc: (string | number)[];
    msg: string;
    type: string;
  }>;
}

// API endpoints (now proxied through our Express server)
export const SYSTEM_CONFIG_ENDPOINTS = {
  TIDE_SETTINGS: '/api/system-config/tide',
  LOGGING_SETTINGS: '/api/system-config/logging',
} as const;

// External API documentation
export const EXTERNAL_API_DOCS = 'http://localhost:8000/docs';
export const EXTERNAL_API_OPENAPI = 'http://localhost:8000/openapi.json';
