/**
 * System View Module
 * 
 * A compartmentalized, reusable system view component for displaying
 * unit status, kit information, and real-time messaging data.
 * 
 * This module is designed to be portable and can be easily moved to other applications.
 */

export { SystemViewContent } from './components/SystemViewContent';
export type {
  Kit,
  UnitIPConfig,
  SystemViewContentProps,
  StatusColor,
  SensorData,
  Message,
  AggregatorConfig,
  CommDeviceConfig,
  ChannelRouting,
  MQTTConfig,
  LTEConfig,
  MeshtasticConfig,
  PicoConfig,
  BackfillRateLimit,
  BufferConfig,
  CommDeviceStatus,
  MessageSchedulerTabProps,
} from './types';
