import React from 'react';
import MapViewContent from '@/components/views/MapViewContent';
import { AppHeader } from '@/components/AppHeader';
import { AppLayout } from '@/components/AppLayout';

export default function MapView() {
  return (
    <AppLayout>
      <div className="bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800 flex-1 flex flex-col">
        <AppHeader
          title="Map View"
          subtitle="Real-time unit tracking and monitoring"
          backTo="/"
          showBack={false}
        />
        <div className="pt-32 md:pt-20 flex-1">
          <MapViewContent showBack={false} />
        </div>
      </div>
    </AppLayout>
  );
}
