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
      if (v === undefined || v === null) return false;
      if (typeof v === "string") return v.trim() !== "";
      return true;
    })
    .map((k) => {
      const v = params[k];
      const str = typeof v === "string" ? v.trim() : String(v);
      return `${encodeURIComponent(k)}=${encodeURIComponent(str)}`;
    });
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
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch {
    return;
  }
  if (!serialized || serialized.length > MAX_VALUE_CHARS) return;
  const storageKey = toStorageKey(key);
  try {
    storage.setItem(storageKey, serialized);
  } catch (err) {
    const isQuota =
      err instanceof DOMException &&
      (err.name === "QuotaExceededError" || err.name === "NS_ERROR_DOM_QUOTA_REACHED");
    if (!isQuota) return;
    // Evict largest cached entries (excluding version key) to reclaim space, then retry once
    try {
      const candidates: { k: string; len: number }[] = [];
      for (let i = 0; i < storage.length; i += 1) {
        const k = storage.key(i);
        if (k && k.startsWith(CACHE_PREFIX) && k !== VERSION_KEY && k !== storageKey) {
          const existing = storage.getItem(k);
          candidates.push({ k, len: existing ? existing.length : 0 });
        }
      }
      candidates.sort((a, b) => b.len - a.len);
      let freed = 0;
      for (const c of candidates) {
        storage.removeItem(c.k);
        freed += c.len;
        if (freed >= serialized.length) break;
      }
      storage.setItem(storageKey, serialized);
    } catch {
      // Give up cleanly if storage remains full
    }
  }
}
