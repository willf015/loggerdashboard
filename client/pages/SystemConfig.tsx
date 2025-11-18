import React from 'react';
import SystemConfigContent from '@/components/views/SystemConfigContent';
import { AppHeader } from '@/components/AppHeader';
import { AppLayout } from '@/components/AppLayout';

export default function SystemConfig() {
  return (
    <AppLayout>
      <div className="bg-gradient-to-br from-slate-50 to-blue-50 dark:from-slate-900 dark:to-slate-800 flex-1 flex flex-col">
        <AppHeader
          title="System Configuration"
          subtitle="Manage system settings and configurations"
          backTo="/"
          showBack={true}
        />

        {/* Main Content */}
        <div className="max-w-7xl mx-auto px-6 py-6 pt-32 md:pt-20 flex-1">
          <SystemConfigContent />
        </div>
      </div>
    </AppLayout>
  );
}
