import { api, type User } from "@/lib/api";

const ME_CACHE_TTL_MS = 60_000;
const ME_STORAGE_KEY = "bf_me_cache";

type MeCacheEntry = { token: string; user: User; at: number };

let meCache: MeCacheEntry | null = null;
let meInflight: Promise<User> | null = null;

function readStorageCache(token: string, now: number): MeCacheEntry | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(ME_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MeCacheEntry;
    if (parsed.token === token && now - parsed.at < ME_CACHE_TTL_MS) {
      return parsed;
    }
  } catch {
    // Ignore corrupt cache entries.
  }
  return null;
}

function writeStorageCache(entry: MeCacheEntry) {
  if (typeof window === "undefined") return;
  try {
    sessionStorage.setItem(ME_STORAGE_KEY, JSON.stringify(entry));
  } catch {
    // Storage may be unavailable in private mode.
  }
}

function storeMeCache(token: string, user: User) {
  const entry = { token, user, at: Date.now() };
  meCache = entry;
  writeStorageCache(entry);
}

export function invalidateMeCache() {
  meCache = null;
  meInflight = null;
  if (typeof window !== "undefined") {
    try {
      sessionStorage.removeItem(ME_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
  }
}

/** Synchronous read for stale-while-revalidate hydration (memory + sessionStorage). */
export function getCachedMe(token: string): User | null {
  const now = Date.now();
  if (meCache?.token === token && now - meCache.at < ME_CACHE_TTL_MS) {
    return meCache.user;
  }
  const stored = readStorageCache(token, now);
  if (stored) {
    meCache = stored;
    return stored.user;
  }
  return null;
}

export async function fetchMeCached(token: string, { force = false } = {}): Promise<User> {
  const now = Date.now();
  if (!force && meCache?.token === token && now - meCache.at < ME_CACHE_TTL_MS) {
    return meCache.user;
  }

  if (!force && meInflight) {
    return meInflight;
  }

  meInflight = api
    .me(token)
    .then((user) => {
      storeMeCache(token, user);
      return user;
    })
    .finally(() => {
      meInflight = null;
    });

  return meInflight;
}
