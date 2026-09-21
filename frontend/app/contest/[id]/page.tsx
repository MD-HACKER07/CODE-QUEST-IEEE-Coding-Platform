"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { api } from "@/lib/api";
import { useStream, formatMS } from "@/lib/useStream";
import { useProctor } from "@/lib/proctor";

const stateColors: Record<string, string> = {
  LOCKED: "bg-white/10 text-white/50",
  AVAILABLE: "bg-quest-accent/30 text-quest-accent",
  IN_PROGRESS: "bg-quest-gold/20 text-quest-gold",
  SOLVED: "bg-quest-good/20 text-quest-good",
  DISABLED: "bg-quest-bad/20 text-quest-bad",
};

export default function Dashboard() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const stream = useStream(id);
  const proctor = useProctor({ contestId: id, enabled: true });

  const [missions, setMissions] = useState<any[]>([]);
  const [wallet, setWallet] = useState<any>(null);
  const [powerups, setPowerups] = useState<any[]>([]);
  const [announcements, setAnnouncements] = useState<any[]>([]);

  async function refresh() {
    try {
      setMissions(await api.missions(id));
      setWallet(await api.wallet(id));
      setPowerups(await api.powerups(id));
      setAnnouncements(await api.announcements(id));
    } catch {
      /* transient */
    }
  }

  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 8000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const clock = stream.clock;

  return (
    <main className="max-w-6xl mx-auto px-4 py-6">
      {/* Header */}
      <header className="card flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">CODE QUEST</h1>
          <p className="text-xs text-white/50">Quest Dashboard</p>
        </div>
        <div className="text-center">
          <div className="text-2xl font-mono text-quest-gold">
            {clock ? formatMS(clock.remaining_ms) : "--:--:--"}
          </div>
          <p className="text-xs text-white/50">
            {clock?.state ?? ""} {clock?.running ? "• live" : ""}
          </p>
        </div>
        <div className="text-right text-xs">
          {!proctor.state.fullscreen && (
            <button className="btn-ghost text-xs mb-1" onClick={proctor.enterFullscreen}>
              Re-enter fullscreen
            </button>
          )}
          <p className="text-white/40">Proctor flags: {proctor.state.warnings}</p>
        </div>
      </header>

      {proctor.state.lastEvent && (
        <div className="mt-3 text-xs text-quest-bad">
          Integrity notice: “{proctor.state.lastEvent}” was recorded and reported to organizers.
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-4">
        <StatCard label="Score" value={stream.me?.total_score ?? 0} />
        <StatCard label="Rank" value={stream.me ? `#${stream.me.rank}` : "—"}
          sub={stream.me ? `of ${stream.me.participants}` : ""} />
        <StatCard label="Coins" value={wallet?.coins ?? 0} gold />
        <StatCard label="Power-ups" value={powerups.reduce((n, p) => n + (p.quantity - p.used_count), 0)} />
      </div>

      <div className="grid md:grid-cols-3 gap-4 mt-4">
        {/* Missions */}
        <section className="md:col-span-2 card">
          <h2 className="font-semibold mb-3">Mission Board</h2>
          <div className="space-y-2">
            {missions.map((m) => {
              const openable = ["AVAILABLE", "IN_PROGRESS", "SOLVED"].includes(m.state);
              return (
                <div key={m.problem_id}
                  className="flex items-center justify-between bg-black/20 rounded-lg px-3 py-2">
                  <div>
                    <p className="font-medium">
                      {m.is_final_boss ? "👑 " : ""}{m.title}
                    </p>
                    <p className="text-xs text-white/40">
                      {m.difficulty} • {m.max_score} pts
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className={`badge ${stateColors[m.state]}`}>{m.state}</span>
                    <button className="btn-ghost text-xs" disabled={!openable}
                      onClick={() => router.push(`/contest/${id}/mission/${m.problem_id}`)}>
                      {m.state === "SOLVED" ? "Review" : "Open"}
                    </button>
                  </div>
                </div>
              );
            })}
            {missions.length === 0 && <p className="text-white/40 text-sm">No missions yet.</p>}
          </div>
        </section>

        {/* Leaderboard + announcements */}
        <section className="space-y-4">
          <div className="card">
            <h2 className="font-semibold mb-3">Leaderboard</h2>
            <ol className="space-y-1 text-sm">
              {(stream.leaderboard ?? []).map((r) => (
                <li key={r.user_id} className="flex justify-between">
                  <span className="text-white/70">#{r.rank} {r.display_name}</span>
                  <span className="text-quest-gold">{r.total_score}</span>
                </li>
              ))}
            </ol>
          </div>
          <div className="card">
            <h2 className="font-semibold mb-3">Announcements</h2>
            <ul className="space-y-2 text-sm">
              {announcements.map((a, i) => (
                <li key={i} className={a.severity === "critical" ? "text-quest-bad" : "text-white/60"}>
                  {a.message}
                </li>
              ))}
              {announcements.length === 0 && <p className="text-white/40">No messages.</p>}
            </ul>
          </div>
          <div className="card">
            <h2 className="font-semibold mb-2">Power-ups</h2>
            <ul className="space-y-2 text-sm">
              {powerups.map((p) => (
                <li key={p.id} className="flex justify-between items-center">
                  <span>{p.name} <span className="text-white/40">x{p.quantity - p.used_count}</span></span>
                  <button className="btn-ghost text-xs" disabled={p.quantity - p.used_count <= 0}
                    onClick={async () => { await api.usePowerup(p.id, id); refresh(); }}>
                    Use
                  </button>
                </li>
              ))}
              {powerups.length === 0 && <p className="text-white/40">None owned.</p>}
            </ul>
          </div>
        </section>
      </div>
    </main>
  );
}

function StatCard({ label, value, sub, gold }: { label: string; value: any; sub?: string; gold?: boolean }) {
  return (
    <div className="card">
      <p className="text-xs text-white/50">{label}</p>
      <p className={`text-2xl font-bold ${gold ? "text-quest-gold" : ""}`}>{value}</p>
      {sub && <p className="text-xs text-white/40">{sub}</p>}
    </div>
  );
}
