import { Fan, Wifi, WifiOff } from 'lucide-react';
import {
  OFFLINE_TIMEOUT_MS,
  type ContainerConfig,
  type ContainerState,
  type ControlMode,
} from '../types';

interface ContainerCardProps {
  config: ContainerConfig;
  state: ContainerState;
  nowMs: number;
  controlsDisabled: boolean;
  onModeChange: (id: number, mode: ControlMode) => void;
  onToggleFan: (id: number) => void;
  onThresholdOnChange: (id: number, value: number) => void;
  onThresholdOffChange: (id: number, value: number) => void;
}

function formatElapsed(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  if (sec < 5) return 'baru saja';
  if (sec < 60) return `${sec} dtk lalu`;
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} mnt lalu`;
  const hr = Math.floor(min / 60);
  return `${hr} jam lalu`;
}

export function ContainerCard({
  config,
  state,
  nowMs,
  controlsDisabled,
  onModeChange,
  onToggleFan,
  onThresholdOnChange,
  onThresholdOffChange,
}: ContainerCardProps) {
  const hasReading = state.temperature !== null || state.humidity !== null;
  const elapsedMs = state.lastSeenAt !== null ? nowMs - state.lastSeenAt : null;
  const isOnline =
    state.lastSeenAt !== null && elapsedMs !== null && elapsedMs <= OFFLINE_TIMEOUT_MS;
  const isOffline =
    state.lastSeenAt !== null && elapsedMs !== null && elapsedMs > OFFLINE_TIMEOUT_MS;

  const isOverThreshold =
    state.temperature !== null && state.temperature >= state.thresholdOn;
  const diff = Number((state.thresholdOn - state.thresholdOff).toFixed(1));

  const statusText = isOffline
    ? 'Offline'
    : !hasReading
      ? 'Menunggu sensor'
      : state.fanOn
        ? 'Pendinginan aktif'
        : isOverThreshold
          ? 'Di atas batas'
          : 'Normal';

  const statusClass = isOffline
    ? 'text-rose-700'
    : !hasReading
      ? 'text-slate-400'
      : state.fanOn
        ? 'text-blue-700'
        : isOverThreshold
          ? 'text-amber-700'
          : 'text-emerald-700';

  return (
    <article className="flex flex-col rounded-lg border border-slate-200 bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className="inline-block h-2.5 w-2.5 shrink-0 rounded-[2px]"
              style={{ backgroundColor: config.color }}
              aria-hidden="true"
            />
            <h3 className="text-base font-semibold text-slate-900">{config.name}</h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-500">
            {config.sensorName} ({config.sensorPinLabel}) · Relay IN{config.relayChannel} (
            {config.relayPinLabel})
          </p>
        </div>

        <span className={`shrink-0 whitespace-nowrap font-mono text-xs font-medium ${statusClass}`}>
          {statusText}
        </span>
      </div>

      {/* Heartbeat indicator */}
      <div className="mt-3 flex items-center gap-1.5 text-xs">
        {isOnline ? (
          <>
            <Wifi className="h-3.5 w-3.5 shrink-0 text-emerald-600" aria-hidden="true" />
            <span className="font-mono text-emerald-700">
              Online · {elapsedMs !== null ? formatElapsed(elapsedMs) : 'baru saja'}
            </span>
          </>
        ) : isOffline ? (
          <>
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-rose-600" aria-hidden="true" />
            <span className="font-mono text-rose-700">
              Offline · data terakhir {elapsedMs !== null ? formatElapsed(elapsedMs) : '—'}
            </span>
          </>
        ) : (
          <>
            <WifiOff className="h-3.5 w-3.5 shrink-0 text-slate-300" aria-hidden="true" />
            <span className="font-mono text-slate-400">Belum ada heartbeat dari sensor</span>
          </>
        )}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-4 border-y border-slate-100 py-4">
        <div>
          <p className="text-xs text-slate-500">Suhu</p>
          <p className="mt-1 font-mono text-3xl font-semibold leading-none tabular-nums text-slate-900">
            {state.temperature !== null ? state.temperature.toFixed(1) : '—'}
            {state.temperature !== null && (
              <span className="ml-1 text-sm font-normal text-slate-400">°C</span>
            )}
          </p>
        </div>
        <div>
          <p className="text-xs text-slate-500">Kelembapan</p>
          <p className="mt-1 font-mono text-3xl font-semibold leading-none tabular-nums text-slate-900">
            {state.humidity !== null ? Math.round(state.humidity) : '—'}
            {state.humidity !== null && (
              <span className="ml-1 text-sm font-normal text-slate-400">%</span>
            )}
          </p>
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <Fan
            className={`h-5 w-5 shrink-0 transition-colors ${
              state.fanOn ? 'fan-spinning text-blue-600' : 'text-slate-300'
            }`}
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-slate-800">{config.fanName}</p>
            <p className="font-mono text-xs text-slate-500">
              Relay {state.fanOn ? 'ON' : 'OFF'} · {state.mode === 'auto' ? 'Otomatis' : 'Manual'}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center rounded-md bg-slate-100 p-0.5">
          <button
            type="button"
            disabled={controlsDisabled}
            onClick={() => onModeChange(config.id, 'auto')}
            className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
              state.mode === 'auto'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Otomatis
          </button>
          <button
            type="button"
            disabled={controlsDisabled}
            onClick={() => onModeChange(config.id, 'manual')}
            className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-50 ${
              state.mode === 'manual'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Manual
          </button>
        </div>
      </div>

      {/* Dual sliders: independent ON & OFF temperature setpoints */}
      <div className="mt-4 space-y-3 border-t border-slate-100 pt-4">
        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor={`threshold-on-${config.id}`} className="font-medium text-slate-700">
              Suhu kipas ON
            </label>
            <span className="font-mono tabular-nums text-blue-700">
              ≥ {state.thresholdOn.toFixed(1)}°C
            </span>
          </div>
          <input
            id={`threshold-on-${config.id}`}
            type="range"
            min={18.5}
            max={45}
            step={0.5}
            disabled={controlsDisabled}
            value={state.thresholdOn}
            onChange={(e) => onThresholdOnChange(config.id, parseFloat(e.target.value))}
            className="mt-1.5 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-blue-600 disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs">
            <label htmlFor={`threshold-off-${config.id}`} className="font-medium text-slate-700">
              Suhu kipas OFF
            </label>
            <span className="font-mono tabular-nums text-slate-700">
              ≤ {state.thresholdOff.toFixed(1)}°C
            </span>
          </div>
          <input
            id={`threshold-off-${config.id}`}
            type="range"
            min={18}
            max={44.5}
            step={0.5}
            disabled={controlsDisabled}
            value={state.thresholdOff}
            onChange={(e) => onThresholdOffChange(config.id, parseFloat(e.target.value))}
            className="mt-1.5 h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-slate-600 disabled:cursor-not-allowed disabled:opacity-50"
          />
        </div>

        <p className="font-mono text-[11px] tabular-nums text-slate-400">
          Selisih (histeresis): {diff.toFixed(1)}°C
        </p>
      </div>

      <div className="mt-4 flex items-center gap-2 pt-1">
        {state.mode === 'manual' ? (
          <button
            type="button"
            disabled={controlsDisabled}
            onClick={() => onToggleFan(config.id)}
            className={`w-full whitespace-nowrap rounded-md px-3 py-2 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
              state.fanOn
                ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
                : 'bg-blue-600 text-white hover:bg-blue-700'
            }`}
          >
            {state.fanOn ? 'Matikan Kipas' : 'Nyalakan Kipas'}
          </button>
        ) : (
          <div className="w-full py-1 text-xs text-slate-400">
            Relay dikendalikan otomatis oleh ESP8266 sesuai batas ON/OFF
          </div>
        )}
      </div>
    </article>
  );
}
