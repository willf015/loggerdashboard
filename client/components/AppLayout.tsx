import React, { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Database, FileText, Cog, Map as MapIcon, Grid3X3, Network, Lock, Wrench } from 'lucide-react';
import MenuButton from '@/components/ui/MenuButton';
import { useAuth } from '@/hooks/useAuth';

interface AppLayoutProps {
  children: ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.username === 'tide' || user?.username === 'admin';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/30 to-purple-50/30 dark:from-slate-900 dark:via-slate-800 dark:to-slate-900 flex overflow-x-hidden">
      {/* Left Sidebar */}
      <aside className="hidden md:flex group fixed left-0 top-0 h-full z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border-r border-slate-200/60 dark:border-slate-700/60 flex-col transition-all duration-300 w-16 hover:w-64" aria-label="Primary navigation">
        {/* Navigation */}
        <nav className="flex-1 p-2 pt-20">
          <div className="space-y-2">
            <MenuButton label="Dashboard" icon={<Database className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/')} />

            <MenuButton label="Unit View" icon={<Grid3X3 className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/unit-view')} />

            <MenuButton label="Map View" icon={<MapIcon className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/map-view')} />

            <MenuButton label="Network View" icon={<Network className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/network-view')} />

            <MenuButton label="Unit Builder" icon={<Wrench className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/unit-builder')} />

            <MenuButton label="All Logs" icon={<FileText className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/all-logs')} />

            <MenuButton label="Mesh Aggregator" icon={<Network className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/meshtastic-aggregator')} />

            <MenuButton label="System Config" icon={<Cog className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/system-config')} />

            {isAdmin && (
              <MenuButton label="Page Permissions" icon={<Lock className="w-5 h-5 flex-shrink-0" />} onClick={() => navigate('/page-permissions')} />
            )}
          </div>
        </nav>

        {/* Sidebar Footer - Status Indicator */}
        <div className="p-2 border-t border-slate-200/60 dark:border-slate-700/60">
          <div className="relative group/status">
            <div className="flex items-center justify-center hover:justify-start space-x-2 p-2">
              <div className="w-3 h-3 rounded-full flex-shrink-0 bg-green-500"></div>
              <div className="opacity-0 hover:opacity-100 transition-opacity duration-300 overflow-hidden">
                <span className="text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                  Connected
                </span>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col transition-all duration-300 md:ml-16 md:group-hover:ml-64 ml-0">
        {children}
      </div>
    </div>
  );
}
