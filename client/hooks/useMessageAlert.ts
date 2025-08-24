import { useState, useEffect, useRef } from 'react';

interface UnitStatus {
  id: string;
  lastMessageTime: string;
  lastServerTime: string;
  messageCount: number;
  lastMessageType: string;
  type: 'drifter' | 'buoy' | 'shore-station';
}

// Track which units have active alerts and their timestamp
interface UnitAlert {
  unitId: string;
  timestamp: number;
  isActive: boolean;
}

// Hook to detect new messages and trigger visual effects
export const useMessageAlert = (reportedUnits: Map<string, UnitStatus>) => {
  const [activeAlerts, setActiveAlerts] = useState<Map<string, UnitAlert>>(new Map());
  const previousUnitsRef = useRef<Map<string, UnitStatus>>(new Map());
  const alertTimeoutRef = useRef<Map<string, NodeJS.Timeout>>(new Map());

  useEffect(() => {
    const currentUnits = reportedUnits;
    const previousUnits = previousUnitsRef.current;
    const now = Date.now();

    console.log(`🔍 [MESSAGE ALERT CHECK]`, new Date().toLocaleTimeString(), `- Checking ${currentUnits.size} current units vs ${previousUnits.size} previous units`);

    // Check for new messages by comparing message counts and timestamps
    currentUnits.forEach((currentUnit, unitId) => {
      const previousUnit = previousUnits.get(unitId);
      
      // Detect new message if:
      // 1. Unit didn't exist before (new unit), OR
      // 2. Message count increased, OR  
      // 3. Last message time changed
      const hasNewMessage = !previousUnit || 
        currentUnit.messageCount > previousUnit.messageCount ||
        currentUnit.lastServerTime !== previousUnit.lastServerTime;

      if (hasNewMessage && previousUnit) { // Only trigger for existing units getting new messages
        console.log(`🔔 [MESSAGE ALERT] ${new Date().toLocaleTimeString()} - New message detected for unit ${unitId}:`, {
          previousCount: previousUnit?.messageCount || 0,
          currentCount: currentUnit.messageCount,
          previousTime: previousUnit?.lastServerTime,
          currentTime: currentUnit.lastServerTime,
          timeDiff: new Date(currentUnit.lastServerTime).getTime() - new Date(previousUnit.lastServerTime).getTime()
        });
        console.log(`✨ [VISUAL EFFECT] Triggering glow/ripple effect for unit ${unitId}`);

        // Clear any existing timeout for this unit
        const existingTimeout = alertTimeoutRef.current.get(unitId);
        if (existingTimeout) {
          clearTimeout(existingTimeout);
        }

        // Add/update alert for this unit
        setActiveAlerts(prev => {
          const newAlerts = new Map(prev);
          newAlerts.set(unitId, {
            unitId,
            timestamp: now,
            isActive: true
          });
          return newAlerts;
        });

        // Set timeout to remove alert after animation duration (3 seconds)
        const timeout = setTimeout(() => {
          console.log(`⏰ [VISUAL EFFECT] Ending glow/ripple effect for unit ${unitId} after 3s`);
          setActiveAlerts(prev => {
            const newAlerts = new Map(prev);
            const alert = newAlerts.get(unitId);
            if (alert) {
              newAlerts.set(unitId, { ...alert, isActive: false });
              // Remove completely after fade out (additional 1 second)
              setTimeout(() => {
                console.log(`🗑️ [CLEANUP] Removing alert state for unit ${unitId}`);
                setActiveAlerts(prev => {
                  const finalAlerts = new Map(prev);
                  finalAlerts.delete(unitId);
                  return finalAlerts;
                });
              }, 1000);
            }
            return newAlerts;
          });

          alertTimeoutRef.current.delete(unitId);
        }, 3000);

        alertTimeoutRef.current.set(unitId, timeout);
      }
    });

    // Update the previous units reference
    previousUnitsRef.current = new Map(currentUnits);

    // Cleanup timeouts when component unmounts
    return () => {
      alertTimeoutRef.current.forEach(timeout => clearTimeout(timeout));
    };
  }, [reportedUnits]);

  // Helper function to check if unit has active alert
  const hasActiveAlert = (unitId: string): boolean => {
    const alert = activeAlerts.get(unitId);
    return alert?.isActive === true;
  };

  // Helper function to get alert timestamp
  const getAlertTimestamp = (unitId: string): number | null => {
    const alert = activeAlerts.get(unitId);
    return alert?.timestamp || null;
  };

  // Helper function to get alert age in milliseconds
  const getAlertAge = (unitId: string): number | null => {
    const timestamp = getAlertTimestamp(unitId);
    return timestamp ? Date.now() - timestamp : null;
  };

  return {
    activeAlerts,
    hasActiveAlert,
    getAlertTimestamp,
    getAlertAge
  };
};
