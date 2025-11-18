import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Settings, Moon, Sun, LogOut, Menu, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GlobalSearch } from '@/components/ui/GlobalSearch';
import { useDarkModeContext } from '@/contexts/DarkModeContext';
import { UserMenu } from '@/components/auth/UserMenu';
import { useState, useEffect, useRef } from 'react';
import { useMessageCounter } from '@/hooks/useMessageCounter';

interface UnitStatus {
  id: string;
  type: 'drifter' | 'buoy' | 'shore-station';
}

const getUnitType = (unitId: string): 'drifter' | 'buoy' | 'shore-station' | null => {
  if (unitId.startsWith('1-')) return 'drifter';
  if (unitId.startsWith('2-')) return 'buoy';
  if (unitId.startsWith('3-')) return 'shore-station';
  if (unitId.toLowerCase().includes('drifter')) return 'drifter';
  if (unitId.toLowerCase().includes('shore') || unitId.toLowerCase().includes('station')) return 'shore-station';
  return 'buoy';
};

const isEquipmentUnit = (unitId: string): boolean => {
  const systemComponents = ['cloud_server', 'server_star', 'local_server', 'backend', 'database'];
  const isSystemComponent = systemComponents.some(comp =>
    unitId.toLowerCase().includes(comp)
  );
  return !isSystemComponent && unitId && unitId.length > 0;
};

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  showBack?: boolean;
  backTo?: string;
  rightContent?: React.ReactNode;
}

export function AppHeader({ title, subtitle, showBack = true, backTo = '/', rightContent }: AppHeaderProps) {
  const navigate = useNavigate();
  const { isDarkMode, toggleDarkMode } = useDarkModeContext();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const messageCounter = useMessageCounter(true);
  const [reportedUnits, setReportedUnits] = useState<Map<string, UnitStatus>>(new Map());
  const previousCountersRef = useRef<Map<string, any>>(new Map());

  useEffect(() => {
    if (messageCounter.counters.size === 0) {
      return;
    }

    const previousCounters = previousCountersRef.current;
    let hasChanges = messageCounter.counters.size !== previousCounters.size;

    if (!hasChanges) {
      for (const [unitId, counter] of messageCounter.counters.entries()) {
        const oldCounter = previousCounters.get(unitId);
        if (!oldCounter || counter.messageTime !== oldCounter.messageTime || counter.count !== oldCounter.count) {
          hasChanges = true;
          break;
        }
      }
    }

    if (!hasChanges) return;

    const unitMap = new Map<string, UnitStatus>();

    messageCounter.counters.forEach((counter, unitId) => {
      if (isEquipmentUnit(unitId)) {
        unitMap.set(unitId, {
          id: unitId,
          type: getUnitType(unitId) || 'buoy',
        });
      }
    });

    setReportedUnits(unitMap);
    previousCountersRef.current = new Map(messageCounter.counters);
  }, [messageCounter.lastUpdate]);

  return (
    <>
      {/* Desktop Header */}
      <div className="hidden md:block fixed top-0 left-0 right-0 z-50 bg-white/80 dark:bg-slate-900/80 backdrop-blur-sm border-b border-slate-200/60 dark:border-slate-700/60 px-6 py-4">
        <div className="flex items-center gap-6">
          {/* Left side - Back button and title */}
          <div className="flex items-center space-x-4 flex-shrink-0">
            {showBack && (
              <Button
                onClick={() => navigate(backTo)}
                variant="ghost"
                size="sm"
                className="flex items-center space-x-2"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </Button>
            )}
            <div>
              <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                {title}
              </h1>
              {subtitle && (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {/* Center - Global Search */}
          <div className="flex-1 max-w-md">
            <GlobalSearch units={reportedUnits} />
          </div>

          {/* Right side */}
          <div className="flex items-center gap-3 ml-auto">
            {rightContent && <div>{rightContent}</div>}
            <Button
              onClick={toggleDarkMode}
              variant="ghost"
              size="sm"
              className="flex items-center space-x-2"
              title="Toggle dark mode"
            >
              {isDarkMode ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
            </Button>
            <Button
              onClick={() => navigate('/settings')}
              variant="outline"
              size="sm"
              className="flex items-center space-x-2"
              title="Settings"
            >
              <Settings className="w-4 h-4" />
              <span>Settings</span>
            </Button>
            <UserMenu />
          </div>
        </div>
      </div>

      {/* Mobile Header */}
      <div className="md:hidden fixed top-0 left-0 right-0 z-50 bg-white dark:bg-slate-900 border-b border-slate-200/60 dark:border-slate-700/60 shadow-sm">
        <div className="px-3 py-3 border-b border-slate-200/60 dark:border-slate-700/60">
          <GlobalSearch units={reportedUnits} className="w-full" />
        </div>
        <div className="px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-2 flex-1">
              {showBack && (
                <Button
                  onClick={() => navigate(backTo)}
                  variant="ghost"
                  size="sm"
                  className="p-0 h-auto"
                >
                  <ArrowLeft className="w-4 h-4" />
                </Button>
              )}
              <div className="flex-1">
                <h1 className="text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                  {title}
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Button
                onClick={toggleDarkMode}
                variant="ghost"
                size="sm"
                className="p-0 h-auto"
              >
                {isDarkMode ? (
                  <Sun className="w-4 h-4" />
                ) : (
                  <Moon className="w-4 h-4" />
                )}
              </Button>
              <Button
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                variant="ghost"
                size="sm"
                className="p-0 h-auto"
              >
                {mobileMenuOpen ? (
                  <X className="w-4 h-4" />
                ) : (
                  <Menu className="w-4 h-4" />
                )}
              </Button>
            </div>
          </div>

          {/* Mobile menu dropdown */}
          {mobileMenuOpen && (
            <div className="mt-3 pt-3 border-t border-slate-200 dark:border-slate-700 space-y-2">
              {rightContent && <div className="text-sm">{rightContent}</div>}
              <Button
                onClick={() => {
                  navigate('/settings');
                  setMobileMenuOpen(false);
                }}
                variant="ghost"
                size="sm"
                className="w-full justify-start text-sm"
              >
                <Settings className="w-4 h-4 mr-2" />
                Settings
              </Button>
              <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                <UserMenu />
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
