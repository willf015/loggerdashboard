import React, { useEffect, useState, useCallback } from 'react';
import { AppHeader } from '@/components/AppHeader';
import { AppLayout } from '@/components/AppLayout';
import { MessageTimeline } from '@/components/dashboard/MessageTimeline';

export default function NetworkView() {
  const [recentMessages, setRecentMessages] = useState<any[]>([]);

  // Fetch recent messages from all units
  const fetchRecentMessages = useCallback(async () => {
    try {
      const response = await fetch(`/api/influxdb/all-messages?timeRange=-24h&limit=1000`);
      if (response.ok) {
        const data = await response.json();
        if (data.success && data.results && data.results.length > 0) {
          const result = data.results[0];
          const columns = result.columns || [];

          // Convert array format to objects
          const messages = (result.values || []).map((row: any) => {
            const obj: any = {};
            columns.forEach((col: string, idx: number) => {
              obj[col] = row[idx];
            });
            return obj;
          });

          setRecentMessages(messages);
        }
      }
    } catch (error) {
      console.error('Failed to fetch recent messages:', error);
    }
  }, []);

  useEffect(() => {
    fetchRecentMessages();
    const interval = setInterval(() => {
      fetchRecentMessages();
    }, 5000); // Refresh every 5 seconds
    return () => clearInterval(interval);
  }, [fetchRecentMessages]);

  return (
    <AppLayout>
      <div className="bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800 flex-1 flex flex-col">
        <AppHeader
          title="Network View"
          subtitle="Real-time message timeline across all units"
          backTo="/"
          showBack={true}
        />
        <div className="pt-32 md:pt-20 px-6 pb-6 flex-1 overflow-y-auto">
          <MessageTimeline messages={recentMessages} />
        </div>
      </div>
    </AppLayout>
  );
}
