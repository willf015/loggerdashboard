// Intelligent log search utilities for better filtering and autocomplete

export interface LogEntry {
  time: string;
  server_received_at?: string;
  origin?: {
    id: string;
    role?: string;
  };
  dest?: any;
  msg?: {
    type_: string;
    [key: string]: any;
  };
}

// Structured message type interfaces
export interface GpsMessage {
  type_: 'GpsMessage';
  latitude: string | number;
  longitude: string | number;
  altitude?: string | number;
  satellites?: string | number;
  accuracy?: string | number;
}

export interface VoltageMessage {
  type_: 'VoltageMessage';
  battery: string | number;
  solar?: string | number;
  system?: string | number;
  voltage?: string | number; // legacy
  battery_voltage?: string | number; // legacy
}

export interface RxLiveStatusMessage {
  type_: 'RxLiveStatusMessage';
  detection_count: string | number;
  ping_count?: string | number;
  line_voltage?: string | number;
}

export interface SystemMessage {
  type_: 'SystemMessage';
  message: string;
  status?: string;
  version?: string;
}

export interface MaximetMessage {
  type_: 'MaximetMessage';
  temperature?: string | number;
  humidity?: string | number;
  pressure?: string | number;
  wind_speed?: string | number;
  wind_direction?: string | number;
  wind_gust?: string | number;
  rainfall?: string | number;
  solar_radiation?: string | number;
  uv_index?: string | number;
  dewpoint?: string | number;
  heat_index?: string | number;
  wind_chill?: string | number;
}

// Search query types
export interface SearchQuery {
  text?: string;
  messageType?: string;
  unitId?: string;
  dateRange?: {
    start: Date;
    end: Date;
  };
  fields?: {
    [fieldName: string]: string | number | { min?: number; max?: number };
  };
}

export interface SearchSuggestion {
  type: 'field' | 'value' | 'messageType' | 'unitId' | 'operator';
  label: string;
  value: string;
  description?: string;
  category?: string;
}

// Message type registry
export const MESSAGE_TYPES = {
  GpsMessage: {
    label: 'GPS Messages',
    fields: {
      latitude: { type: 'number', label: 'Latitude', unit: '°' },
      longitude: { type: 'number', label: 'Longitude', unit: '°' },
      altitude: { type: 'number', label: 'Altitude', unit: 'm' },
      satellites: { type: 'number', label: 'Satellites', unit: 'count' },
      accuracy: { type: 'number', label: 'Accuracy', unit: 'm' }
    }
  },
  VoltageMessage: {
    label: 'Voltage Messages',
    fields: {
      battery: { type: 'number', label: 'Battery Voltage', unit: 'V' },
      solar: { type: 'number', label: 'Solar Voltage', unit: 'V' },
      system: { type: 'number', label: 'System Voltage', unit: 'V' }
    }
  },
  RxLiveStatusMessage: {
    label: 'Sensor Status Messages',
    fields: {
      detection_count: { type: 'number', label: 'Detection Count', unit: 'count' },
      ping_count: { type: 'number', label: 'Ping Count', unit: 'count' },
      line_voltage: { type: 'number', label: 'Line Voltage', unit: 'V' }
    }
  },
  SystemMessage: {
    label: 'System Messages',
    fields: {
      message: { type: 'string', label: 'Message' },
      status: { type: 'string', label: 'Status' },
      version: { type: 'string', label: 'Version' }
    }
  },
  MaximetMessage: {
    label: 'Weather Station Messages',
    fields: {
      temperature: { type: 'number', label: 'Temperature', unit: '°C' },
      humidity: { type: 'number', label: 'Humidity', unit: '%' },
      pressure: { type: 'number', label: 'Pressure', unit: 'hPa' },
      wind_speed: { type: 'number', label: 'Wind Speed', unit: 'm/s' },
      wind_direction: { type: 'number', label: 'Wind Direction', unit: '°' },
      wind_gust: { type: 'number', label: 'Wind Gust', unit: 'm/s' },
      rainfall: { type: 'number', label: 'Rainfall', unit: 'mm' },
      solar_radiation: { type: 'number', label: 'Solar Radiation', unit: 'W/m²' },
      uv_index: { type: 'number', label: 'UV Index', unit: '' },
      dewpoint: { type: 'number', label: 'Dew Point', unit: '°C' },
      heat_index: { type: 'number', label: 'Heat Index', unit: '°C' },
      wind_chill: { type: 'number', label: 'Wind Chill', unit: '°C' }
    }
  }
} as const;

