import { useContext } from 'react';
import { useAuthContext } from '@/contexts/AuthContext';

/**
 * Hook to access auth context
 * Requires AuthProvider to be wrapping the component
 */
export function useAuth() {
  return useAuthContext();
}
