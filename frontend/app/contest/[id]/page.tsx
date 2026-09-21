"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import {
  Trophy, Coins, Zap, Timer, ShieldAlert, Flag, Lock, PlayCircle,
  CheckCircle2, Megaphone, LogOut, Crown,
} from "lucide-react";
import { api, clearSession } from "@/lib/api";
import { useStream, formatMS } from "@/lib/useStream";
import { useProctor } from "@/lib/proctor";
import { useCameraMonitor } from "@/lib/useCameraMonitor";
import { cn } from "@/lib/cn";
import { Video } from "lucide-react";

const stateIcon: Record<string, any> = {
  LOCKED: Lock, AVAILABLE: PlayCircle, IN_PROGRESS: PlayCircle, SOLVED: CheckCircle2, DISABLED: Lock,
};
const stateTone: Record<string, string> = {
  LOCKED: "text-vault-white/40 bg-vault-slate/30",
  AVAILABLE: "text-vault-gold bg-vault-gold/15",
  IN_PROGRESS: "text-vault-gold bg-vault-gold/15",
  SOLVED: "text-emerald-400 bg-emerald-500/15",
  DISABLED: "text-vault-red bg-vault-red/15",
};

export default function Dashboard() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const stream = useStream(id);
  const proctor = useProctor({ contestId: id, enabled: true });
  const camera = useCameraMonitor(id, true);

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
    } catch { /* transient */ }
  }
  useEffect(() => {
    refresh();
    const t = setInterval(refresh, 8000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const clock = stream.clock;
  const remaining = clock ? clock.remaining_ms : 0;
  const lowTime = remaining > 0 && remaining < 10 * 60 * 1000;
  const solved = missions.filter((m) => m.state === "SOLVED").length;
  const progress = missions.length ? Math.round((solved / missions.length) * 100) : 0;
  const powerCount = powerups.reduce((n, p) => n + (p.quantity - p.used_count), 0);

  return (
    <main className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-vault-slate bg-black/80 backdrop-blur">
        <div className="max-w-7xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Image src="/ieee-logo.png" alt="IEEE" width={34} height={34} className="rounded-full" />
            <div>
              <p className="font-display text-vault-gold text-sm uppercase tracking-[0.2em]">Code Quest</p>
              <p className="text-[10px] text-vault-white/40 uppercase tracking-widest">Quest Dashboard</p>
            </div>
          </div>

          <div className="text-center">
            <div className={cn("font-mono text-2xl", lowTime ? "text-vault-red animate-pulse-glow" : "text-vault-gold")}>
              {clock ? formatMS(remaining) : "--:--:--"}
            </div>
            <p className="text-[10px] text-vault-white/40 uppercase tracking-widest flex items-center gap-1 justify-center">
              {clock?.running && <span className="inline-block w-1.5 h-1.5 rounded-full live-dot bg-vault-red" />}
              {clock?.state ?? ""}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className={cn("hidden sm:flex items-center gap-1.5 text-xs px-2 py-1 rounded",
              camera.active ? "bg-vault-red/15 text-vault-red" : "bg-vault-slate/40 text-vault-white/50")}>
              <Video size={13} />
              {camera.active
                ? <><span className="inline-block w-1.5 h-1.5 rounded-full live-dot bg-vault-red" /> LIVE</>
                : "cam off"}
            </div>
            {!proctor.state.fullscreen && (
              <button className="btn-outline text-xs" onClick={proctor.enterFullscreen}>Fullscreen</button>
            )}
            <div className="text-right hidden sm:block">
              <p className="text-xs text-vault-white/40">Proctor flags</p>
              <p className={cn("font-mono text-sm", proctor.state.warnings > 0 ? "text-vault-red" : "text-vault-white/60")}>
                {proctor.state.warnings}
              </p>
            </div>
            <button className="btn-ghost text-xs" onClick={() => { clearSession(); router.push("/login"); }}>
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      {camera.error && (
        <div className="bg-vault-red/15 border-b border-vault-red/40 text-center py-1.5 text-xs text-vault-red">
          <Video size={12} className="inline mr-1" />
          {camera.error} Live monitoring is required — allow camera access and reload.
        </div>
      )}
      {camera.active && (
        <div className="bg-vault-red/10 border-b border-vault-red/20 text-center py-1 text-xs text-vault-white/60">
          <Video size={11} className="inline mr-1 text-vault-red" />
          You are being monitored live by organizers.
        </div>
      )}
      {proctor.state.lastEvent && (
        <div className="bg-vault-red/10 border-b border-vault-red/30 text-center py-1.5 text-xs text-vault-red">
          <ShieldAlert size={12} className="inline mr-1" />
          Integrity notice: “{proctor.state.lastEvent}” recorded and reported to organizers.
        </div>
      )}

      <div className="max-w-7xl mx-auto px-4 py-6">
        {/* Stat cards */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          <Stat icon={<Trophy size={18} />} label="Score" value={stream.me?.total_score ?? 0} gold />
          <Stat icon={<Flag size={18} />} label="Rank" value={stream.me ? `#${stream.me.rank}` : "—"} sub={stream.me ? `of ${stream.me.participants}` : ""} />
          <Stat icon={<Coins size={18} />} label="Coins" value={wallet?.coins ?? 0} gold />
          <Stat icon={<Zap size={18} />} label="Power-ups" value={powerCount} />
          <Stat icon={<CheckCircle2 size={18} />} label="Solved" value={`${solved}/${missions.length}`} />
        </div>

        {/* Progress bar */}
        <div className="mt-4 card">
          <div className="flex justify-between text-xs mb-2">
            <span className="section-title">Quest progress</span>
            <span className="text-vault-white/50">{progress}% complete</span>
          </div>
          <div className="h-2 rounded-full bg-vault-slate/40 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-vault-gold to-vault-gold-bright transition-all" style={{ width: `${progress}%` }} />
          </div>
        </div>

        <div className="grid lg:grid-cols-3 gap-4 mt-4">
          {/* Missions */}
          <section className="lg:col-span-2 card">
            <h2 className="section-title mb-3">Mission Board</h2>
            <div className="space-y-2">
              {missions.length === 0 && <p className="text-vault-white/40 text-sm py-4 text-center">Waiting for missions…</p>}
              {missions.map((m) => {
                const Icon = stateIcon[m.state] ?? Lock;
                const openable = ["AVAILABLE", "IN_PROGRESS", "SOLVED"].includes(m.state);
                return (
                  <div key={m.problem_id}
                    className={cn(
                      "flex items-center justify-between rounded-lg px-4 py-3 border transition-colors",
                      m.state === "SOLVED" ? "border-emerald-500/30 bg-emerald-500/5"
                        : openable ? "border-vault-gold/30 bg-black/20 hover:border-vault-gold/50"
                        : "border-vault-slate bg-black/20 opacity-70",
                    )}>
                    <div className="flex items-center gap-3 min-w-0">
                      <span className={cn("w-9 h-9 rounded-lg flex items-center justify-center shrink-0", stateTone[m.state])}>
                        {m.is_final_boss ? <Crown size={18} /> : <Icon size={18} />}
                      </span>
                      <div className="min-w-0">
                        <p className="font-medium truncate">
                          {m.is_final_boss && <span className="text-vault-gold">FINAL BOSS · </span>}{m.title}
                        </p>
                        <p className="text-xs text-vault-white/40">{m.difficulty} · {m.max_score} pts</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={cn("px-2 py-0.5 rounded text-xs font-medium", stateTone[m.state])}>{m.state}</span>
                      <button className="btn-primary text-xs" disabled={!openable}
                        onClick={() => router.push(`/contest/${id}/mission/${m.problem_id}`)}>
                        {m.state === "SOLVED" ? "Review" : m.state === "IN_PROGRESS" ? "Continue" : "Start"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Right column */}
          <section className="space-y-4">
            {/* Leaderboard */}
            <div className="card">
              <h2 className="section-title mb-3 flex items-center gap-2"><Trophy size={14} /> Leaderboard</h2>
              <ol className="space-y-1.5 text-sm">
                {(stream.leaderboard ?? []).slice(0, 10).map((r) => {
                  const me = r.user_id === (typeof window !== "undefined" ? localStorage.getItem("cq_uid") : "");
                  return (
                    <li key={r.user_id} className={cn("flex justify-between rounded px-2 py-1", me && "bg-vault-gold/10")}>
                      <span className="text-vault-white/70 truncate">
                        <span className="font-mono text-vault-white/40 mr-2">#{r.rank}</span>{r.display_name}
                      </span>
                      <span className="text-vault-gold font-medium">{r.total_score}</span>
                    </li>
                  );
                })}
                {(stream.leaderboard ?? []).length === 0 && <p className="text-vault-white/40 text-xs">No rankings yet.</p>}
              </ol>
            </div>

            {/* Power-ups */}
            <div className="card">
              <h2 className="section-title mb-3 flex items-center gap-2"><Zap size={14} /> Power-ups</h2>
              <ul className="space-y-2 text-sm">
                {powerups.map((p) => (
                  <li key={p.id} className="flex justify-between items-center">
                    <span>{p.name} <span className="text-vault-white/40">×{p.quantity - p.used_count}</span></span>
                    <button className="btn-outline text-xs" disabled={p.quantity - p.used_count <= 0}
                      onClick={async () => { await api.usePowerup(p.id, id); refresh(); }}>Use</button>
                  </li>
                ))}
                {powerups.length === 0 && <p className="text-vault-white/40 text-xs">None owned.</p>}
              </ul>
            </div>

            {/* Announcements */}
            <div className="card">
              <h2 className="section-title mb-3 flex items-center gap-2"><Megaphone size={14} /> Announcements</h2>
              <ul className="space-y-2 text-sm max-h-48 overflow-y-auto">
                {announcements.map((a, i) => (
                  <li key={i} className={a.severity === "critical" ? "text-vault-red" : a.severity === "warning" ? "text-vault-gold" : "text-vault-white/60"}>
                    {a.message}
                  </li>
                ))}
                {announcements.length === 0 && <p className="text-vault-white/40 text-xs">No messages.</p>}
              </ul>
            </div>

            {/* Wallet transactions */}
            <div className="card">
              <h2 className="section-title mb-3 flex items-center gap-2"><Coins size={14} /> Wallet</h2>
              <p className="text-2xl font-display text-vault-gold">{wallet?.coins ?? 0} <span className="text-sm text-vault-white/40">coins</span></p>
              <ul className="mt-2 space-y-1 text-xs max-h-32 overflow-y-auto">
                {(wallet?.transactions ?? []).slice(0, 8).map((t: any, i: number) => (
                  <li key={i} className="flex justify-between text-vault-white/50">
                    <span>{t.type}</span>
                    <span className={t.amount < 0 ? "text-vault-red" : "text-emerald-400"}>{t.amount}</span>
                  </li>
                ))}
                {(!wallet?.transactions || wallet.transactions.length === 0) && <li className="text-vault-white/30">No transactions.</li>}
              </ul>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}

function Stat({ icon, label, value, sub, gold }: { icon: React.ReactNode; label: string; value: any; sub?: string; gold?: boolean }) {
  return (
    <div className="card">
      <div className="flex items-center justify-between">
        <p className="text-xs text-vault-white/50 uppercase tracking-wide">{label}</p>
        <span className={gold ? "text-vault-gold" : "text-vault-white/50"}>{icon}</span>
      </div>
      <p className={cn("font-display font-bold text-2xl mt-1", gold && "text-vault-gold")}>{value}</p>
      {sub && <p className="text-xs text-vault-white/40">{sub}</p>}
    </div>
  );
}
