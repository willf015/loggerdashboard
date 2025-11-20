import React, { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppHeader } from '@/components/AppHeader';
import { AppLayout } from '@/components/AppLayout';
import { MessageTimeline } from '@/components/dashboard/MessageTimeline';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowRight } from 'lucide-react';

interface Source {
  sourceId: string;
  sourceUrl: string;
  lastUpdate: number;
  nodeCount: number;
  messageCount: number;
  hasNetworkStats: boolean;
}

export default function NetworkView() {
  const navigate = useNavigate();
  const [recentMessages, setRecentMessages] = useState<any[]>([]);
  const [aggregatorSources, setAggregatorSources] = useState<Source[]>([]);
  const [loadingSources, setLoadingSources] = useState(false);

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

  // Fetch aggregator sources
  const fetchAggregatorSources = useCallback(async () => {
    setLoadingSources(true);
    try {
      const response = await fetch('/api/aggregator/sources');
      if (response.ok) {
        const data = await response.json();
        setAggregatorSources(data.sources || []);
      }
    } catch (error) {
      console.error('Failed to fetch aggregator sources:', error);
    } finally {
      setLoadingSources(false);
    }
  }, []);

  useEffect(() => {
    fetchRecentMessages();
    fetchAggregatorSources();
    const interval = setInterval(() => {
      fetchRecentMessages();
    }, 5000); // Refresh every 5 seconds
    const aggregatorInterval = setInterval(() => {
      fetchAggregatorSources();
    }, 30000); // Refresh aggregator sources every 30 seconds
    return () => {
      clearInterval(interval);
      clearInterval(aggregatorInterval);
    };
  }, [fetchRecentMessages, fetchAggregatorSources]);

  return (
    <AppLayout>
      <div className="bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800 flex-1 flex flex-col">
        <AppHeader
          title="Network View"
          subtitle="Real-time message timeline across all units"
          backTo="/"
          showBack={true}
        />
        <div className="pt-32 md:pt-20 px-6 pb-6 flex-1 overflow-y-auto space-y-6">
          {/* Mesh Aggregator Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
                Mesh Aggregator
              </h2>
            </div>

            {loadingSources ? (
              <div className="text-center py-6 text-slate-600 dark:text-slate-400">
                Loading sources...
              </div>
            ) : aggregatorSources.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {aggregatorSources.slice(0, 3).map(source => (
                  <Card
                    key={source.sourceId}
                    className="hover:shadow-md transition-shadow"
                  >
                    <CardHeader className="pb-3">
                      <CardTitle className="text-sm font-medium">{source.sourceId}</CardTitle>
                      <div className="text-xs text-slate-600 dark:text-slate-400 truncate">
                        {source.sourceUrl}
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span className="text-slate-600 dark:text-slate-400">Nodes:</span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {source.nodeCount}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600 dark:text-slate-400">Messages:</span>
                        <span className="font-bold text-slate-900 dark:text-white">
                          {source.messageCount}
                        </span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            ) : (
              <div className="text-center py-6 text-slate-600 dark:text-slate-400">
                No aggregator sources available
              </div>
            )}
          </div>

          {/* Message Timeline Section */}
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-white mb-3">
              Message Timeline
            </h2>
            <MessageTimeline messages={recentMessages} />
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
