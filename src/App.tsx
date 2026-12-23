import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, Trash2, Wifi, WifiOff } from 'lucide-react';
import { ContainerCard } from './components/ContainerCard';
import { EventLogPanel } from './components/EventLogPanel';
import { TemperatureChart } from './components/TemperatureChart';
import {
  DEFAULT_RTDB_URL,
  isValidRtdbUrl,
  normalizeRtdbUrl,
  subscribeRtdbConfig,
  subscribeRtdbContainers,
  updateRtdbContainer,
} from './firebase';
import {
  CONTAINER_CONFIGS,
  EMPTY_CONTAINERS,
  OFFLINE_TIMEOUT_MS,
  type ContainerState,
  type ControlMode,
  type EventKind,
  type EventLogEntry,
  type TelemetryPoint,
} from './types';

const MAX_HISTORY = 200;
const MAX_EVENTS = 60;

function formatTime(date: Date): string {
  return date.toLocaleTimeString('id-ID', {
    hour12: false,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function buildCsvFilename(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `expo-4dht11-riwayat-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.csv`;
}

const RTDB_URL = normalizeRtdbUrl(DEFAULT_RTDB_URL);

export default function App() {
  const [rtdbReady, setRtdbReady] = useState<boolean>(isValidRtdbUrl(RTDB_URL));
  const [containers, setContainers] = useState<ContainerState[]>(EMPTY_CONTAINERS);
  const [history, setHistory] = useState<TelemetryPoint[]>([]);
  const [events, setEvents] = useState<EventLogEntry[]>([]);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const eventSeqRef = useRef(0);
  const containersRef = useRef<ContainerState[]>(EMPTY_CONTAINERS);
  const prevContainersRef = useRef<ContainerState[] | null>(null);
  const prevDeviceOnlineRef = useRef<boolean | null>(null);
  const prevUpdatedAtRef = useRef<Record<number, number | null>>({});

  useEffect(() => {
    containersRef.current = containers;
  }, [containers]);

  const appendEvents = useCallback(
    (entries: Array<{ kind: EventKind; message: string }>) => {
      if (entries.length === 0) return;
      const timestamp = formatTime(new Date());
      setEvents((prev) => {
        const created: EventLogEntry[] = entries.map((e) => ({
          id: ++eventSeqRef.current,
          timestamp,
          kind: e.kind,
          message: e.message,
        }));
        const next = [...created.reverse(), ...prev];
        return next.length > MAX_EVENTS ? next.slice(0, MAX_EVENTS) : next;
      });
    },
    [],
  );

  // Tick lokal 1 detik untuk menghitung status Online / Offline ESP8266
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  // Pantau transisi status perangkat ESP8266 Online <-> Offline
  const lastGlobalSeenAt = containers.reduce<number | null>((latest, c) => {
    if (c.lastSeenAt === null) return latest;
    if (latest === null || c.lastSeenAt > latest) return c.lastSeenAt;
    return latest;
  }, null);

  const deviceIsOnline =
    lastGlobalSeenAt !== null && nowMs - lastGlobalSeenAt <= OFFLINE_TIMEOUT_MS;
  const deviceIsOffline =
    lastGlobalSeenAt !== null && nowMs - lastGlobalSeenAt > OFFLINE_TIMEOUT_MS;

  useEffect(() => {
    if (lastGlobalSeenAt === null) return;
    if (prevDeviceOnlineRef.current === null) {
      prevDeviceOnlineRef.current = deviceIsOnline;
      appendEvents([
        {
          kind: 'connection',
          message: deviceIsOnline
            ? 'NodeMCU ESP8266 Online — data sensor DHT11 diterima.'
            : 'NodeMCU ESP8266 Offline — tidak ada data baru lebih dari 15 detik.',
        },
      ]);
      return;
    }

    if (prevDeviceOnlineRef.current !== deviceIsOnline) {
      prevDeviceOnlineRef.current = deviceIsOnline;
      appendEvents([
        {
          kind: 'connection',
          message: deviceIsOnline
            ? 'NodeMCU ESP8266 kembali Online.'
            : 'NodeMCU ESP8266 Offline — tidak ada pembaruan lebih dari 15 detik.',
        },
      ]);
    }
  }, [deviceIsOnline, lastGlobalSeenAt, appendEvents]);

  // Subscribe real-time di latar belakang ke Firebase RTDB
  useEffect(() => {
    if (!isValidRtdbUrl(RTDB_URL)) {
      setRtdbReady(false);
      return;
    }

    prevContainersRef.current = null;
    prevDeviceOnlineRef.current = null;
    prevUpdatedAtRef.current = {};

    let unsubConfig: (() => void) | null = null;
    let unsubData: (() => void) | null = null;

    try {
      unsubConfig = subscribeRtdbConfig(RTDB_URL, () => {
        // Konfigurasi relay aktif di RTDB disinkronkan di latar belakang
      });

      unsubData = subscribeRtdbContainers(
        RTDB_URL,
        (records) => {
          const receivedAt = Date.now();
          const ts = formatTime(new Date(receivedAt));
          setRtdbReady(true);

          if (!records) {
            setContainers(EMPTY_CONTAINERS);
            containersRef.current = EMPTY_CONTAINERS;
            prevContainersRef.current = null;
            return;
          }

          const prev = containersRef.current;
          const next = prev.map((c) => {
            const rec = records[`c${c.id}`];
            if (!rec) return c;

            const temp =
              typeof rec.temperature === 'number' && Number.isFinite(rec.temperature)
                ? Number(rec.temperature.toFixed(1))
                : null;
            const hum =
              typeof rec.humidity === 'number' && Number.isFinite(rec.humidity)
                ? Math.round(rec.humidity)
                : null;
            const recUpdatedAt =
              typeof rec.updatedAt === 'number' ? rec.updatedAt : null;

            const prevUpdated = prevUpdatedAtRef.current[c.id];
            const hasSensorPayload = temp !== null || hum !== null;
            const sensorChanged =
              hasSensorPayload &&
              (prevUpdated === undefined ||
                recUpdatedAt !== prevUpdated ||
                temp !== c.temperature ||
                hum !== c.humidity);

            if (recUpdatedAt !== null) {
              prevUpdatedAtRef.current[c.id] = recUpdatedAt;
            }

            const nextThresholdOn =
              typeof rec.thresholdOn === 'number' ? rec.thresholdOn : c.thresholdOn;
            const nextHysteresis =
              typeof rec.hysteresis === 'number' && rec.hysteresis >= 0.5
                ? rec.hysteresis
                : c.hysteresis;
            const nextThresholdOff =
              typeof rec.thresholdOff === 'number'
                ? Math.min(nextThresholdOn - 0.5, rec.thresholdOff)
                : Number(Math.max(18, nextThresholdOn - nextHysteresis).toFixed(1));

            return {
              ...c,
              temperature: temp,
              humidity: hum,
              thresholdOn: nextThresholdOn,
              thresholdOff: Number(nextThresholdOff.toFixed(1)),
              hysteresis: Number((nextThresholdOn - nextThresholdOff).toFixed(1)),
              mode: rec.mode === 'manual' || rec.mode === 'auto' ? rec.mode : c.mode,
              fanOn: typeof rec.fanOn === 'boolean' ? rec.fanOn : c.fanOn,
              updatedAt: recUpdatedAt,
              lastSeenAt: sensorChanged ? receivedAt : c.lastSeenAt,
            };
          });

          containersRef.current = next;
          setContainers(next);

          const before = prevContainersRef.current;
          if (before) {
            const newLogs: Array<{ kind: EventKind; message: string }> = [];
            for (let i = 0; i < next.length; i++) {
              const a = before[i];
              const b = next[i];
              const label = CONTAINER_CONFIGS[i].name;

              if (
                b.temperature !== null &&
                b.temperature >= b.thresholdOn &&
                (a.temperature === null || a.temperature < a.thresholdOn)
              ) {
                newLogs.push({
                  kind: 'alert',
                  message: `${label} mencapai ${b.temperature.toFixed(1)}°C (melebihi batas ON ${b.thresholdOn.toFixed(1)}°C).`,
                });
              }

              if (a.fanOn !== b.fanOn) {
                newLogs.push({
                  kind: 'fan',
                  message: `Kipas ${b.id} ${b.fanOn ? 'ON' : 'OFF'} (mode ${b.mode === 'auto' ? 'Otomatis' : 'Manual'}).`,
                });
              }

              if (a.mode !== b.mode) {
                newLogs.push({
                  kind: 'mode',
                  message: `Mode ${label} diubah ke ${b.mode === 'auto' ? 'Otomatis' : 'Manual'}.`,
                });
              }

              if (a.thresholdOn !== b.thresholdOn || a.thresholdOff !== b.thresholdOff) {
                newLogs.push({
                  kind: 'threshold',
                  message: `Batas suhu ${label} diubah: ON ≥ ${b.thresholdOn.toFixed(1)}°C, OFF ≤ ${b.thresholdOff.toFixed(1)}°C.`,
                });
              }
            }
            if (newLogs.length > 0) {
              appendEvents(newLogs);
            }
          }
          prevContainersRef.current = next;

          const hasAnySensorValue = next.some(
            (c) => c.temperature !== null || c.humidity !== null,
          );

          if (hasAnySensorValue) {
            setHistory((hist) => {
              const lastTick = hist.length ? hist[hist.length - 1].tick : 0;
              const point: TelemetryPoint = {
                tick: lastTick + 1,
                timestamp: ts,
                temps: [
                  next[0].temperature,
                  next[1].temperature,
                  next[2].temperature,
                  next[3].temperature,
                ],
                humidities: [
                  next[0].humidity,
                  next[1].humidity,
                  next[2].humidity,
                  next[3].humidity,
                ],
                fans: [
                  next[0].fanOn,
                  next[1].fanOn,
                  next[2].fanOn,
                  next[3].fanOn,
                ],
              };
              const updated = [...hist, point];
              return updated.length > MAX_HISTORY
                ? updated.slice(updated.length - MAX_HISTORY)
                : updated;
            });
          }
        },
        (msg) => {
          setRtdbReady(false);
          appendEvents([{ kind: 'connection', message: msg }]);
        },
      );
    } catch (err) {
      setRtdbReady(false);
      appendEvents([
        {
          kind: 'connection',
          message: err instanceof Error ? err.message : 'Gagal terhubung ke server data.',
        },
      ]);
    }

    return () => {
      unsubConfig?.();
      unsubData?.();
    };
  }, [appendEvents]);

  const handleExportCsv = () => {
    if (history.length === 0) return;

    const header = [
      'Waktu',
      'C1 Suhu (C)',
      'C1 Kelembapan (%)',
      'C1 Kipas',
      'C2 Suhu (C)',
      'C2 Kelembapan (%)',
      'C2 Kipas',
      'C3 Suhu (C)',
      'C3 Kelembapan (%)',
      'C3 Kipas',
      'C4 Suhu (C)',
      'C4 Kelembapan (%)',
      'C4 Kipas',
    ];

    const rows = history.map((pt) => {
      const cells: string[] = [pt.timestamp];
      for (let i = 0; i < 4; i++) {
        cells.push(pt.temps[i] !== null ? pt.temps[i]!.toFixed(1) : '');
        cells.push(pt.humidities[i] !== null ? String(Math.round(pt.humidities[i]!)) : '');
        cells.push(pt.fans[i] ? 'ON' : 'OFF');
      }
      return cells.join(',');
    });

    const csvContent = `\uFEFF${[header.join(','), ...rows].join('\n')}`;
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = buildCsvFilename();
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    appendEvents([
      {
        kind: 'connection',
        message: `Riwayat ${history.length} pembacaan diekspor ke CSV.`,
      },
    ]);
  };

  const controlsDisabled = !rtdbReady;

  const handleModeChange = (id: number, mode: ControlMode) => {
    setContainers((prev) => prev.map((c) => (c.id === id ? { ...c, mode } : c)));
    if (rtdbReady) {
      void updateRtdbContainer(RTDB_URL, id, { mode }).catch(() => {});
    }
  };

  const handleToggleFan = (id: number) => {
    const current = containers.find((c) => c.id === id);
    if (!current) return;
    const nextFanOn = !current.fanOn;
    setContainers((prev) => prev.map((c) => (c.id === id ? { ...c, fanOn: nextFanOn } : c)));
    if (rtdbReady) {
      void updateRtdbContainer(RTDB_URL, id, { fanOn: nextFanOn }).catch(() => {});
    }
  };

  const thresholdTimersRef = useRef<Record<number, number>>({});

  useEffect(() => {
    const timers = thresholdTimersRef.current;
    return () => {
      Object.values(timers).forEach((timerId) => window.clearTimeout(timerId));
    };
  }, []);

  const persistThresholds = (id: number, onVal: number, offVal: number) => {
    if (!rtdbReady) return;
    const prevTimer = thresholdTimersRef.current[id];
    if (prevTimer) {
      window.clearTimeout(prevTimer);
    }
    thresholdTimersRef.current[id] = window.setTimeout(() => {
      void updateRtdbContainer(RTDB_URL, id, {
        thresholdOn: onVal,
        thresholdOff: offVal,
        hysteresis: Number((onVal - offVal).toFixed(1)),
      }).catch(() => {});
    }, 300);
  };

  const handleThresholdOnChange = (id: number, rawValue: number) => {
    const clampedOn = Math.max(18.5, Math.min(45, Number(rawValue.toFixed(1))));
    const current = containersRef.current.find((c) => c.id === id);
    if (!current) return;
    const nextOff =
      current.thresholdOff >= clampedOn
        ? Math.max(18, Number((clampedOn - 0.5).toFixed(1)))
        : current.thresholdOff;
    const nextHysteresis = Number((clampedOn - nextOff).toFixed(1));

    setContainers((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              thresholdOn: clampedOn,
              thresholdOff: nextOff,
              hysteresis: nextHysteresis,
            }
          : c,
      ),
    );
    persistThresholds(id, clampedOn, nextOff);
  };

  const handleThresholdOffChange = (id: number, rawValue: number) => {
    const clampedOff = Math.max(18, Math.min(44.5, Number(rawValue.toFixed(1))));
    const current = containersRef.current.find((c) => c.id === id);
    if (!current) return;
    const nextOn =
      clampedOff >= current.thresholdOn
        ? Math.min(45, Number((clampedOff + 0.5).toFixed(1)))
        : current.thresholdOn;
    const nextHysteresis = Number((nextOn - clampedOff).toFixed(1));

    setContainers((prev) =>
      prev.map((c) =>
        c.id === id
          ? {
              ...c,
              thresholdOn: nextOn,
              thresholdOff: clampedOff,
              hysteresis: nextHysteresis,
            }
          : c,
      ),
    );
    persistThresholds(id, nextOn, clampedOff);
  };

  const tempReadings = containers
    .map((c) => c.temperature)
    .filter((v): v is number => v !== null);
  const humReadings = containers
    .map((c) => c.humidity)
    .filter((v): v is number => v !== null);

  const avgTemp = tempReadings.length
    ? tempReadings.reduce((sum, v) => sum + v, 0) / tempReadings.length
    : null;
  const maxTemp = tempReadings.length ? Math.max(...tempReadings) : null;
  const avgHumidity = humReadings.length
    ? humReadings.reduce((sum, v) => sum + v, 0) / humReadings.length
    : null;
  const activeFansCount = containers.filter((c) => c.fanOn).length;

  const thresholdsOnTuple: [number, number, number, number] = [
    containers[0].thresholdOn,
    containers[1].thresholdOn,
    containers[2].thresholdOn,
    containers[3].thresholdOn,
  ];
  const thresholdsOffTuple: [number, number, number, number] = [
    containers[0].thresholdOff,
    containers[1].thresholdOff,
    containers[2].thresholdOff,
    containers[3].thresholdOff,
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="shrink-0 whitespace-nowrap text-base font-semibold tracking-tight text-slate-900"
          >
            Monitoring Suhu &amp; Kelembapan
          </a>

          <button
            type="button"
            disabled={history.length === 0}
            onClick={handleExportCsv}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Ekspor CSV
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-7">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center text-sm">
            {deviceIsOnline ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-emerald-700">
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                ESP8266 Online
              </span>
            ) : deviceIsOffline ? (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-rose-700">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                ESP8266 Offline
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-mono text-xs font-medium text-slate-500">
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                Menunggu ESP8266
              </span>
            )}
          </div>

          {history.length > 0 && (
            <button
              type="button"
              onClick={() => setHistory([])}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Bersihkan Grafik
            </button>
          )}
        </div>

        <div className="space-y-6">
          <section className="grid grid-cols-2 divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <div className="p-4">
              <p className="text-xs text-slate-500">Rata-rata Suhu</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {avgTemp !== null ? avgTemp.toFixed(1) : '—'}
                {avgTemp !== null && (
                  <span className="ml-1 text-xs font-normal text-slate-400">°C</span>
                )}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-slate-500">Suhu Tertinggi</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {maxTemp !== null ? maxTemp.toFixed(1) : '—'}
                {maxTemp !== null && (
                  <span className="ml-1 text-xs font-normal text-slate-400">°C</span>
                )}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-slate-500">Rata-rata Kelembapan</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {avgHumidity !== null ? Math.round(avgHumidity) : '—'}
                {avgHumidity !== null && (
                  <span className="ml-1 text-xs font-normal text-slate-400">% RH</span>
                )}
              </p>
            </div>
            <div className="p-4">
              <p className="text-xs text-slate-500">Kipas Exhaust Aktif</p>
              <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-slate-900">
                {activeFansCount}
                <span className="ml-1 text-xs font-normal text-slate-400">/ 4</span>
              </p>
            </div>
          </section>

          <section className="grid gap-4 md:grid-cols-2">
            {CONTAINER_CONFIGS.map((cfg, idx) => (
              <ContainerCard
                key={cfg.id}
                config={cfg}
                state={containers[idx]}
                nowMs={nowMs}
                controlsDisabled={controlsDisabled}
                onModeChange={handleModeChange}
                onToggleFan={handleToggleFan}
                onThresholdOnChange={handleThresholdOnChange}
                onThresholdOffChange={handleThresholdOffChange}
              />
            ))}
          </section>

          <TemperatureChart
            history={history}
            thresholdsOn={thresholdsOnTuple}
            thresholdsOff={thresholdsOffTuple}
          />

          <EventLogPanel events={events} onClear={() => setEvents([])} />
        </div>
      </main>

      <footer className="mx-auto max-w-7xl px-6 pb-8 pt-4 text-xs text-slate-500">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4">
          <span className="font-medium text-slate-700">Project by Hermawan</span>
          <span className="text-slate-400">Monitoring Suhu &amp; Kelembapan 4 Container</span>
        </div>
      </footer>
    </div>
  );
}
