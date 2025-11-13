/**
 * Role-based Permission Configuration
 * 
 * This file maps user roles to feature permissions.
 * Easy to maintain and update without changing component code.
 * 
 * Usage: Check user role against this config before rendering features
 */

export const FEATURES = {
  DASHBOARD: 'dashboard',
  MAP_VIEW: 'map_view',
  SYSTEM_CONFIG: 'system_config',
  LOGS: 'logs',
  SETTINGS: 'settings',
  MESHTASTIC: 'meshtastic',
  LORA_MESH: 'lora_mesh',
  NETWORK_DIAGNOSTICS: 'network_diagnostics',
} as const;

export const ROLE_PERMISSIONS: Record<string, string[]> = {
  admin: [
    FEATURES.DASHBOARD,
    FEATURES.MAP_VIEW,
    FEATURES.SYSTEM_CONFIG,
    FEATURES.LOGS,
    FEATURES.SETTINGS,
    FEATURES.MESHTASTIC,
    FEATURES.LORA_MESH,
    FEATURES.NETWORK_DIAGNOSTICS,
  ],
  user: [
    FEATURES.DASHBOARD,
    FEATURES.MAP_VIEW,
    FEATURES.LOGS,
  ],
  operator: [
    FEATURES.DASHBOARD,
    FEATURES.MAP_VIEW,
    FEATURES.MESHTASTIC,
    FEATURES.LORA_MESH,
  ],
};

/**
 * Check if a user role has access to a feature
 */
export const hasFeatureAccess = (role: string | undefined, feature: string): boolean => {
  if (!role) return false;
  const permissions = ROLE_PERMISSIONS[role] || [];
  return permissions.includes(feature);
};

/**
 * Get all accessible features for a role
 */
export const getAccessibleFeatures = (role: string | undefined): string[] => {
  if (!role) return [];
  return ROLE_PERMISSIONS[role] || [];
};
