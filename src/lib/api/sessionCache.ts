const CACHE_PREFIX = "esc_sc_v1:";
const VERSION_KEY = `${CACHE_PREFIX}__version__`;
const MAX_VALUE_CHARS = 1_000_000;

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

function toStorageKey(key: string): string {
  return key.startsWith(CACHE_PREFIX) ? key : `${CACHE_PREFIX}${key}`;
}

export function makeSessionCacheKey(
  endpoint: string,
  params?: Record<string, unknown>
): string {
  if (!params) return endpoint;
  const entries = Object.keys(params)
    .sort()
    .filter((k) => {
      const v = params[k];
      return v !== undefined && v !== null && v !== "";
    })
    .map((k) => `${encodeURIComponent(k)}=${encodeURIComponent(String(params[k]))}`);
  return entries.length > 0 ? `${endpoint}?${entries.join("&")}` : endpoint;
}

export function readSessionCacheVersion(): string | null {
  const storage = getStorage();
  if (!storage) return null;
  try {
    return storage.getItem(VERSION_KEY);
  } catch {
    return null;
  }
}

export function clearSessionCache(): void {
  const storage = getStorage();
  if (!storage) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const key = storage.key(i);
      if (key && key.startsWith(CACHE_PREFIX)) {
        keysToRemove.push(key);
      }
    }
    for (const key of keysToRemove) {
      storage.removeItem(key);
    }
  } catch {
    // Ignore storage access errors cleanly
  }
}

export function syncSessionCacheVersion(version: string): boolean {
  const storage = getStorage();
  if (!storage || !version) return false;
  try {
    const current = storage.getItem(VERSION_KEY);
    if (current === version) return false;
    clearSessionCache();
    storage.setItem(VERSION_KEY, version);
    return true;
  } catch {
    return false;
  }
}

export function readSessionCache<T>(key: string): T | undefined {
  const storage = getStorage();
  if (!storage) return undefined;
  try {
    const raw = storage.getItem(toStorageKey(key));
    if (raw === null) return undefined;
    return JSON.parse(raw) as T;
  } catch {
    return undefined;
  }
}

export function writeSessionCache(key: string, value: unknown): void {
  const storage = getStorage();
  if (!storage || value === undefined) return;
  try {
    const serialized = JSON.stringify(value);
    if (!serialized || serialized.length > MAX_VALUE_CHARS) return;
    storage.setItem(toStorageKey(key), serialized);
  } catch {
    // Cleanly ignore QuotaExceededError or serialization errors
  }
}
