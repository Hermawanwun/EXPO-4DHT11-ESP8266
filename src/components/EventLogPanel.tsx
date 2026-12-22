import { Trash2 } from 'lucide-react';
import type { EventKind, EventLogEntry } from '../types';

interface EventLogPanelProps {
  events: EventLogEntry[];
  onClear: () => void;
}

const KIND_META: Record<EventKind, { label: string; className: string }> = {
  fan: { label: 'Kipas', className: 'text-blue-700' },
  alert: { label: 'Peringatan', className: 'text-amber-700' },
  mode: { label: 'Mode', className: 'text-slate-700' },
  threshold: { label: 'Batas Suhu', className: 'text-slate-700' },
  connection: { label: 'Koneksi', className: 'text-emerald-700' },
};

export function EventLogPanel({ events, onClear }: EventLogPanelProps) {
  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Log Kejadian</h2>
          <p className="text-xs text-slate-500">
            Riwayat perubahan status kipas, batas suhu, mode kontrol, dan koneksi ESP8266
          </p>
        </div>

        {events.length > 0 && (
          <button
            type="button"
            onClick={onClear}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            Bersihkan Log
          </button>
        )}
      </div>

      {events.length === 0 ? (
        <div className="rounded-md border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-xs text-slate-500">
          Belum ada kejadian tercatat. Perubahan status kipas, suhu di atas batas, dan koneksi perangkat akan muncul otomatis di sini.
        </div>
      ) : (
        <div className="max-h-72 overflow-y-auto border-t border-slate-100">
          <ul className="divide-y divide-slate-100 text-xs">
            {events.map((ev) => {
              const meta = KIND_META[ev.kind];
              const isOfflineMsg =
                ev.kind === 'connection' && ev.message.toLowerCase().includes('offline');
              const labelClass = isOfflineMsg ? 'text-rose-700' : meta.className;

              return (
                <li
                  key={ev.id}
                  className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-2.5"
                >
                  <span className="shrink-0 font-mono tabular-nums text-slate-400">
                    {ev.timestamp}
                  </span>
                  <span className={`w-20 shrink-0 font-medium ${labelClass}`}>
                    {meta.label}
                  </span>
                  <span className="min-w-0 flex-1 text-slate-700">{ev.message}</span>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}
