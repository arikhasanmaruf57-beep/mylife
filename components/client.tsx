"use client";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { User } from "@/lib/server/auth";
import { localParts, today } from "@/lib/time";

export async function api<T = any>(path: string, method = "GET", data?: unknown): Promise<T> {
  const form = data instanceof FormData;
  const res = await fetch(`/api/${path}`, {
    method,
    headers: data && !form ? { "content-type": "application/json" } : undefined,
    body: form ? data : data ? JSON.stringify(data) : undefined,
  }).catch(() => { throw new Error("Tidak ada koneksi ke server."); });
  const out = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith("auth/")) location.href = "/login";
  if (!res.ok) throw new Error(out.error || "Permintaan gagal.");
  return out as T;
}

export const CHANGED = "mylife:changed";
export const changed = () => window.dispatchEvent(new Event(CHANGED));

export function useData<T = any>(path: string | null) {
  const [state, set] = useState<{ data?: T; error?: string; loading: boolean; path?: string }>({ loading: true });
  const load = useCallback(() => {
    if (!path) return;
    let live = true;
    api<T>(path).then(
      (data) => live && set({ data, loading: false, path }),
      (e) => live && set({ error: e.message, loading: false, path }),
    );
    return () => { live = false; };
  }, [path]);
  useEffect(() => {
    const cancel = load();
    window.addEventListener(CHANGED, load);
    return () => { cancel?.(); window.removeEventListener(CHANGED, load); };
  }, [load]);
  const stale = state.path !== path;
  return { data: stale ? undefined : state.data, error: stale ? undefined : state.error, loading: stale || state.loading, reload: load };
}

type Ctx = { user: User; toast: (msg: string, bad?: boolean) => void };
export const AppContext = createContext<Ctx>(null!);
export const useApp = () => useContext(AppContext);

export function useFormat() {
  const { user } = useApp();
  const tz = user.timezone;
  return {
    tz,
    today: today(tz),
    money: (n: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: user.currency, maximumFractionDigits: user.currency === "IDR" ? 0 : 2 }).format(n ?? 0),
    date: (d: string | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) =>
      d ? new Intl.DateTimeFormat("id-ID", { ...opts, timeZone: "UTC" }).format(new Date(d.slice(0, 10) + "T00:00:00Z")) : "",
    time: (iso: string) => new Intl.DateTimeFormat("id-ID", { timeZone: tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)),
    local: (iso: string | null) => (iso ? localParts(new Date(iso), tz) : ""),
  };
}

// Jalankan perubahan data: tampilkan toast sukses/gagal lalu muat ulang tampilan.
export function useRun() {
  const { toast } = useApp();
  return async (work: () => Promise<unknown>, success?: string) => {
    try {
      await work();
      if (success) toast(success);
      changed();
      return true;
    } catch (e) {
      toast((e as Error).message, true);
      return false;
    }
  };
}
