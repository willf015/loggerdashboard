export interface BatteryConfig {
  enabled: boolean;
  voltageRanges: {
    full: { min: number; max: number; percentage: number }; // 100%
    high: { min: number; max: number; percentage: number }; // ~75%
    medium: { min: number; max: number; percentage: number }; // ~50%
    low: { min: number; max: number; percentage: number }; // ~25%
    critical: { max: number; percentage: number }; // 0%
  };
  voltageToPercentMap?: Array<{ voltage: number; percent: number }>;
  chargeThreshold?: number;
  deadCutoff?: number;
}

export interface ActivityTimeoutConfig {
  yellowThresholdMinutes: number; // When to show yellow (warning)
  redThresholdMinutes: number;    // When to show red (inactive)
}

export interface UnitGroupConfig {
  id: string;
  name: string;
  enabled: boolean;
  unitPatterns: string[]; // e.g., ["1-*"] for drifters, ["2-*"] for buoys
  colors: {
    background: string;
    border: string;
    indicator: string;
    text: string;
  };
  icon: {
    letter: string;
    backgroundColor: string;
  };
  fadeColors: {
    startColor: string; // Color when fresh
    endColor: string;   // Color when fully faded
  };
}

export interface DashboardConfig {
  fadeTimeoutMinutes: number;
  unitGroups: UnitGroupConfig[];
  globalFadeSettings: {
    startOpacity: number;
    endOpacity: number;
    useGrayscale: boolean;
  };
  batteryConfig: BatteryConfig;
  activityTimeoutConfig: ActivityTimeoutConfig;
  logsConfig?: {
    fetchLimit: number;
  };
}

// Battery percentage calculation function
export const calculateBatteryPercentage = (voltage: number, config: BatteryConfig): number | null => {
  if (!config.enabled || voltage <= 0) return null;

  const mapping = config.voltageToPercentMap && config.voltageToPercentMap.length >= 2
    ? [...config.voltageToPercentMap].sort((a, b) => a.voltage - b.voltage)
    : null;

  if (mapping) {
    const deadCutoff = typeof config.deadCutoff === 'number' ? config.deadCutoff : mapping[0].voltage;
    if (voltage <= deadCutoff) return 0;

    const min = mapping[0];
    const max = mapping[mapping.length - 1];

    if (voltage <= min.voltage) return Math.max(0, Math.min(100, min.percent));
    if (voltage >= max.voltage) return Math.max(0, Math.min(100, max.percent));

    for (let i = 0; i < mapping.length - 1; i++) {
      const a = mapping[i];
      const b = mapping[i + 1];
      if (voltage >= a.voltage && voltage <= b.voltage) {
        const t = (voltage - a.voltage) / (b.voltage - a.voltage);
        const pct = a.percent + t * (b.percent - a.percent);
        return Math.max(0, Math.min(100, pct));
      }
    }
  }

  const { voltageRanges } = config;
  if (voltage >= voltageRanges.full.min && voltage <= voltageRanges.full.max) {
    return voltageRanges.full.percentage;
  } else if (voltage >= voltageRanges.high.min && voltage <= voltageRanges.high.max) {
    return voltageRanges.high.percentage;
  } else if (voltage >= voltageRanges.medium.min && voltage <= voltageRanges.medium.max) {
    return voltageRanges.medium.percentage;
  } else if (voltage >= voltageRanges.low.min && voltage <= voltageRanges.low.max) {
    return voltageRanges.low.percentage;
  } else if (voltage <= voltageRanges.critical.max) {
    return voltageRanges.critical.percentage;
  } else if (voltage > voltageRanges.full.max) {
    return 100;
  } else {
    if (voltage > voltageRanges.high.max && voltage < voltageRanges.full.min) {
      return 75 + ((voltage - voltageRanges.high.max) / (voltageRanges.full.min - voltageRanges.high.max)) * 25;
    } else if (voltage > voltageRanges.medium.max && voltage < voltageRanges.high.min) {
      return 50 + ((voltage - voltageRanges.medium.max) / (voltageRanges.high.min - voltageRanges.medium.max)) * 25;
    } else if (voltage > voltageRanges.low.max && voltage < voltageRanges.medium.min) {
      return 25 + ((voltage - voltageRanges.low.max) / (voltageRanges.medium.min - voltageRanges.low.max)) * 25;
    } else if (voltage > voltageRanges.critical.max && voltage < voltageRanges.low.min) {
      return 0 + ((voltage - voltageRanges.critical.max) / (voltageRanges.low.min - voltageRanges.critical.max)) * 25;
    }
  }

  return 0;
};

