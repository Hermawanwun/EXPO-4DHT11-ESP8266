export type ControlMode = 'auto' | 'manual';

export type EventKind = 'fan' | 'alert' | 'mode' | 'threshold' | 'connection';

export interface EventLogEntry {
  id: number;
  timestamp: string;
  kind: EventKind;
  message: string;
}

export interface ContainerConfig {
  id: number;
  name: string;
  sensorName: string;
  sensorPinLabel: string;
  sensorGpio: number;
  relayChannel: number;
  relayPinLabel: string;
  relayGpio: number;
  fanName: string;
  color: string;
  note?: string;
}

export interface ContainerState {
  id: number;
  temperature: number | null;
  humidity: number | null;
  thresholdOn: number;
  thresholdOff: number;
  hysteresis: number;
  mode: ControlMode;
  fanOn: boolean;
  updatedAt: number | null;
  lastSeenAt: number | null;
}

export interface TelemetryPoint {
  tick: number;
  timestamp: string;
  temps: [number | null, number | null, number | null, number | null];
  humidities: [number | null, number | null, number | null, number | null];
  fans: [boolean, boolean, boolean, boolean];
}

export const OFFLINE_TIMEOUT_MS = 15_000;

export const CONTAINER_CONFIGS: ContainerConfig[] = [
  {
    id: 1,
    name: 'Container 1',
    sensorName: 'DHT11 1',
    sensorPinLabel: 'D1',
    sensorGpio: 5,
    relayChannel: 1,
    relayPinLabel: 'D7',
    relayGpio: 13,
    fanName: 'Kipas 1 (Exhaust 1)',
    color: '#2563EB',
  },
  {
    id: 2,
    name: 'Container 2',
    sensorName: 'DHT11 2',
    sensorPinLabel: 'D2',
    sensorGpio: 4,
    relayChannel: 2,
    relayPinLabel: 'D0',
    relayGpio: 16,
    fanName: 'Kipas 2 (Exhaust 2)',
    color: '#D97706',
    note: 'D0 (GPIO 16) tanpa PWM/pull-up internal; cocok untuk output digital relay.',
  },
  {
    id: 3,
    name: 'Container 3',
    sensorName: 'DHT11 3',
    sensorPinLabel: 'D5',
    sensorGpio: 14,
    relayChannel: 3,
    relayPinLabel: 'D3',
    relayGpio: 0,
    fanName: 'Kipas 3 (Exhaust 3)',
    color: '#7C3AED',
    note: 'D3 (GPIO 0) adalah pin boot-strapping; jaga tetap HIGH saat reset.',
  },
  {
    id: 4,
    name: 'Container 4',
    sensorName: 'DHT11 4',
    sensorPinLabel: 'D6',
    sensorGpio: 12,
    relayChannel: 4,
    relayPinLabel: 'D4',
    relayGpio: 2,
    fanName: 'Kipas 4 (Exhaust 4)',
    color: '#059669',
    note: 'D4 (GPIO 2) terhubung ke LED onboard dan harus HIGH saat boot.',
  },
];

export const EMPTY_CONTAINERS: ContainerState[] = CONTAINER_CONFIGS.map((cfg) => ({
  id: cfg.id,
  temperature: null,
  humidity: null,
  thresholdOn: 30,
  thresholdOff: 28.5,
  hysteresis: 1.5,
  mode: 'auto',
  fanOn: false,
  updatedAt: null,
  lastSeenAt: null,
}));
