"use client";

import { useEffect, useState } from "react";
import { Activity, Users, Cpu, ShieldAlert, Trophy, Timer, Zap } from "lucide-react";
import { api } from "@/lib/api";
import { AdminCtx } from "../page";
import { Card, PageHeader, StatCard, SectionTitle, Empty, Badge, verdictTone } from "@/components/ui";

export default function Overview({ ctx }: { ctx: AdminCtx }) {
  const [stats, setStats] = useState<any>(null);
  const [subs, setSubs] = useState<any[]>([]);

  async function load() {
    if (!ctx.contestId) return;
    try {
      setStats(await api.adminStats(ctx.contestId));
      setSubs(await api.adminSubmissions(ctx.contestId));
    } catch { /* ignore */ }
  }
  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.contestId]);

  if (!ctx.contestId) {
    return (
      <>
        <PageHeader title="Overview" subtitle="Create an event to get started." />
        <Empty>No event selected.</Empty>
      </>
    );
  }

  const v = stats?.verdicts ?? {};
  const accepted = v["ACCEPTED"] ?? 0;
  const total = stats?.total_submissions ?? 0;
  const acRate = total ? Math.round((accepted / total) * 100) : 0;

  return (
    <>
      <PageHeader title="Overview" subtitle="Real-time snapshot of the contest." />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Participants" value={stats?.participants ?? "—"} icon={<Users size={18} />} />
        <StatCard label="Active (5 min)" value={stats?.active_participants ?? "—"} sub="recently submitting" icon={<Activity size={18} />} accent="gold" />
        <StatCard label="Submissions" value={total} sub={`${stats?.submissions_last_min ?? 0}/min now`} icon={<Cpu size={18} />} />
        <StatCard label="Accept rate" value={`${acRate}%`} sub={`${accepted} accepted`} icon={<Trophy size={18} />} accent="gold" />
        <StatCard label="Queue depth" value={stats?.queue_depth ?? 0} icon={<Timer size={18} />} />
        <StatCard label="Pending" value={stats?.pending ?? 0} icon={<Zap size={18} />} />
        <StatCard label="Running" value={stats?.running ?? 0} icon={<Cpu size={18} />} />
        <StatCard label="Integrity events" value={stats?.integrity_events ?? 0} icon={<ShieldAlert size={18} />} accent="red" />
      </div>

      <div className="grid md:grid-cols-2 gap-4 mt-6">
        <Card>
          <SectionTitle>Verdict breakdown</SectionTitle>
          <div className="mt-3 space-y-2">
            {Object.keys(v).length === 0 && <Empty>No submissions yet.</Empty>}
            {Object.entries(v).map(([verdict, count]) => {
              const pct = total ? Math.round(((count as number) / total) * 100) : 0;
              return (
                <div key={verdict}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-vault-white/70">{verdict}</span>
                    <span className="text-vault-white/50">{count as number} · {pct}%</span>
                  </div>
                  <div className="h-1.5 rounded bg-vault-slate/40 overflow-hidden">
                    <div
                      className={verdict === "ACCEPTED" ? "h-full bg-emerald-400" : verdict === "PENDING" || verdict === "RUNNING" ? "h-full bg-vault-gold" : "h-full bg-vault-red"}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <Card>
          <SectionTitle>Latest submissions</SectionTitle>
          <div className="mt-3 max-h-72 overflow-y-auto text-sm">
            {subs.length === 0 && <Empty>No submissions yet.</Empty>}
            {subs.slice(0, 12).map((s) => (
              <div key={s.id} className="flex items-center justify-between border-b border-vault-slate/40 py-1.5">
                <div className="min-w-0">
                  <p className="truncate">{s.user}</p>
                  <p className="text-xs text-vault-white/40 truncate">{s.problem} · {s.language}</p>
                </div>
                <Badge tone={verdictTone(s.verdict)}>{s.verdict}</Badge>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