// Parse structured search query
export function parseSearchQuery(queryString: string): SearchQuery {
  const query: SearchQuery = {};
  const tokens = queryString.trim().split(/\s+/);
  const remainingText: string[] = [];

  for (const token of tokens) {
    // Parse field:value patterns
    if (token.includes(':')) {
      const [field, value] = token.split(':', 2);
      
      // Message type filter
      if (field === 'type') {
        query.messageType = value;
        continue;
      }
      
      // Unit ID filter
      if (field === 'unit' || field === 'unitId') {
        query.unitId = value;
        continue;
      }
      
      // Date range filters
      if (field === 'since' || field === 'after') {
        const date = parseDate(value);
        if (date) {
          query.dateRange = { ...query.dateRange, start: date };
          continue;
        }
      }
      
      if (field === 'before' || field === 'until') {
        const date = parseDate(value);
        if (date) {
          query.dateRange = { ...query.dateRange, end: date };
          continue;
        }
      }
      
      // Numeric field filters
      if (isKnownField(field)) {
        if (!query.fields) query.fields = {};
        
        // Handle range queries like "battery:>3.5" or "satellites:10-15"
        if (value.includes('-') && !value.startsWith('-')) {
          const [min, max] = value.split('-').map(v => parseFloat(v));
          if (!isNaN(min) && !isNaN(max)) {
            query.fields[field] = { min, max };
            continue;
          }
        }
        
        if (value.startsWith('>')) {
          const num = parseFloat(value.slice(1));
          if (!isNaN(num)) {
            query.fields[field] = { min: num };
            continue;
          }
        }
        
        if (value.startsWith('<')) {
          const num = parseFloat(value.slice(1));
          if (!isNaN(num)) {
            query.fields[field] = { max: num };
            continue;
          }
        }
        
        // Direct value match
        const numValue = parseFloat(value);
        if (!isNaN(numValue)) {
          query.fields[field] = numValue;
        } else {
          query.fields[field] = value;
        }
        continue;
      }
    }
    
    remainingText.push(token);
  }
  
  if (remainingText.length > 0) {
    query.text = remainingText.join(' ');
  }
  
  return query;
}

// Common search patterns for quick access
export const COMMON_SEARCH_PATTERNS = [
  {
    label: 'Recent GPS messages',
    value: 'type:GpsMessage since:1h',
    description: 'GPS messages from the last hour',
    category: 'Common Patterns'
  },
  {
    label: 'Low battery alerts',
    value: 'type:VoltageMessage battery:<3.5',
    description: 'Voltage messages with low battery',
    category: 'Common Patterns'
  },
  {
    label: 'Sensor activity today',
    value: 'type:RxLiveStatusMessage since:today',
    description: 'Sensor status messages from today',
    category: 'Common Patterns'
  },
  {
    label: 'System messages',
    value: 'type:SystemMessage',
    description: 'All system and status messages',
    category: 'Common Patterns'
  },
  {
    label: 'High detection count',
    value: 'detection_count:>10',
    description: 'Sensor messages with high detection count',
    category: 'Common Patterns'
  },
  {
    label: 'GPS coordinates available',
    value: 'type:GpsMessage satellites:>3',
    description: 'GPS messages with good satellite signal',
    category: 'Common Patterns'
  },
  {
    label: 'Last hour activity',
    value: 'since:1h',
    description: 'All messages from the last hour',
    category: 'Common Patterns'
  },
  {
    label: 'Yesterday\'s data',
    value: 'since:yesterday',
    description: 'All messages from yesterday',
    category: 'Common Patterns'
  }
];

