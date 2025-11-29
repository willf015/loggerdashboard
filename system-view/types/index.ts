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

/**
 * Gateway Buffer Types
 * Types for gateway buffer monitoring and transmission scheduling
 */

export interface ChannelBuffer {
  channel: string;
  rule_id: string;
  rule_name: string;
  transmission_mode: 'stream' | 'average' | 'batch';
  message_count: number;
  first_message_time: string;
  time_until_transmission_seconds: number;
  target_comm: string;
}

export interface AggregateBuffer {
  rule_id: string;
  rule_name: string;
  source_channels: string[];
  buffered_channels: number;
  time_until_transmission_seconds: number;
  target_comm: string;
}

export interface BuffersResponse {
  channel_buffers: ChannelBuffer[];
  aggregate_buffers: AggregateBuffer[];
}

export interface TransmissionConfig {
  max_messages?: number;
  max_time_seconds?: number;
  trigger_on?: 'time_only' | 'messages_only' | 'whichever_first';
  min_interval_seconds?: number;
}

export interface BufferState {
  message_count: number;
  first_message_time: string;
  last_message_time?: string | null;
  buffer_age_seconds?: number | null;
  time_until_transmission_seconds: number;
  trigger_reason?: string | null;
}

export interface BufferDetail {
  channel: string;
  rule_id: string;
  rule_name: string;
  transmission_mode: 'stream' | 'average' | 'batch';
  target_comm: string;
  transmission_config: TransmissionConfig;
  buffer_state: BufferState;
  aggregated_preview?: any;
  messages?: any;
}

export interface ChannelData {
  has_data: boolean;
  last_message_time?: string | null;
}

export interface AggregateBufferState {
  buffered_channels: number;
  required_channels: number;
  require_all: boolean;
  last_send?: string | null;
  time_until_transmission_seconds: number;
  min_interval_seconds: number;
}

export interface AggregateBufferDetail {
  rule_id: string;
  rule_name: string;
  target_comm: string;
  source_channels: string[];
  buffer_state: AggregateBufferState;
  channel_data: Record<string, ChannelData>;
}

export interface ScheduledTransmissionTime {
  timestamp: string;
  reason: 'time_trigger' | 'message_trigger';
  estimated_message_count: number;
}

export interface ScheduledTransmission {
  channel: string;
  rule_id: string;
  rule_name: string;
  transmission_mode: 'stream' | 'average' | 'batch';
  target_comm: string;
  scheduled_times: ScheduledTransmissionTime[];
  transmission_interval_seconds: number;
  pattern: string;
}

export interface TransmissionScheduleSummary {
  total_transmissions: number;
  transmissions_per_hour: number;
  channels_active: number;
  comm_devices: string[];
}

export interface TransmissionSchedule {
  forecast_start: string;
  forecast_end: string;
  forecast_hours: number;
  scheduled_transmissions: ScheduledTransmission[];
  summary: TransmissionScheduleSummary;
}
