import React from 'react';
import { AlertCircle } from 'lucide-react';

interface UnitStatus {
  id: string;
  lastMessageTime: string; // Original device time
  lastServerTime: string;  // Flask server received time (more reliable)
  messageCount: number;
  lastMessageType: string;
  type: 'drifter' | 'buoy' | 'shore-station';
}

interface DashboardContentProps {
  error: string | null;
  reportedUnits: Map<string, UnitStatus>;
  logs: any[];
  currentTime?: number; // For live timer updates
  onUnitClick?: (unitId: string) => void;
}

// Format time since last message
const formatTimeSince = (timestamp: string): string => {
  const now = new Date();
  const lastTime = new Date(timestamp);
  const diffMs = now.getTime() - lastTime.getTime();

  if (diffMs < 0) return 'just now';

  const diffSeconds = Math.floor(diffMs / 1000);
  const diffMinutes = Math.floor(diffSeconds / 60);
  const diffHours = Math.floor(diffMinutes / 60);
  const diffDays = Math.floor(diffHours / 24);

  if (diffDays > 0) return `${diffDays}d ago`;
  if (diffHours > 0) return `${diffHours}h ago`;
  if (diffMinutes > 0) return `${diffMinutes}m ago`;
  if (diffSeconds > 30) return `${diffSeconds}s ago`;
  return 'just now';
};

interface UnitSectionProps {
  title: string;
  units: UnitStatus[];
  color: {
    bg: string;
    border: string;
    indicator: string;
    count: string;
  };
  icon: React.ReactNode;
  currentTime?: number;
  onUnitClick?: (unitId: string) => void;
}

function UnitSection({ title, units, color, icon, currentTime, onUnitClick }: UnitSectionProps) {
  if (units.length === 0) return null;

  return (
    <div className="mb-6 bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200/60 dark:border-slate-700/60 overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200/60 dark:border-slate-700/60">
        <div className="flex items-center space-x-3">
          {icon}
          <div>
            <h3 className="text-lg font-medium text-slate-900 dark:text-slate-100">
              {title}
            </h3>
            <div className="flex items-center space-x-2 mt-1">
              <div className={`w-3 h-3 rounded-full ${color.indicator}`}></div>
              <span className={`text-sm ${color.count}`}>
                {units.length} {units.length === 1 ? 'unit' : 'units'} active
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="p-6">
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 xl:grid-cols-8 gap-3">
          {units
            .sort((a, b) => a.id.localeCompare(b.id))
            .map((unit) => {
              const timeSince = formatTimeSince(unit.lastServerTime);
              const isRecent = new Date().getTime() - new Date(unit.lastServerTime).getTime() < 300000; // 5 minutes

              return (
                <div
                  key={unit.id}
                  onClick={() => onUnitClick?.(unit.id)}
                  className={`p-3 rounded-lg border-2 transition-all duration-500 cursor-pointer hover:shadow-lg hover:scale-105 ${color.bg} ${color.border}`}
                >
                  <div className="text-center">
                    <div className="text-xs font-medium mb-1 text-slate-600 dark:text-slate-300">
                      {unit.type.toUpperCase().replace('-', ' ')}
                    </div>
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {unit.id}
                    </div>
                    <div className={`w-3 h-3 rounded-full mx-auto mt-1 ${color.indicator} ${!isRecent ? 'opacity-50' : ''}`}></div>

                    {/* Time since last message */}
                    <div className={`text-xs mt-1 font-medium ${
                      isRecent
                        ? 'text-green-600 dark:text-green-400'
                        : 'text-amber-600 dark:text-amber-400'
                    }`}>
                      {timeSince}
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-400">
                      {unit.messageCount} msgs
                    </div>
                    <div className="text-xs text-slate-600 dark:text-slate-400 truncate" title={unit.lastMessageType}>
                      {unit.lastMessageType}
                    </div>
                  </div>
                </div>
              );
            })}
        </div>
      </div>
    </div>
  );
}