// Generate search suggestions
export function generateSearchSuggestions(
  inputValue: string,
  logs: LogEntry[],
  maxSuggestions: number = 10
): SearchSuggestion[] {
  const suggestions: SearchSuggestion[] = [];
  const input = inputValue.toLowerCase();

  // Add common patterns if input is empty or matches
  if (!input.trim()) {
    suggestions.push(...COMMON_SEARCH_PATTERNS.slice(0, 4));
  } else {
    // Show matching common patterns
    const matchingPatterns = COMMON_SEARCH_PATTERNS.filter(pattern =>
      pattern.label.toLowerCase().includes(input) ||
      pattern.value.toLowerCase().includes(input) ||
      pattern.description.toLowerCase().includes(input)
    );
    suggestions.push(...matchingPatterns.slice(0, 3));
  }
  
  // Add message type suggestions
  Object.entries(MESSAGE_TYPES).forEach(([type, config]) => {
    if (type.toLowerCase().includes(input) || config.label.toLowerCase().includes(input)) {
      suggestions.push({
        type: 'messageType',
        label: config.label,
        value: `type:${type}`,
        description: `Filter to ${config.label}`,
        category: 'Message Types'
      });
    }
  });
  
  // Add field suggestions
  Object.entries(MESSAGE_TYPES).forEach(([type, config]) => {
    Object.entries(config.fields).forEach(([field, fieldConfig]) => {
      if (field.toLowerCase().includes(input) || fieldConfig.label.toLowerCase().includes(input)) {
        suggestions.push({
          type: 'field',
          label: fieldConfig.label,
          value: `${field}:`,
          description: `Search by ${fieldConfig.label}${fieldConfig.unit ? ` (${fieldConfig.unit})` : ''}`,
          category: `${config.label} Fields`
        });
      }
    });
  });
  
  // Add unit ID suggestions
  const unitIds = [...new Set(logs.map(log => log.origin?.id).filter(Boolean))];
  unitIds.forEach(unitId => {
    if (unitId.toLowerCase().includes(input)) {
      suggestions.push({
        type: 'unitId',
        label: `Unit ${unitId}`,
        value: `unit:${unitId}`,
        description: `Filter to messages from unit ${unitId}`,
        category: 'Units'
      });
    }
  });
  
  // Add operator suggestions if input ends with a field name
  if (input.includes(':') && !input.endsWith(':')) {
    const [field] = input.split(':');
    if (isKnownField(field) && isNumericField(field)) {
      const baseValue = input.split(':')[1] || '';
      if (!baseValue.includes('>') && !baseValue.includes('<') && !baseValue.includes('-')) {
        suggestions.push(
          {
            type: 'operator',
            label: `Greater than`,
            value: `${field}:>${baseValue}`,
            description: `${field} greater than ${baseValue}`,
            category: 'Operators'
          },
          {
            type: 'operator',
            label: `Less than`,
            value: `${field}:<${baseValue}`,
            description: `${field} less than ${baseValue}`,
            category: 'Operators'
          }
        );
      }
    }
  }
  
  return suggestions.slice(0, maxSuggestions);
}

// Apply search query to logs
export function filterLogs(logs: LogEntry[], query: SearchQuery): LogEntry[] {
  return logs.filter(log => {
    // Filter by message type
    if (query.messageType && log.msg?.type_ !== query.messageType) {
      return false;
    }
    
    // Filter by unit ID
    if (query.unitId && log.origin?.id !== query.unitId) {
      return false;
    }
    
    // Filter by date range
    if (query.dateRange) {
      const logTime = new Date(log.server_received_at || log.time);
      if (query.dateRange.start && logTime < query.dateRange.start) return false;
      if (query.dateRange.end && logTime > query.dateRange.end) return false;
    }
    
    // Filter by field values
    if (query.fields && log.msg) {
      for (const [field, value] of Object.entries(query.fields)) {
        const fieldValue = getFieldValue(log.msg, field);
        if (fieldValue === null || fieldValue === undefined) return false;
        
        if (typeof value === 'object' && 'min' in value || 'max' in value) {
          const numValue = parseFloat(String(fieldValue));
          if (isNaN(numValue)) return false;
          if (value.min !== undefined && numValue < value.min) return false;
          if (value.max !== undefined && numValue > value.max) return false;
        } else {
          const searchValue = String(value).toLowerCase();
          const actualValue = String(fieldValue).toLowerCase();
          if (!actualValue.includes(searchValue)) return false;
        }
      }
    }
    
    // Filter by text search in message content
    if (query.text) {
      const searchText = query.text.toLowerCase();
      const messageContent = JSON.stringify(log.msg || {}).toLowerCase();
      if (!messageContent.includes(searchText)) return false;
    }
    
    return true;
  });
}

