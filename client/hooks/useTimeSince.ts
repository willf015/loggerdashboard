import { useState, useEffect } from 'react';

// Format time since last message in natural readable format
const formatTimeSince = (timestamp: string): string => {
  const now = new Date();
  const lastTime = new Date(timestamp);
  const diffMs = now.getTime() - lastTime.getTime();

  if (diffMs < 0) return '0 seconds';

  const totalSeconds = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  // Build time string showing only relevant units
  const parts = [];

  if (days > 0) parts.push(`${days} day${days > 1 ? 's' : ''}`);
  if (hours > 0) parts.push(`${hours} hour${hours > 1 ? 's' : ''}`);
  if (minutes > 0) parts.push(`${minutes} min`);
  if (seconds > 0 || parts.length === 0) parts.push(`${seconds} sec`);

  // Return only the 2 most significant time factors
  if (days > 0) {
    // For days: show "x day x hour" (no minutes)
    return parts.slice(0, 2).join(' ');
  } else if (hours > 0) {
    // For hours: show "x hour x min" (no seconds)
    return parts.slice(0, 2).join(' ');
  } else if (minutes > 0) {
    // For minutes: show "x min x sec"
    return parts.slice(0, 2).join(' ');
  } else {
    // For seconds only: show "x seconds"
    return `${seconds} second${seconds !== 1 ? 's' : ''}`;
  }
};

// Custom hook that returns live updating "time since" string
export const useTimeSince = (timestamp: string): string => {
  const [timeSince, setTimeSince] = useState<string>(() => formatTimeSince(timestamp));
  const [forceUpdate, setForceUpdate] = useState<number>(0);

  useEffect(() => {
    // Update immediately on mount
    const initialValue = formatTimeSince(timestamp);
    setTimeSince(initialValue);
    setForceUpdate(prev => prev + 1); // Force component re-render
    console.log(`⏰ Timer initialized for ${timestamp}: ${initialValue}`);

    // Set up interval to update every second
    const interval = setInterval(() => {
      const newValue = formatTimeSince(timestamp);
      setTimeSince(newValue);
      setForceUpdate(prev => prev + 1); // Force component re-render
      console.log(`⏰ Timer updated for ${timestamp}: ${newValue}`);
    }, 1000);

    // Cleanup interval on unmount or timestamp change
    return () => {
      console.log(`⏰ Timer cleanup for ${timestamp}`);
      clearInterval(interval);
    };
  }, [timestamp]);

  return timeSince;
};

// Custom hook that returns the time difference in milliseconds (for color coding)
export const useTimeDifference = (timestamp: string): number => {
  const [timeDiff, setTimeDiff] = useState<number>(() => Date.now() - new Date(timestamp).getTime());

  useEffect(() => {
    // Update immediately on mount
    setTimeDiff(Date.now() - new Date(timestamp).getTime());

    // Set up interval to update every second
    const interval = setInterval(() => {
      setTimeDiff(Date.now() - new Date(timestamp).getTime());
    }, 1000);

    // Cleanup interval on unmount or timestamp change
    return () => clearInterval(interval);
  }, [timestamp]);

  return timeDiff;
};
