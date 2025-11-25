/**
 * System View Types
 * Types and interfaces used throughout the System View module
 */

export interface KitInfo {
  kit_type: string;
  pico_mac?: string;
  pico_ip?: string;
  firmware_version?: string;
  capabilities?: any;
}

export interface Kit {
  id?: string;
  name?: string;
  kit_type: string;
  status: string;
  last_heartbeat?: number;
  alive: boolean;
  info?: KitInfo;
  lastUpdate?: string;
  [key: string]: any;
}

export interface UnitIPConfig {
  ipAddress: string;
  port?: number;
}

export interface SystemViewContentProps {
  unitType: string;
  unitId: string;
  unitColor: string;
  kits?: Kit[];
  loading?: boolean;
  hasFetchedKits?: boolean;
  unitIPConfig?: UnitIPConfig | null;
}

export interface StatusColor {
  bg: string;
  border: string;
  text: string;
  badge: string;
}

export interface SensorData {
  pressure: number;
  temperature: number;
}

export interface Message {
  time?: string;
  server_received_at?: string;
  timestamp?: number;
  buoy_id?: string;
  id?: string;
  type_?: string;
  type?: string;
  [key: string]: any;
}

/**
 * Message Scheduler Types
 * Types and interfaces for message scheduling and sensor configuration
 */

export interface AggregatorConfig {
  include_temp: boolean;
  include_hum: boolean;
  extra_notes?: string | null;
}

export interface CommDeviceConfig {
  enabled: boolean;
  transmission_interval_seconds: number;
  aggregation_mode: string;
  max_payload_bytes: number;
  retry_attempts?: number;
  retry_delay_seconds?: number;
}

export interface ChannelRouting {
  target_comm: string;
  fallback_comm?: string | null;
  enabled?: boolean;
}

export interface MQTTConfig {
  host: string;
  port: number;
  topic: string;
  qos: number;
  username?: string | null;
  password?: string | null;
  client_id: string;
  keepalive: number;
}

export interface LTEConfig extends CommDeviceConfig {
  mqtt: MQTTConfig;
}

export interface MeshtasticConfig {
  broadcast_interval: number;
}

export interface PicoConfig {
  polling_interval: number;
}

export interface BackfillRateLimit {
  enabled: boolean;
  messages_per_second: number;
  batch_size: number;
}

export interface BufferConfig {
  enabled: boolean;
  max_age_hours: number;
  max_size_mb: number;
  cleanup_interval_seconds: number;
  backfill_rate_limit?: BackfillRateLimit;
}

export interface CommDeviceStatus {
  device_name: string;
  enabled: boolean;
  connected: boolean;
  last_message_time?: string;
  error_message?: string;
  [key: string]: any;
}

export interface MessageSchedulerTabProps {
  unitId: string;
  unitIPConfig: UnitIPConfig | null;
}
