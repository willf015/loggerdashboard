import { TransmissionSchedule } from '@/system-view/types';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { TrendingUp, Calendar } from 'lucide-react';

interface ScheduleForecastProps {
  schedule: TransmissionSchedule | null;
  onHoursChange?: (hours: number) => void;
}

const HOUR_OPTIONS = [12, 24, 48, 72, 168];

function formatDateTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    return date.toLocaleString();
  } catch {
    return isoString;
  }
}

function formatRelativeTime(isoString: string): string {
  try {
    const date = new Date(isoString);
    const now = new Date();
    const diff = (date.getTime() - now.getTime()) / 1000; // seconds

    if (diff < 0) {
      return 'in the past';
    } else if (diff < 60) {
      return `in ${Math.round(diff)}s`;
    } else if (diff < 3600) {
      return `in ${Math.round(diff / 60)}m`;
    } else if (diff < 86400) {
      return `in ${Math.round(diff / 3600)}h`;
    } else {
      return `in ${Math.round(diff / 86400)}d`;
    }
  } catch {
    return isoString;
  }
}

function getTriggerLabel(reason: string): string {
  return reason
    .replace(/_/g, ' ')
    .replace(/\b\w/g, l => l.toUpperCase());
}

export function ScheduleForecast({ schedule, onHoursChange }: ScheduleForecastProps) {
  if (!schedule) {
    return null;
  }

  const currentHours = schedule.forecast_hours;

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5" />
            Transmission Schedule
          </CardTitle>
          <CardDescription>
            Forecast for next {schedule.forecast_hours} hours
            {schedule.forecast_start && (
              <span>
                {' '}
                (until {new Date(schedule.forecast_end).toLocaleDateString()})
              </span>
            )}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Hour Selector */}
          <div className="flex flex-wrap gap-2">
            {HOUR_OPTIONS.map(hours => (
              <Button
                key={hours}
                onClick={() => onHoursChange?.(hours)}
                variant={currentHours === hours ? 'default' : 'outline'}
                size="sm"
              >
                {hours}h
              </Button>
            ))}
          </div>

          {/* Summary Stats */}
          {schedule.summary && (
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                <p className="text-xs text-slate-600 dark:text-slate-400">Total Transmissions</p>
                <p className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                  {schedule.summary.total_transmissions}
                </p>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                <p className="text-xs text-slate-600 dark:text-slate-400">Per Hour</p>
                <p className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                  {schedule.summary.transmissions_per_hour.toFixed(1)}
                </p>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                <p className="text-xs text-slate-600 dark:text-slate-400">Active Channels</p>
                <p className="text-xl font-semibold text-slate-900 dark:text-slate-100">
                  {schedule.summary.channels_active}
                </p>
              </div>
              <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-lg">
                <p className="text-xs text-slate-600 dark:text-slate-400">Comm Devices</p>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {schedule.summary.comm_devices.join(', ')}
                </p>
              </div>
            </div>
          )}

          {/* Transmission Timeline */}
          {schedule.scheduled_transmissions.length > 0 ? (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 sticky top-0">
                Upcoming Transmissions
              </p>
              {schedule.scheduled_transmissions.map((transmission, idx) => (
                <div key={idx} className="border border-slate-200 dark:border-slate-700 rounded-lg p-3 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {transmission.rule_name}
                      </h4>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        Channel: <span className="font-mono">{transmission.channel}</span>
                      </p>
                    </div>
                    <span className="text-xs px-2 py-1 bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 rounded whitespace-nowrap">
                      {transmission.transmission_mode}
                    </span>
                  </div>

                  {transmission.scheduled_times.length > 0 && (
                    <div className="space-y-1">
                      {transmission.scheduled_times.slice(0, 3).map((time, timeIdx) => (
                        <div
                          key={timeIdx}
                          className="text-xs p-2 bg-slate-100 dark:bg-slate-800 rounded flex items-center justify-between"
                        >
                          <div>
                            <p className="font-medium text-slate-900 dark:text-slate-100">
                              {formatDateTime(time.timestamp)}
                            </p>
                            <p className="text-slate-600 dark:text-slate-400">
                              {formatRelativeTime(time.timestamp)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-slate-600 dark:text-slate-400">
                              {getTriggerLabel(time.reason)}
                            </p>
                            <p className="font-semibold text-slate-900 dark:text-slate-100">
                              ~{time.estimated_message_count} msgs
                            </p>
                          </div>
                        </div>
                      ))}
                      {transmission.scheduled_times.length > 3 && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 italic px-2">
                          +{transmission.scheduled_times.length - 3} more...
                        </p>
                      )}
                    </div>
                  )}

                  <div className="text-xs text-slate-600 dark:text-slate-400 mt-2 flex items-center justify-between">
                    <span>Interval: {transmission.transmission_interval_seconds}s</span>
                    <span>Target: {transmission.target_comm}</span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-8 bg-slate-50 dark:bg-slate-800 rounded-lg border border-dashed border-slate-300 dark:border-slate-600 text-center">
              <Calendar className="w-8 h-8 text-slate-400 mx-auto mb-2" />
              <p className="text-slate-500 dark:text-slate-400">No scheduled transmissions in this period</p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
