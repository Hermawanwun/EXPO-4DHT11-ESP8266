import { useState } from 'react';
import { CONTAINER_CONFIGS, type TelemetryPoint } from '../types';

type MetricMode = 'temp' | 'humidity';

interface TemperatureChartProps {
  history: TelemetryPoint[];
  thresholdsOn: [number, number, number, number];
  thresholdsOff: [number, number, number, number];
}

const WIDTH = 920;
const HEIGHT = 270;
const PAD = { top: 20, right: 20, bottom: 32, left: 48 };

export function TemperatureChart({
  history,
  thresholdsOn,
  thresholdsOff,
}: TemperatureChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [metric, setMetric] = useState<MetricMode>('temp');

  const plotW = WIDTH - PAD.left - PAD.right;
  const plotH = HEIGHT - PAD.top - PAD.bottom;

  const isTemp = metric === 'temp';
  const unit = isTemp ? '°C' : '%';

  const seriesValues = (pt: TelemetryPoint) => (isTemp ? pt.temps : pt.humidities);
  const allValues = history
    .flatMap(seriesValues)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  const rawMin = allValues.length
    ? isTemp
      ? Math.min(...allValues, ...thresholdsOff)
      : Math.min(...allValues)
    : isTemp
      ? 20
      : 40;
  const rawMax = allValues.length
    ? isTemp
      ? Math.max(...allValues, ...thresholdsOn)
      : Math.max(...allValues)
    : isTemp
      ? 40
      : 80;

  const yMin = isTemp ? Math.floor(Math.max(0, rawMin - 2)) : Math.floor(Math.max(0, rawMin - 5));
  const yMax = isTemp ? Math.ceil(Math.min(60, rawMax + 2)) : Math.ceil(Math.min(100, rawMax + 5));
  const ySpan = Math.max(4, yMax - yMin);

  const xFor = (i: number) => {
    if (history.length <= 1) return PAD.left + plotW;
    return PAD.left + (i / (history.length - 1)) * plotW;
  };

  const yFor = (val: number) => {
    const clamped = Math.max(yMin, Math.min(yMax, val));
    return PAD.top + plotH - ((clamped - yMin) / ySpan) * plotH;
  };

  const yTicks = 5;
  const tickValues = Array.from({ length: yTicks }, (_, i) => yMin + (ySpan / (yTicks - 1)) * i);

  const uniqueOn = Array.from(new Set(thresholdsOn));
  const sharedThresholdOn = isTemp && uniqueOn.length === 1 ? uniqueOn[0] : null;
  const uniqueOff = Array.from(new Set(thresholdsOff));
  const sharedThresholdOff = isTemp && uniqueOff.length === 1 ? uniqueOff[0] : null;
  const hoveredPoint = hoverIdx !== null && history[hoverIdx] ? history[hoverIdx] : null;

  return (
    <section className="rounded-lg border border-slate-200 bg-white p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            {isTemp ? 'Grafik Suhu Real-Time' : 'Grafik Kelembapan (Humidity)'}
          </h2>
          <p className="text-xs text-slate-500">
            {history.length > 0
              ? `Merekam ${history.length} pembacaan langsung dari sensor DHT11`
              : 'Menunggu data masuk dari sensor DHT11'}
          </p>
        </div>

        <div className="flex items-center rounded-md bg-slate-100 p-0.5">
          <button
            type="button"
            onClick={() => setMetric('temp')}
            className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              isTemp ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Suhu (°C)
          </button>
          <button
            type="button"
            onClick={() => setMetric('humidity')}
            className={`whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
              !isTemp ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Kelembapan (%RH)
          </button>
        </div>
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
        {CONTAINER_CONFIGS.map((cfg) => (
          <div key={cfg.id} className="flex items-center gap-1.5 whitespace-nowrap">
            <span
              className="inline-block h-2 w-3 rounded-[1px]"
              style={{ backgroundColor: cfg.color }}
              aria-hidden="true"
            />
            <span>
              {cfg.name} ({cfg.sensorPinLabel})
            </span>
          </div>
        ))}
      </div>

      {allValues.length === 0 ? (
        <div className="flex h-[220px] items-center justify-center rounded-md border border-dashed border-slate-200 bg-slate-50 px-6 text-center text-sm text-slate-500">
          Belum ada data sensor DHT11 yang diterima. Pastikan NodeMCU ESP8266 terhubung ke Wi-Fi dan sedang mengirim pembacaan.
        </div>
      ) : (
        <div className="relative w-full overflow-hidden">
          <svg
            viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
            className="h-auto w-full select-none"
            role="img"
            aria-label={
              isTemp
                ? 'Grafik suhu real-time container 1 sampai 4'
                : 'Grafik kelembapan real-time container 1 sampai 4'
            }
            onMouseLeave={() => setHoverIdx(null)}
            onMouseMove={(e) => {
              if (history.length < 2) return;
              const rect = e.currentTarget.getBoundingClientRect();
              const relX = ((e.clientX - rect.left) / rect.width) * WIDTH;
              const clamped = Math.max(PAD.left, Math.min(PAD.left + plotW, relX));
              const idx = Math.round(((clamped - PAD.left) / plotW) * (history.length - 1));
              setHoverIdx(idx);
            }}
          >
            {tickValues.map((tv) => {
              const y = yFor(tv);
              return (
                <g key={tv}>
                  <line
                    x1={PAD.left}
                    y1={y}
                    x2={PAD.left + plotW}
                    y2={y}
                    stroke="#E2E8F0"
                    strokeWidth={1}
                  />
                  <text
                    x={PAD.left - 8}
                    y={y + 4}
                    textAnchor="end"
                    className="fill-slate-500 font-mono text-[10px]"
                  >
                    {tv.toFixed(0)}
                    {isTemp ? '°' : '%'}
                  </text>
                </g>
              );
            })}

            {sharedThresholdOn !== null && (
              <g>
                <line
                  x1={PAD.left}
                  y1={yFor(sharedThresholdOn)}
                  x2={PAD.left + plotW}
                  y2={yFor(sharedThresholdOn)}
                  stroke="#2563EB"
                  strokeOpacity={0.55}
                  strokeWidth={1}
                  strokeDasharray="4 4"
                />
                <text
                  x={PAD.left + plotW - 4}
                  y={yFor(sharedThresholdOn) - 5}
                  textAnchor="end"
                  className="fill-blue-600 font-mono text-[10px]"
                >
                  ON ≥ {sharedThresholdOn.toFixed(1)}°C
                </text>
              </g>
            )}

            {sharedThresholdOff !== null && (
              <g>
                <line
                  x1={PAD.left}
                  y1={yFor(sharedThresholdOff)}
                  x2={PAD.left + plotW}
                  y2={yFor(sharedThresholdOff)}
                  stroke="#64748B"
                  strokeOpacity={0.55}
                  strokeWidth={1}
                  strokeDasharray="2 4"
                />
                <text
                  x={PAD.left + plotW - 4}
                  y={yFor(sharedThresholdOff) + 12}
                  textAnchor="end"
                  className="fill-slate-500 font-mono text-[10px]"
                >
                  OFF ≤ {sharedThresholdOff.toFixed(1)}°C
                </text>
              </g>
            )}

            <line
              x1={PAD.left}
              y1={PAD.top + plotH}
              x2={PAD.left + plotW}
              y2={PAD.top + plotH}
              stroke="#CBD5E1"
              strokeWidth={1}
            />

            {history.length > 0 && (
              <>
                <text
                  x={PAD.left}
                  y={HEIGHT - 10}
                  textAnchor="start"
                  className="fill-slate-400 font-mono text-[10px]"
                >
                  {history[0].timestamp}
                </text>
                {history.length > 2 && (
                  <text
                    x={PAD.left + plotW / 2}
                    y={HEIGHT - 10}
                    textAnchor="middle"
                    className="fill-slate-400 font-mono text-[10px]"
                  >
                    {history[Math.floor(history.length / 2)].timestamp}
                  </text>
                )}
                <text
                  x={PAD.left + plotW}
                  y={HEIGHT - 10}
                  textAnchor="end"
                  className="fill-slate-400 font-mono text-[10px]"
                >
                  {history[history.length - 1].timestamp}
                </text>
              </>
            )}

            {CONTAINER_CONFIGS.map((cfg, sIdx) => {
              let path = '';
              let segmentOpen = false;
              const singlePoints: Array<{ x: number; y: number }> = [];

              for (let i = 0; i < history.length; i++) {
                const v = seriesValues(history[i])[sIdx];
                if (typeof v === 'number' && Number.isFinite(v)) {
                  const x = xFor(i);
                  const y = yFor(v);
                  path += `${segmentOpen ? 'L' : 'M'} ${x.toFixed(1)} ${y.toFixed(1)} `;
                  if (!segmentOpen) singlePoints.push({ x, y });
                  segmentOpen = true;
                } else {
                  segmentOpen = false;
                }
              }

              return (
                <g key={cfg.id}>
                  {path && (
                    <path
                      d={path}
                      fill="none"
                      stroke={cfg.color}
                      strokeWidth={2}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                    />
                  )}
                  {history.length === 1 &&
                    singlePoints.map((pt, idx) => (
                      <circle key={idx} cx={pt.x} cy={pt.y} r={3.5} fill={cfg.color} />
                    ))}
                </g>
              );
            })}

            {hoverIdx !== null && hoveredPoint && (
              <g>
                <line
                  x1={xFor(hoverIdx)}
                  y1={PAD.top}
                  x2={xFor(hoverIdx)}
                  y2={PAD.top + plotH}
                  stroke="#475569"
                  strokeWidth={1}
                  strokeDasharray="2 2"
                />
                {CONTAINER_CONFIGS.map((cfg, sIdx) => {
                  const v = seriesValues(hoveredPoint)[sIdx];
                  if (typeof v !== 'number') return null;
                  return (
                    <circle
                      key={cfg.id}
                      cx={xFor(hoverIdx)}
                      cy={yFor(v)}
                      r={3.5}
                      fill={cfg.color}
                      stroke="#FFFFFF"
                      strokeWidth={1.5}
                    />
                  );
                })}
              </g>
            )}
          </svg>

          {hoveredPoint && (
            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-slate-100 pt-2 font-mono text-xs tabular-nums text-slate-700">
              <span className="text-slate-500">{hoveredPoint.timestamp}</span>
              {CONTAINER_CONFIGS.map((cfg, sIdx) => {
                const v = seriesValues(hoveredPoint)[sIdx];
                return (
                  <span key={cfg.id} style={{ color: cfg.color }}>
                    C{cfg.id}:{' '}
                    {typeof v === 'number'
                      ? `${isTemp ? v.toFixed(1) : Math.round(v)} ${unit}`
                      : '—'}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
