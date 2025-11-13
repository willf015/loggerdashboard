import { useAuth } from './useAuth';
import { hasFeatureAccess, getAccessibleFeatures, FEATURES } from '../config/rolePermissions';

/**
 * Hook to check feature access based on current user's role
 */
export const usePermissions = () => {
  const { user } = useAuth();

  // Get user role (prioritize 'role' field, fallback to first role in 'roles' array)
  const userRole = user?.role || user?.roles?.[0] || 'user';

  return {
    /**
     * Check if user has access to a specific feature
     * @example: if (can('dashboard')) { ... }
     */
    can: (feature: string) => hasFeatureAccess(userRole, feature),
    
    /**
     * Get all features user can access
     */
    accessibleFeatures: getAccessibleFeatures(userRole),
    
    /**
     * Check specific features (convenience shortcuts)
     */
    canViewDashboard: hasFeatureAccess(userRole, FEATURES.DASHBOARD),
    canViewMapView: hasFeatureAccess(userRole, FEATURES.MAP_VIEW),
    canAccessSystemConfig: hasFeatureAccess(userRole, FEATURES.SYSTEM_CONFIG),
    canViewLogs: hasFeatureAccess(userRole, FEATURES.LOGS),
    canAccessSettings: hasFeatureAccess(userRole, FEATURES.SETTINGS),
    canViewMeshtastic: hasFeatureAccess(userRole, FEATURES.MESHTASTIC),
    canViewLoRaMesh: hasFeatureAccess(userRole, FEATURES.LORA_MESH),
    canViewNetworkDiagnostics: hasFeatureAccess(userRole, FEATURES.NETWORK_DIAGNOSTICS),
  };
};