export default function DashboardContent({
  error,
  reportedUnits,
  logs,
  currentTime,
  onUnitClick
}: DashboardContentProps) {
  // Separate units by type
  const allUnits = Array.from(reportedUnits.values());
  const drifters = allUnits.filter(u => u.type === 'drifter');
  const buoys = allUnits.filter(u => u.type === 'buoy');
  const shoreStations = allUnits.filter(u => u.type === 'shore-station');

  return (
    <>
      {error && (
        <div className="mb-6 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-lg p-4">
          <div className="flex items-center">
            <AlertCircle className="w-5 h-5 text-red-500 mr-3" />
            <div>
              <h3 className="text-sm font-medium text-red-800 dark:text-red-300">Connection Error</h3>
              <p className="text-sm text-red-700 dark:text-red-400 mt-1">{error}</p>
            </div>
          </div>
        </div>
      )}

      {/* Equipment Status Sections */}
      {reportedUnits.size > 0 && (
        <div className="space-y-6">
          {/* Drifters Section */}
          <UnitSection
            title="Drifters"
            units={drifters}
            currentTime={currentTime}
            onUnitClick={onUnitClick}
            color={{
              bg: 'bg-green-50 dark:bg-green-900/20',
              border: 'border-green-200 dark:border-green-700',
              indicator: 'bg-green-500',
              count: 'text-slate-600 dark:text-slate-300'
            }}
            icon={<div className="w-8 h-8 bg-green-600 rounded-lg flex items-center justify-center flex-shrink-0"><span className="text-white font-bold text-sm">D</span></div>}
          />

          {/* Buoys Section */}
          <UnitSection
            title="Buoys"
            units={buoys}
            currentTime={currentTime}
            onUnitClick={onUnitClick}
            color={{
              bg: 'bg-blue-50 dark:bg-blue-900/20',
              border: 'border-blue-200 dark:border-blue-700',
              indicator: 'bg-blue-500',
              count: 'text-slate-600 dark:text-slate-300'
            }}
            icon={<div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center flex-shrink-0"><span className="text-white font-bold text-sm">B</span></div>}
          />

          {/* Shore Stations Section */}
          <UnitSection
            title="Shore Stations"
            units={shoreStations}
            currentTime={currentTime}
            onUnitClick={onUnitClick}
            color={{
              bg: 'bg-purple-50 dark:bg-purple-900/20',
              border: 'border-purple-200 dark:border-purple-700',
              indicator: 'bg-purple-500',
              count: 'text-slate-600 dark:text-slate-300'
            }}
            icon={<div className="w-8 h-8 bg-purple-600 rounded-lg flex items-center justify-center flex-shrink-0"><span className="text-white font-bold text-sm">S</span></div>}
          />
        </div>
      )}

      {/* Summary when no equipment units */}
      {reportedUnits.size === 0 && (
        <div className="mb-6 bg-slate-50 dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200/60 dark:border-slate-700/60 p-8 text-center">
          <div className="text-slate-500 dark:text-slate-400">
            <AlertCircle className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <h3 className="text-lg font-medium mb-2">No Equipment Units Detected</h3>
            <p className="text-sm">Waiting for drifters (1-xx), buoys (2-xx), or shore stations (3-xx) to report...</p>
          </div>
        </div>
      )}

      {/* Recent Messages */}
      <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm border border-slate-200/60 dark:border-slate-700/60 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200/60 dark:border-slate-700/60">
          <h2 className="text-lg font-medium text-slate-900 dark:text-slate-100">Recent Messages</h2>
        </div>
        {logs.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-700">
                <tr>
                  <th className="px-4 py-3 text-left font-medium text-slate-900 dark:text-slate-100">Time</th>
                  <th className="px-4 py-3 text-left font-medium text-slate-900 dark:text-slate-100">Unit</th>
                  <th className="px-4 py-3 text-left font-medium text-slate-900 dark:text-slate-100">Type</th>
                  <th className="px-4 py-3 text-left font-medium text-slate-900 dark:text-slate-100">Message</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-700">
                {logs.slice(0, 50).map((log, index) => (
                  <tr key={index} className="hover:bg-slate-50 dark:hover:bg-slate-700">
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {new Date(log.time).toLocaleTimeString()}
                    </td>
                    <td className="px-4 py-3 text-slate-900 dark:text-slate-100 font-medium">
                      {log.origin?.id || 'Unknown'}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {log.msg?.type_ || 'Unknown'}
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {JSON.stringify(log.msg)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="px-6 py-8 text-center text-slate-500 dark:text-slate-400">
            No messages received yet
          </div>
        )}
      </div>
    </>
  );
}