export const DEFAULT_DASHBOARD_CONFIG: DashboardConfig = {
  fadeTimeoutMinutes: 10,
  globalFadeSettings: {
    startOpacity: 1.0,
    endOpacity: 0.4,
    useGrayscale: true,
  },
  activityTimeoutConfig: {
    yellowThresholdMinutes: 30, // Show yellow warning after 30 minutes
    redThresholdMinutes: 90,    // Show red inactive after 90 minutes
  },
  logsConfig: {
    fetchLimit: 2000,
  },
  unitGroups: [
    {
      id: 'drifters',
      name: 'Drifters',
      enabled: true,
      unitPatterns: ['1-*'],
      colors: {
        background: '#16a34a',
        border: '#10b981',
        indicator: 'bg-emerald-500',
        text: 'text-slate-600 dark:text-slate-300',
      },
      icon: {
        letter: 'D',
        backgroundColor: '#16a34a', // green-600
      },
      fadeColors: {
        startColor: '#16a34a', // green-600
        endColor: '#ffffff',   // white
      },
    },
    {
      id: 'buoys',
      name: 'Buoys',
      enabled: true,
      unitPatterns: ['2-*'],
      colors: {
        background: '#2563eb',
        border: '#3b82f6',
        indicator: 'bg-blue-500',
        text: 'text-slate-600 dark:text-slate-300',
      },
      icon: {
        letter: 'B',
        backgroundColor: '#2563eb', // blue-600
      },
      fadeColors: {
        startColor: '#2563eb', // blue-600
        endColor: '#ffffff',   // white
      },
    },
    {
      id: 'shore-stations',
      name: 'Shore Stations',
      enabled: true,
      unitPatterns: ['3-*'],
      colors: {
        background: '#9333ea',
        border: '#8b5cf6',
        indicator: 'bg-purple-500',
        text: 'text-slate-600 dark:text-slate-300',
      },
      icon: {
        letter: 'S',
        backgroundColor: '#9333ea', // purple-600
      },
      fadeColors: {
        startColor: '#9333ea', // purple-600
        endColor: '#ffffff',   // white
      },
    },
  ],
  batteryConfig: {
    enabled: true,
    voltageRanges: {
      full: { min: 12.7, max: 12.9, percentage: 100 },
      high: { min: 12.4, max: 12.5, percentage: 75 },
      medium: { min: 12.1, max: 12.2, percentage: 50 },
      low: { min: 11.8, max: 11.9, percentage: 25 },
      critical: { max: 11.6, percentage: 0 },
    },
    voltageToPercentMap: [
      { percent: 0, voltage: 10.7 },
      { percent: 10, voltage: 11.5 },
      { percent: 20, voltage: 11.75 },
      { percent: 30, voltage: 11.95 },
      { percent: 40, voltage: 12.12 },
      { percent: 50, voltage: 12.27 },
      { percent: 60, voltage: 12.42 },
      { percent: 70, voltage: 12.56 },
      { percent: 80, voltage: 12.69 },
      { percent: 90, voltage: 12.82 },
      { percent: 100, voltage: 12.9 }
    ],
    chargeThreshold: 12.9,
    deadCutoff: 10.7,
  },
};

// Helper function to check if unit matches group patterns
export function unitMatchesGroup(unitId: string, patterns: string[]): boolean {
  return patterns.some(pattern => {
    if (pattern.endsWith('*')) {
      const prefix = pattern.slice(0, -1);
      return unitId.startsWith(prefix);
    }
    return unitId === pattern;
  });
}

// Helper function to find which group a unit belongs to
export function getUnitGroup(unitId: string, groups: UnitGroupConfig[]): UnitGroupConfig | null {
  return groups.find(group => group.enabled && unitMatchesGroup(unitId, group.unitPatterns)) || null;
}

// Helper function to interpolate between two colors
export function interpolateColor(startColor: string, endColor: string, progress: number): string {
  // Simple hex color interpolation
  const start = parseInt(startColor.replace('#', ''), 16);
  const end = parseInt(endColor.replace('#', ''), 16);
  
  const r1 = (start >> 16) & 255;
  const g1 = (start >> 8) & 255;
  const b1 = start & 255;
  
  const r2 = (end >> 16) & 255;
  const g2 = (end >> 8) & 255;
  const b2 = end & 255;
  
  const r = Math.round(r1 + (r2 - r1) * progress);
  const g = Math.round(g1 + (g2 - g1) * progress);
  const b = Math.round(b1 + (b2 - b1) * progress);
  
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`;
}

export function isBatteryCharging(voltage: number | null | undefined, config: BatteryConfig): boolean {
  if (voltage == null || Number.isNaN(Number(voltage))) return false;
  const threshold = typeof config.chargeThreshold === 'number' ? config.chargeThreshold : config.voltageRanges.full.max;
  return Number(voltage) > threshold;
}
