import React, { useMemo, useState } from 'react';
import { Bell, Check, Trash2, X } from 'lucide-react';
import type { AlertRecord, AlertSeverity } from '../types.ts';
import { formatTime } from '../utils/api.ts';

interface AlertDrawerProps {
  open: boolean;
  alerts: AlertRecord[];
  onClose: () => void;
  onMarkRead: (id: string) => void;
  onClearRead: () => void;
}

export const AlertDrawer: React.FC<AlertDrawerProps> = ({
  open,
  alerts,
  onClose,
  onMarkRead,
  onClearRead,
}) => {
  const [severityFilter, setSeverityFilter] = useState<'ALL' | AlertSeverity>('ALL');

  const filtered = useMemo(() => {
    if (severityFilter === 'ALL') return alerts;
    return alerts.filter((a) => a.severity === severityFilter);
  }, [alerts, severityFilter]);

  const unreadCount = alerts.filter((a) => !a.read).length;
  const readCount = alerts.length - unreadCount;

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/60" role="dialog" aria-label="Alert Notification Centre">
      <div className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-[#0A101B]">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Bell className="h-4 w-4 text-cyan-400" />
            <h2 className="font-display text-base font-semibold text-white">Alert & Notification Centre</h2>
            <span className="font-mono text-xs text-slate-400">· {unreadCount} unread</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white transition-colors"
            aria-label="Close alerts"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 px-5 py-3">
          <div className="flex items-center gap-1 rounded-lg bg-[#0F1726] p-1 border border-slate-800">
            {(['ALL', 'Critical', 'High', 'Medium', 'Low'] as const).map((sev) => (
              <button
                key={sev}
                type="button"
                onClick={() => setSeverityFilter(sev)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  severityFilter === sev
                    ? 'bg-cyan-500/15 text-cyan-300'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {sev}
              </button>
            ))}
          </div>
          <button
            type="button"
            disabled={readCount === 0}
            onClick={onClearRead}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Read
          </button>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-slate-800/70">
          {filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
              <Bell className="h-8 w-8 text-slate-600 mb-3" />
              <p className="text-sm font-medium text-slate-300">No alerts match this filter</p>
              <p className="mt-1 text-xs text-slate-500">
                Real-time simulation alerts for victims, hazards, obstacles, and battery will appear here.
              </p>
            </div>
          ) : (
            filtered.map((alert) => {
              const sevColor =
                alert.severity === 'Critical'
                  ? 'text-red-400'
                  : alert.severity === 'High'
                    ? 'text-amber-400'
                    : alert.severity === 'Medium'
                      ? 'text-cyan-400'
                      : 'text-emerald-400';

              return (
                <div
                  key={alert.id}
                  className={`px-5 py-3.5 transition-colors ${
                    alert.read ? 'bg-transparent opacity-70' : 'bg-slate-900/40'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 text-xs">
                        <span className={`font-semibold ${sevColor}`}>
                          {alert.severity === 'Critical' ? '✖' : alert.severity === 'High' ? '▲' : '●'}{' '}
                          {alert.severity}
                        </span>
                        <span className="text-slate-600">·</span>
                        <span className="font-medium text-slate-200 truncate">{alert.category}</span>
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{alert.description}</p>
                      <div className="mt-2 flex items-center gap-2 font-mono text-[11px] text-slate-500">
                        <span>{formatTime(alert.timestamp)}</span>
                        <span>·</span>
                        <span>Grid {alert.location}</span>
                        <span>·</span>
                        <span>{alert.read ? 'Acknowledged' : 'Unread'}</span>
                      </div>
                    </div>

                    {!alert.read && (
                      <button
                        type="button"
                        onClick={() => onMarkRead(alert.id)}
                        className="rounded-md border border-slate-700 bg-slate-800/80 p-1.5 text-slate-300 hover:border-cyan-500/50 hover:text-cyan-300 transition-colors shrink-0"
                        title="Mark as read"
                        aria-label="Mark alert as read"
                      >
                        <Check className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
