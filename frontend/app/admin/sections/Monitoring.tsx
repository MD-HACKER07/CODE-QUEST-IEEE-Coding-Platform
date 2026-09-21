"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { AdminCtx } from "../page";
import { Card, PageHeader, StatCard, SectionTitle, Empty, Badge, verdictTone } from "@/components/ui";
import { Radio, Cpu, Timer, ShieldAlert } from "lucide-react";

// Feature: real-time monitoring with rolling submissions-per-interval sparkline,
// live feed, queue health, and integrity alert stream.
export default function Monitoring({ ctx }: { ctx: AdminCtx }) {
  const [stats, setStats] = useState<any>(null);
  const [subs, setSubs] = useState<any[]>([]);
  const [integrity, setIntegrity] = useState<any[]>([]);
  const [spark, setSpark] = useState<number[]>([]);
  const [paused, setPaused] = useState(false);
  const lastTotal = useRef<number | null>(null);

  async function load() {
    if (!ctx.contestId || paused) return;
    try {
      const st = await api.adminStats(ctx.contestId);
      setStats(st);
      setSubs(await api.adminSubmissions(ctx.contestId));
      setIntegrity(await api.adminIntegrity(ctx.contestId));
      // Build a rolling sparkline of new submissions per tick.
      const t = st.total_submissions ?? 0;
      if (lastTotal.current !== null) {
        const delta = Math.max(0, t - lastTotal.current);
        setSpark((s) => [...s.slice(-29), delta]);
      }
      lastTotal.current = t;
    } catch { /* ignore */ }
  }
  useEffect(() => {
    load();
    const iv = setInterval(load, 3000);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.contestId, paused]);

  if (!ctx.contestId) {
    return <><PageHeader title="Live Monitoring" /><Empty>No event selected.</Empty></>;
  }

  const max = Math.max(1, ...spark);

  return (
    <>
      <PageHeader
        title="Live Monitoring"
        subtitle="Auto-refreshing every 3s."
        actions={
          <button className={paused ? "btn-primary" : "btn-outline"} onClick={() => setPaused((p) => !p)}>
            {paused ? "Resume" : "Pause"} live
          </button>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Queue depth" value={stats?.queue_depth ?? 0} icon={<Timer size={18} />} accent={stats?.queue_depth > 20 ? "red" : undefined} />
        <StatCard label="Running now" value={stats?.running ?? 0} icon={<Cpu size={18} />} accent="gold" />
        <StatCard label="Subs / min" value={stats?.submissions_last_min ?? 0} icon={<Radio size={18} />} />
        <StatCard label="Integrity" value={stats?.integrity_events ?? 0} icon={<ShieldAlert size={18} />} accent="red" />
      </div>

      <Card className="mt-4">
        <SectionTitle>Submission throughput (last {spark.length} ticks)</SectionTitle>
        <div className="mt-3 flex items-end gap-1 h-24">
          {spark.length === 0 && <Empty>Collecting data…</Empty>}
          {spark.map((n, i) => (
            <div key={i} className="flex-1 bg-vault-gold/70 rounded-t" style={{ height: `${(n / max) * 100}%`, minHeight: n > 0 ? 3 : 1 }} title={`${n}`} />
          ))}
        </div>
      </Card>

      <div className="grid md:grid-cols-2 gap-4 mt-4">
        <Card>
          <SectionTitle>Live submission feed</SectionTitle>
          <div className="mt-3 max-h-96 overflow-y-auto text-sm">
            {subs.length === 0 && <Empty>No submissions yet.</Empty>}
            {subs.map((s) => (
              <div key={s.id} className="flex items-center justify-between border-b border-vault-slate/40 py-1.5">
                <div className="min-w-0">
                  <p className="truncate">{s.user}</p>
                  <p className="text-xs text-vault-white/40 truncate">{s.problem} · {s.language} · {s.passed}/{s.total}</p>
                </div>
                <Badge tone={verdictTone(s.verdict)}>{s.verdict}</Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card accent="red">
          <SectionTitle red>Integrity alerts (review only)</SectionTitle>
          <div className="mt-3 max-h-96 overflow-y-auto text-sm">
            {integrity.length === 0 && <Empty>No integrity events.</Empty>}
            {integrity.map((e, i) => (
              <div key={i} className="flex items-center justify-between border-b border-vault-slate/40 py-1.5">
                <span className="truncate">{e.display_name}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge tone="red">{e.type}</Badge>
                  <span className="text-xs text-vault-white/30">{new Date(e.created_at).toLocaleTimeString()}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
