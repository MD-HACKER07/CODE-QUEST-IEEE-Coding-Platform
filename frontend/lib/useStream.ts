"use client";

import { useEffect, useState } from "react";
import { API_BASE } from "./api";

// Subscribes to the backend SSE stream for authoritative clock, leaderboard
// top slice and personal rank. EventSource can't set headers, so we pass the
// token as a query param the backend also accepts via middleware fallback.
export interface StreamData {
  clock?: any;
  leaderboard?: any[];
  me?: { rank: number; total_score: number; participants: number };
}

export function useStream(contestId: string | null) {
  const [data, setData] = useState<StreamData>({});

  useEffect(() => {
    if (!contestId) return;
    const token = typeof window !== "undefined" ? localStorage.getItem("cq_token") : null;
    if (!token) return;

    // Prefer fetch-based polling fallback if EventSource auth is unavailable.
    const es = new EventSource(
      `${API_BASE}/contests/${contestId}/stream?token=${encodeURIComponent(token)}`,
    );
    es.addEventListener("clock", (e) => setData((d) => ({ ...d, clock: JSON.parse((e as MessageEvent).data) })));
    es.addEventListener("leaderboard", (e) => setData((d) => ({ ...d, leaderboard: JSON.parse((e as MessageEvent).data) })));
    es.addEventListener("me", (e) => setData((d) => ({ ...d, me: JSON.parse((e as MessageEvent).data) })));
    es.onerror = () => { /* browser auto-reconnects */ };

    return () => es.close();
  }, [contestId]);

  return data;
}

export function formatMS(ms: number): string {
  if (ms <= 0) return "00:00:00";
  const s = Math.floor(ms / 1000);
  const h = String(Math.floor(s / 3600)).padStart(2, "0");
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
  const sec = String(s % 60).padStart(2, "0");
  return `${h}:${m}:${sec}`;
}
