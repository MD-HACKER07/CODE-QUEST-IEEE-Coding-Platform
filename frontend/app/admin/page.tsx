"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  LayoutDashboard, CalendarPlus, FileCode2, Users, ListChecks,
  Megaphone, Trophy, ShieldAlert, Settings, LogOut, Radio, Video,
} from "lucide-react";
import { api, currentRole, clearSession } from "@/lib/api";
import { cn } from "@/lib/cn";

import Overview from "./sections/Overview";
import Events from "./sections/Events";
import Problems from "./sections/Problems";
import Participants from "./sections/Participants";
import Monitoring from "./sections/Monitoring";
import Announcements from "./sections/Announcements";
import Results from "./sections/Results";
import Integrity from "./sections/Integrity";
import SettingsSection from "./sections/SettingsSection";
import LiveCameras from "./sections/LiveCameras";

const NAV = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "monitoring", label: "Live Monitoring", icon: Radio, live: true },
  { key: "cameras", label: "Live Cameras", icon: Video, live: true },
  { key: "events", label: "Events & Config", icon: CalendarPlus },
  { key: "problems", label: "Problems", icon: FileCode2 },
  { key: "participants", label: "Participants", icon: Users },
  { key: "announcements", label: "Announcements", icon: Megaphone },
  { key: "results", label: "Results", icon: Trophy },
  { key: "integrity", label: "Integrity", icon: ShieldAlert },
  { key: "settings", label: "Settings", icon: Settings },
];

export interface AdminCtx {
  contestId: string | null;
  setContestId: (id: string) => void;
  contests: any[];
  refreshContests: () => Promise<void>;
}

export default function Admin() {
  const router = useRouter();
  const [tab, setTab] = useState("overview");
  const [contestId, setContestId] = useState<string | null>(null);
  const [contests, setContests] = useState<any[]>([]);
  const [ready, setReady] = useState(false);

  async function refreshContests() {
    const list = await api.adminContests();
    setContests(list);
    setContestId((cur) => cur ?? (list[0]?.id ?? null));
  }

  useEffect(() => {
    const role = currentRole();
    if (!role || !["contest_admin", "tech_admin", "problem_setter"].includes(role)) {
      router.push("/login");
      return;
    }
    refreshContests().finally(() => setReady(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ctx: AdminCtx = { contestId, setContestId, contests, refreshContests };
  const current = contests.find((c) => c.id === contestId);

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-6 h-6 border-2 border-vault-gold/40 border-t-vault-gold rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen flex">
      {/* Sidebar */}
      <aside className="w-60 shrink-0 border-r border-vault-slate bg-black-soft flex flex-col">
        <div className="p-4 flex items-center gap-3 border-b border-vault-slate">
          <Image src="/ieee-logo.png" alt="IEEE" width={34} height={34} className="rounded-full" />
          <div>
            <p className="font-display text-vault-gold text-xs uppercase tracking-[0.2em]">Code Quest</p>
            <p className="text-[10px] text-vault-white/40 uppercase tracking-widest">Admin Console</p>
          </div>
        </div>

        <nav className="flex-1 p-2 space-y-1 overflow-y-auto">
          {NAV.map((n) => {
            const Icon = n.icon;
            const active = tab === n.key;
            return (
              <button
                key={n.key}
                onClick={() => setTab(n.key)}
                className={cn(
                  "w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors",
                  active ? "bg-vault-gold/15 text-vault-gold" : "text-vault-white/70 hover:bg-white/5",
                )}
              >
                <Icon size={18} />
                <span>{n.label}</span>
                {n.live && <span className="ml-auto inline-block w-2 h-2 rounded-full live-dot bg-vault-red" />}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-vault-slate">
          <button
            onClick={() => { clearSession(); router.push("/login"); }}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-sm text-vault-white/70 hover:text-vault-red hover:bg-white/5"
          >
            <LogOut size={18} /> Sign out
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-auto">
        {/* Top bar: contest selector */}
        <div className="border-b border-vault-slate bg-black-soft/60 px-6 py-3 flex items-center gap-3 flex-wrap sticky top-0 z-10 backdrop-blur">
          <ListChecks size={16} className="text-vault-white/50" />
          <span className="text-sm text-vault-white/60">Active event:</span>
          <select
            className="input w-auto min-w-56"
            value={contestId ?? ""}
            onChange={(e) => setContestId(e.target.value)}
          >
            {contests.length === 0 && <option value="">No events yet — create one</option>}
            {contests.map((c) => (
              <option key={c.id} value={c.id}>{c.title} · {c.state}</option>
            ))}
          </select>
          {current && (
            <span className={cn(
              "px-2 py-0.5 rounded text-xs font-medium",
              current.state === "LIVE" ? "bg-emerald-500/15 text-emerald-400" : "bg-vault-slate/40 text-vault-white/70",
            )}>
              {current.state}
            </span>
          )}
        </div>

        <div className="p-6">
          {tab === "overview" && <Overview ctx={ctx} />}
          {tab === "monitoring" && <Monitoring ctx={ctx} />}
          {tab === "cameras" && <LiveCameras ctx={ctx} />}
          {tab === "events" && <Events ctx={ctx} />}
          {tab === "problems" && <Problems ctx={ctx} />}
          {tab === "participants" && <Participants ctx={ctx} />}
          {tab === "announcements" && <Announcements ctx={ctx} />}
          {tab === "results" && <Results ctx={ctx} />}
          {tab === "integrity" && <Integrity ctx={ctx} />}
          {tab === "settings" && <SettingsSection ctx={ctx} />}
        </div>
      </main>
    </div>
  );
}
