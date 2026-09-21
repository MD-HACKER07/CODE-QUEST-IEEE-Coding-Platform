"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ShieldCheck, Clock, CheckCircle2, ArrowRight } from "lucide-react";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";

export default function Lobby() {
  const router = useRouter();
  const [contest, setContest] = useState<any>(null);
  const [rules, setRules] = useState<string>("");
  const [ack, setAck] = useState(false);
  const [clockOk, setClockOk] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const active = await api.activeContest();
        const c = await api.contest(active.id);
        setContest({ ...c, state: active.state });
        setRules(c.rules || "");
        const clk = await api.clock(active.id);
        setClockOk(!!clk.server_now_ms);
      } catch (e: any) {
        setErr(e.message);
      }
    })();
  }, []);

  const isLive = contest?.state === "LIVE";
  const canProceed = ack && clockOk && isLive;

  return (
    <main className="min-h-screen relative overflow-hidden">
      <div className="absolute inset-0 vault-grid" />
      <div className="relative max-w-2xl mx-auto px-6 py-14">
        <div className="flex items-center gap-3 mb-6">
          <Image src="/ieee-logo.png" alt="IEEE" width={42} height={42} className="rounded-full" />
          <div>
            <p className="font-display text-vault-gold text-sm uppercase tracking-[0.25em]">Code Quest</p>
            <h1 className="font-display text-2xl font-bold">Contest Lobby</h1>
          </div>
        </div>

        {err && <p className="text-vault-red text-sm mb-3">{err}</p>}

        {contest && (
          <>
            <div className="card flex items-center justify-between">
              <div>
                <p className="font-medium">{contest.title}</p>
                <p className="text-xs text-vault-white/40">Event status</p>
              </div>
              <span className={cn("px-2 py-0.5 rounded text-xs font-medium",
                isLive ? "bg-emerald-500/15 text-emerald-400" : "bg-vault-slate/40 text-vault-white/70")}>
                {contest.state}
              </span>
            </div>

            <div className="card mt-4">
              <p className="section-title mb-2">Rules & AI policy</p>
              <p className="text-sm text-vault-white/70 whitespace-pre-wrap">
                {rules || "Solve missions honestly. The judge decides correctness. The AI-tool policy is published by organizers. Your activity is proctored and monitored live."}
              </p>
            </div>

            <div className="card mt-4">
              <p className="section-title mb-3">Readiness</p>
              <ul className="space-y-2 text-sm">
                <li className="flex justify-between items-center">
                  <span className="flex items-center gap-2"><Clock size={16} className="text-vault-white/50" /> Server clock reachable</span>
                  <span className={clockOk ? "text-emerald-400" : "text-vault-white/40"}>{clockOk ? "OK" : "…"}</span>
                </li>
                <li className="flex justify-between items-center">
                  <span className="flex items-center gap-2"><ShieldCheck size={16} className="text-vault-white/50" /> Proctoring & system check</span>
                  <span className="text-vault-white/40">Next step</span>
                </li>
              </ul>
            </div>

            <label className="flex items-center gap-2 mt-4 text-sm text-vault-white/70">
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
              I have read the rules and understand my activity is proctored, monitored live (camera & mic), and logged.
            </label>

            <button
              className="btn-primary w-full mt-4"
              disabled={!canProceed}
              onClick={() => router.push(`/contest/${contest.id}/check`)}
            >
              {!isLive ? "Waiting for contest to go LIVE" : <>Continue to System Check <ArrowRight size={16} /></>}
            </button>
          </>
        )}
      </div>
    </main>
  );
}
