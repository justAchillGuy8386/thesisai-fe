"use client";

/**
 * Lightweight client-side cache + sessionStorage helpers for preserving
 * scroll position and UI state across back/return navigations.
 */

export const SCROLL_RESTORED_EVENT = "thesisai:scroll-restored";

const SCROLL_PREFIX = "thesisai:scroll:";
const STATE_PREFIX = "thesisai:state:";
const TRAIL_KEY = "thesisai:nav_trail";
const BACK_TARGET_KEY = "thesisai:back_restore_target";
const BACK_FROM_DASHBOARD_KEY = "thesisai:back_from_dashboard";

const MAX_TRAIL_LENGTH = 30;
const CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes stale-while-revalidate window

interface CacheEntry<T> {
  value: T;
  timestamp: number;
}

const memoryCache = new Map<string, CacheEntry<unknown>>();

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function getCachedData<T>(key: string): T | null {
  const entry = memoryCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.timestamp > CACHE_TTL_MS) {
    memoryCache.delete(key);
    return null;
  }
  return entry.value as T;
}

export function setCachedData<T>(key: string, value: T): void {
  memoryCache.set(key, {
    value,
    timestamp: Date.now(),
  });
}

export function clearCachedData(prefix?: string): void {
  if (!prefix) {
    memoryCache.clear();
    return;
  }
  for (const key of Array.from(memoryCache.keys())) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
}

export function readSessionState<T>(key: string, fallback: T): T {
  if (!isBrowser()) return fallback;
  try {
    const raw = window.sessionStorage.getItem(`${STATE_PREFIX}${key}`);
    if (raw === null) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function writeSessionState<T>(key: string, value: T): void {
  if (!isBrowser()) return;
  try {
    window.sessionStorage.setItem(`${STATE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // Ignore storage quota or privacy-mode errors
  }
}

export function saveScrollPosition(routeKey: string, y: number): void {
  if (!isBrowser() || !routeKey) return;
  try {
    window.sessionStorage.setItem(
      `${SCROLL_PREFIX}${routeKey}`,
      String(Math.max(0, Math.round(y)))
    );
  } catch {
    // Ignore storage errors
  }
}

export function readScrollPosition(routeKey: string): number | null {
  if (!isBrowser() || !routeKey) return null;
  try {
    const raw = window.sessionStorage.getItem(`${SCROLL_PREFIX}${routeKey}`);
    if (raw === null) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function readNavTrail(): string[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.sessionStorage.getItem(TRAIL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : [];
  } catch {
    return [];
  }
}

export function writeNavTrail(trail: string[]): void {
  if (!isBrowser()) return;
  try {
    window.sessionStorage.setItem(
      TRAIL_KEY,
      JSON.stringify(trail.slice(-MAX_TRAIL_LENGTH))
    );
  } catch {
    // Ignore storage errors
  }
}

/**
 * Call from explicit in-app "Back" links (with scroll={false}) so that even
 * after a hard reload, navigating back to the target route restores its saved
 * scroll position instead of jumping to the top.
 */
export function markBackRestoreTarget(targetPathname: string): void {
  if (!isBrowser() || !targetPathname) return;
  try {
    window.sessionStorage.setItem(BACK_TARGET_KEY, targetPathname);
  } catch {
    // Ignore storage errors
  }
}

export function consumeBackRestoreTarget(currentPathname: string): boolean {
  if (!isBrowser()) return false;
  try {
    const target = window.sessionStorage.getItem(BACK_TARGET_KEY);
    if (!target) return false;
    window.sessionStorage.removeItem(BACK_TARGET_KEY);
    return target === currentPathname;
  } catch {
    return false;
  }
}

export function markBackFromDashboard(): void {
  if (!isBrowser()) return;
  try {
    window.sessionStorage.setItem(BACK_FROM_DASHBOARD_KEY, String(Date.now()));
  } catch {
    // Ignore storage errors
  }
}

export function consumeBackFromDashboard(): boolean {
  if (!isBrowser()) return false;
  try {
    const raw = window.sessionStorage.getItem(BACK_FROM_DASHBOARD_KEY);
    if (!raw) return false;
    window.sessionStorage.removeItem(BACK_FROM_DASHBOARD_KEY);
    const ts = Number(raw);
    return Number.isFinite(ts) && Date.now() - ts < 4000;
  } catch {
    return false;
  }
}

/**
 * Clear all cached page data & navigation state on login/logout so accounts
 * never share cached views or scroll positions.
 */
export function clearAllPageState(): void {
  memoryCache.clear();
  if (!isBrowser()) return;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.sessionStorage.length; i += 1) {
      const key = window.sessionStorage.key(i);
      if (
        key &&
        (key.startsWith(SCROLL_PREFIX) ||
          key.startsWith(STATE_PREFIX) ||
          key === TRAIL_KEY ||
          key === BACK_TARGET_KEY ||
          key === BACK_FROM_DASHBOARD_KEY)
      ) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => window.sessionStorage.removeItem(k));
  } catch {
    // Ignore storage errors
  }
}