// Search analytics interface
interface SearchAnalytics {
  query: string;
  count: number;
  lastUsed: string;
}

// Get search history suggestions
export function getSearchHistory(): string[] {
  try {
    const history = localStorage.getItem('logSearchHistory');
    return history ? JSON.parse(history) : [];
  } catch {
    return [];
  }
}

// Get search analytics for popular queries
export function getSearchAnalytics(): SearchAnalytics[] {
  try {
    const analytics = localStorage.getItem('logSearchAnalytics');
    return analytics ? JSON.parse(analytics) : [];
  } catch {
    return [];
  }
}

// Get popular search patterns based on usage frequency
export function getPopularSearchPatterns(limit: number = 5): SearchSuggestion[] {
  const analytics = getSearchAnalytics();

  return analytics
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map(item => ({
      type: 'value' as const,
      label: item.query,
      value: item.query,
      description: `Used ${item.count} times`,
      category: 'Popular Searches'
    }));
}

// Save search to history
export function saveSearchToHistory(searchQuery: string): void {
  if (!searchQuery.trim()) return;

  try {
    // Update search history
    const history = getSearchHistory();
    const newHistory = [searchQuery, ...history.filter(h => h !== searchQuery)].slice(0, 10);
    localStorage.setItem('logSearchHistory', JSON.stringify(newHistory));

    // Update search analytics
    const analytics = getSearchAnalytics();
    const existingAnalytics = analytics.find(a => a.query === searchQuery);

    if (existingAnalytics) {
      existingAnalytics.count++;
      existingAnalytics.lastUsed = new Date().toISOString();
    } else {
      analytics.push({
        query: searchQuery,
        count: 1,
        lastUsed: new Date().toISOString()
      });
    }

    // Keep only top 20 analytics entries
    const sortedAnalytics = analytics
      .sort((a, b) => b.count - a.count)
      .slice(0, 20);

    localStorage.setItem('logSearchAnalytics', JSON.stringify(sortedAnalytics));
  } catch {
    // Ignore localStorage errors
  }
}

// Clear search history and analytics
export function clearSearchHistory(): void {
  try {
    localStorage.removeItem('logSearchHistory');
    localStorage.removeItem('logSearchAnalytics');
  } catch {
    // Ignore localStorage errors
  }
}

// Helper functions
function parseDate(dateString: string): Date | null {
  // Support formats like: today, yesterday, 1h, 2d, 2024-01-01, etc.
  const now = new Date();
  
  if (dateString === 'today') {
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    return today;
  }
  
  if (dateString === 'yesterday') {
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    yesterday.setHours(0, 0, 0, 0);
    return yesterday;
  }
  
  // Parse relative time like "1h", "2d", "30m"
  const relativeMatch = dateString.match(/^(\d+)([hdm])$/);
  if (relativeMatch) {
    const amount = parseInt(relativeMatch[1]);
    const unit = relativeMatch[2];
    const date = new Date(now);
    
    switch (unit) {
      case 'h':
        date.setHours(date.getHours() - amount);
        break;
      case 'd':
        date.setDate(date.getDate() - amount);
        break;
      case 'm':
        date.setMinutes(date.getMinutes() - amount);
        break;
    }
    
    return date;
  }
  
  // Try parsing as ISO date
  const isoDate = new Date(dateString);
  return isNaN(isoDate.getTime()) ? null : isoDate;
}

function isKnownField(field: string): boolean {
  return Object.values(MESSAGE_TYPES).some(type =>
    Object.keys(type.fields).includes(field)
  );
}

function isNumericField(field: string): boolean {
  for (const type of Object.values(MESSAGE_TYPES)) {
    if (field in type.fields) {
      return type.fields[field as keyof typeof type.fields].type === 'number';
    }
  }
  return false;
}

function getFieldValue(msg: any, field: string): any {
  // Handle legacy field names
  if (field === 'battery' && msg.battery_voltage) return msg.battery_voltage;
  if (field === 'voltage' && msg.system) return msg.system;
  
  return msg[field];
}
