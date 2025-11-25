import type { UnitIPConfig } from 'system-view';

interface MessageSchedulerTabProps {
  unitId: string;
  unitIPConfig: UnitIPConfig | null;
}

export function MessageSchedulerTab({
  unitId,
  unitIPConfig,
}: MessageSchedulerTabProps) {
  return (
    <div className="space-y-6">
      <p className="text-slate-500">Message Scheduler - Coming soon</p>
    </div>
  );
}
