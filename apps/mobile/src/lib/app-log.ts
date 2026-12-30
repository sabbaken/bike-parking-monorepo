import { setRequestLogger } from '@bike-parking/queries';
import Constants from 'expo-constants';
import { File, Paths } from 'expo-file-system';
import { addNetworkStateListener, getNetworkStateAsync, type NetworkState } from 'expo-network';
import { shareAsync } from 'expo-sharing';
import { AppState, Platform } from 'react-native';

// A log of network problems. It stays on the device until the user shares it from Settings.
// One JSON object per line. Never write cookies, emails, coordinates or request contents here.
const maxAge = 7 * 24 * 60 * 60 * 1000;
const maxBytes = 2_000_000;
const file = new File(Paths.cache, 'bike-parking-log.txt');
let started = false;

// Error messages may contain links, and the query of a link may contain a signature.
const withoutQueries = (text: string) => text.replace(/(https?:\/\/[^\s?"]+)\?[^\s"]*/g, '$1');

export function log(event: string, details: Record<string, unknown> = {}) {
  try {
    if (file.exists && (file.size ?? 0) > maxBytes) trim();
    file.writeSync(withoutQueries(JSON.stringify({ time: new Date().toISOString(), event, ...details })) + '\n', { append: true });
  } catch {
    // The log must never break the app.
  }
}

function trim() {
  if (!file.exists) return;
  const oldest = new Date(Date.now() - maxAge).toISOString();
  // Every line starts with its time: {"time":"2026-…
  const recent = file.textSync().split('\n').filter((line) => line.slice(9, 33) >= oldest);
  // The file is halved, so that it isn't rewritten on every line after it has reached the limit.
  let bytes = 0;
  let first = recent.length;
  while (first > 0 && bytes + recent[first - 1].length < maxBytes / 2) bytes += recent[--first].length + 1;
  file.writeSync(recent.slice(first).map((line) => line + '\n').join(''));
}

function logNetwork({ type, isConnected, isInternetReachable }: NetworkState) {
  log('network', { type, isConnected, isInternetReachable });
}

export function startAppLog() {
  if (started) return;
  started = true;
  try {
    trim();
  } catch {
    // An unreadable log is not a reason to stop the launch.
  }
  log('launch', { version: Constants.expoConfig?.version, os: `${Platform.OS} ${Platform.Version}` });
  setRequestLogger(({ event, ...details }) => log(event, details));
  void getNetworkStateAsync().then(logNetwork).catch(() => {});
  addNetworkStateListener(logNetwork);
  AppState.addEventListener('change', (state) => {
    log('app', { state });
    // The app may stay in memory for days without a launch.
    if (state === 'background') {
      try {
        trim();
      } catch {
        // The next launch tries again.
      }
    }
  });
}

export function appLogBytes() {
  return file.exists ? file.size ?? 0 : 0;
}

export function clearAppLog() {
  if (file.exists) file.delete();
}

export async function shareAppLog() {
  // Also creates the file after the cache has been cleared.
  log('share');
  await shareAsync(file.uri, { mimeType: 'text/plain', UTI: 'public.plain-text' });
}
