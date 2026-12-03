"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Order, Thread } from "@/lib/types";

// Browser-side state. The platform keeps conversations, orders and the agent
// session in localStorage, so the deployment needs no database. Each browser
// has its own data.

export const KEYS = {
  town: "relist.town",
  threads: "relist.threads.v1",
  orders: "relist.orders.v1",
  agent: "relist.agent.v1",
};

// One-time: during the short-lived accounts version, data was saved under
// "relist.u.<name>.<key>". Move the first such copy back to the plain key.
if (typeof window !== "undefined") {
  try {
    const ls = window.localStorage;
    for (const k of Object.values(KEYS)) {
      const suffix = k.slice("relist.".length);
      const old = Object.keys(ls).find((x) => x.startsWith("relist.u.") && x.endsWith(`.${suffix}`));
      if (old && ls.getItem(k) == null) ls.setItem(k, ls.getItem(old)!);
    }
    for (const x of Object.keys(ls)) if (x.startsWith("relist.u.")) ls.removeItem(x);
  } catch {}
}

const listeners = new Set<() => void>();

export function readStored<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeStored<T>(key: string, value: T) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.warn("localStorage write failed", e);
  }
  listeners.forEach((l) => l());
}

/** useState backed by localStorage, synced across components and tabs. */
export function useStored<T>(key: string, fallback: T): [T, (v: T | ((prev: T) => T)) => void, boolean] {
  const fallbackRef = useRef(fallback);
  const [value, setValue] = useState<T>(fallback);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    const sync = () => setValue(readStored(key, fallbackRef.current));
    sync();
    setLoaded(true);
    listeners.add(sync);
    window.addEventListener("storage", sync);
    return () => {
      listeners.delete(sync);
      window.removeEventListener("storage", sync);
    };
  }, [key]);
  const set = useCallback(
    (v: T | ((prev: T) => T)) => {
      const next = typeof v === "function" ? (v as (p: T) => T)(readStored(key, fallbackRef.current)) : v;
      writeStored(key, next);
    },
    [key],
  );
  return [value, set, loaded];
}

export function useTown() {
  return useStored<string>(KEYS.town, "Cambridge");
}

export function useThreads() {
  return useStored<Record<string, Thread>>(KEYS.threads, {});
}

export function useOrders() {
  return useStored<Order[]>(KEYS.orders, []);
}

export function saveThread(t: Thread) {
  const all = readStored<Record<string, Thread>>(KEYS.threads, {});
  writeStored(KEYS.threads, { ...all, [t.key]: t });
}

export function placeOrder(o: Omit<Order, "id" | "ts">) {
  const all = readStored<Order[]>(KEYS.orders, []);
  if (all.some((x) => x.listingId === o.listingId)) return;
  writeStored(KEYS.orders, [...all, { ...o, id: `ord_${Date.now().toString(36)}`, ts: Date.now() }]);
}
