"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Order, Thread } from "@/lib/types";

// Browser-side state. The platform keeps conversations, orders and the agent
// session in localStorage, so the deployment needs no database. Keys are
// namespaced by the signed-in name, so people sharing a browser don't see each
// other's chats and purchases.

const LEGACY = { town: "relist.town", threads: "relist.threads.v1", orders: "relist.orders.v1", agent: "relist.agent.v1" };

/** The signed-in name, from the readable relist_user cookie (display + storage namespace only, not auth). */
export function currentUser(): string | null {
  if (typeof document === "undefined") return null;
  const m = document.cookie.match(/(?:^|;\s*)relist_user=([^;]*)/);
  return m ? decodeURIComponent(m[1]) : null;
}

let migrated = false;
function ns(base: keyof typeof LEGACY): string {
  const user = currentUser();
  const slug = user ? user.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-") : "anon";
  const key = (b: keyof typeof LEGACY) => `relist.u.${slug}.${LEGACY[b].slice("relist.".length)}`;
  // one-time: data saved before sign-in existed goes to the first person who signs in here
  if (!migrated && user && typeof window !== "undefined") {
    migrated = true;
    try {
      for (const b of Object.keys(LEGACY) as (keyof typeof LEGACY)[]) {
        const old = window.localStorage.getItem(LEGACY[b]);
        if (old != null) {
          if (window.localStorage.getItem(key(b)) == null) window.localStorage.setItem(key(b), old);
          window.localStorage.removeItem(LEGACY[b]);
        }
      }
    } catch {}
  }
  return key(base);
}

export const KEYS = {
  get town() {
    return ns("town");
  },
  get threads() {
    return ns("threads");
  },
  get orders() {
    return ns("orders");
  },
  get agent() {
    return ns("agent");
  },
};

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
