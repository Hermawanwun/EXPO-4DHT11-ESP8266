import { deleteApp, getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getDatabase,
  onValue,
  ref,
  set,
  update,
  type Database,
  type Unsubscribe,
} from 'firebase/database';
import firebaseAppletConfig from '../firebase-applet-config.json';
import type { ContainerState, ControlMode } from './types';

export interface RtdbContainerRecord {
  temperature?: number | null;
  humidity?: number | null;
  thresholdOn?: number;
  hysteresis?: number;
  mode?: ControlMode;
  fanOn?: boolean;
  updatedAt?: number;
}

export const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || firebaseAppletConfig.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || firebaseAppletConfig.authDomain,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || firebaseAppletConfig.storageBucket,
  messagingSenderId:
    import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseAppletConfig.messagingSenderId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || firebaseAppletConfig.appId,
};

export const DEFAULT_RTDB_URL =
  import.meta.env.VITE_FIREBASE_DATABASE_URL ||
  `https://${firebaseConfig.projectId}-default-rtdb.firebaseio.com`;

export const RTDB_ROOT_PATH = 'expo4dht11';

export function normalizeRtdbUrl(raw: string): string {
  return raw.trim().replace(/\/+$/, '');
}

export function isValidRtdbUrl(raw: string): boolean {
  const cleaned = normalizeRtdbUrl(raw);
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== 'https:') return false;
    return (
      parsed.hostname.endsWith('.firebaseio.com') ||
      parsed.hostname.endsWith('.firebasedatabase.app')
    );
  } catch {
    return false;
  }
}

let cachedApp: FirebaseApp | null = null;
let cachedDb: Database | null = null;
let cachedUrl = '';

export function getRtdbInstance(databaseURL: string): Database {
  const cleanUrl = normalizeRtdbUrl(databaseURL);
  if (!isValidRtdbUrl(cleanUrl)) {
    throw new Error(
      'URL RTDB harus diawali https:// dan berakhiran .firebaseio.com atau .firebasedatabase.app',
    );
  }

  if (cachedDb && cachedUrl === cleanUrl) {
    return cachedDb;
  }

  const appName = 'expo-rtdb-app';
  const existing = getApps().find((a) => a.name === appName);
  if (existing && cachedUrl !== cleanUrl) {
    void deleteApp(existing);
    cachedApp = null;
    cachedDb = null;
  }

  if (!cachedApp) {
    cachedApp = initializeApp({ ...firebaseConfig, databaseURL: cleanUrl }, appName);
  }

  cachedDb = getDatabase(cachedApp, cleanUrl);
  cachedUrl = cleanUrl;
  return cachedDb;
}

export function subscribeRtdbContainers(
  databaseURL: string,
  onData: (records: Record<string, RtdbContainerRecord> | null) => void,
  onError: (message: string) => void,
): Unsubscribe {
  const db = getRtdbInstance(databaseURL);
  const containersRef = ref(db, `${RTDB_ROOT_PATH}/containers`);

  return onValue(
    containersRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        onData(null);
        return;
      }
      onData(snapshot.val() as Record<string, RtdbContainerRecord>);
    },
    (err) => {
      onError(err.message || 'Gagal membaca data dari Firebase RTDB.');
    },
  );
}

export function subscribeRtdbConfig(
  databaseURL: string,
  onConfig: (relayActiveLow: boolean) => void,
): Unsubscribe {
  const db = getRtdbInstance(databaseURL);
  const configRef = ref(db, `${RTDB_ROOT_PATH}/config/relayActiveLow`);
  return onValue(configRef, (snapshot) => {
    if (typeof snapshot.val() === 'boolean') {
      onConfig(snapshot.val());
    }
  });
}

export function subscribeRtdbConnectionState(
  databaseURL: string,
  onStatus: (connected: boolean) => void,
): Unsubscribe {
  const db = getRtdbInstance(databaseURL);
  const infoRef = ref(db, '.info/connected');
  return onValue(infoRef, (snapshot) => {
    onStatus(snapshot.val() === true);
  });
}

export async function initializeRtdbControlNodes(
  databaseURL: string,
  containers: ContainerState[],
  relayActiveLow: boolean,
): Promise<void> {
  const db = getRtdbInstance(databaseURL);
  const now = Date.now();
  const payload: Record<string, Omit<RtdbContainerRecord, 'temperature' | 'humidity'>> = {};

  for (const c of containers) {
    payload[`c${c.id}`] = {
      thresholdOn: Number(c.thresholdOn.toFixed(1)),
      hysteresis: Number(c.hysteresis.toFixed(1)),
      mode: c.mode,
      fanOn: c.fanOn,
      updatedAt: now,
    };
  }

  await set(ref(db, RTDB_ROOT_PATH), {
    containers: payload,
    config: {
      relayActiveLow,
      updatedAt: now,
    },
  });
}

export async function updateRtdbContainer(
  databaseURL: string,
  id: number,
  patch: Partial<RtdbContainerRecord>,
): Promise<void> {
  const db = getRtdbInstance(databaseURL);
  const sanitized: Partial<RtdbContainerRecord> = {
    ...patch,
    updatedAt: Date.now(),
  };
  await update(ref(db, `${RTDB_ROOT_PATH}/containers/c${id}`), sanitized);
}

export async function updateRtdbConfig(
  databaseURL: string,
  relayActiveLow: boolean,
): Promise<void> {
  const db = getRtdbInstance(databaseURL);
  await update(ref(db, `${RTDB_ROOT_PATH}/config`), {
    relayActiveLow,
    updatedAt: Date.now(),
  });
}
