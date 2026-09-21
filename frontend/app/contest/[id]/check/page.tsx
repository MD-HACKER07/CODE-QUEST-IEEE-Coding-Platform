"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Image from "next/image";
import { CheckCircle2, AlertTriangle, XCircle, Loader2, ShieldCheck, Camera } from "lucide-react";
import { runSystemChecks, allBlocking, CheckResult } from "@/lib/systemcheck";
import { cn } from "@/lib/cn";

export default function SystemCheck() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [results, setResults] = useState<CheckResult[]>([]);
  const [running, setRunning] = useState(false);
  const [ack, setAck] = useState(false);

  async function run() {
    setRunning(true);
    setResults([]);
    const r = await runSystemChecks();
    setResults(r);
    setRunning(false);
  }

  useEffect(() => { run(); /* eslint-disable-next-line */ }, []);

  const passable = results.length > 0 && allBlocking(results);
  const canEnter = passable && ack;

  async function enter() {
    // Ensure fullscreen for the proctored round, then go to the dashboard.
    try { await document.documentElement.requestFullscreen(); } catch { /* user may deny */ }
    router.push(`/contest/${id}`);
  }

  const Icon = (s: string) =>
    s === "pass" ? <CheckCircle2 className="text-emerald-400" size={18} />
    : s === "warn" ? <AlertTriangle className="text-vault-gold" size={18} />
    : s === "fail" ? <XCircle className="text-vault-red" size={18} />
    : <Loader2 className="animate-spin text-vault-white/50" size={18} />;

  return (
    <main className="min-h-screen relative overflow-hidden">
      <div className="absolute inset-0 vault-grid" />
      <div className="absolute inset-0 vault-scanlines opacity-60" />
      <div className="relative max-w-2xl mx-auto px-6 py-12">
        <div className="flex items-center gap-3 mb-6">
          <Image src="/ieee-logo.png" alt="IEEE" width={42} height={42} className="rounded-full" />
          <div>
            <p className="font-display text-vault-gold text-sm uppercase tracking-[0.25em]">Code Quest</p>
            <h1 className="font-display text-2xl font-bold">System & Proctoring Check</h1>
          </div>
        </div>

        <div className="card">
          <div className="flex items-center gap-2 mb-3">
            <ShieldCheck className="text-vault-gold" size={18} />
            <p className="section-title">Readiness checks</p>
          </div>
          <p className="text-sm text-vault-white/60 mb-4">
            Before entering the coding round, your environment is verified. Camera and microphone
            must be allowed — you will be <b>monitored live</b> by organizers during the contest.
          </p>

          <div className="space-y-2">
            {results.map((r) => (
              <div key={r.id} className="flex items-start gap-3 bg-black/30 rounded-lg px-3 py-2">
                <span className="mt-0.5">{Icon(r.status)}</span>
                <div>
                  <p className="text-sm">{r.label}</p>
                  {r.detail && (
                    <p className={cn("text-xs mt-0.5",
                      r.status === "fail" ? "text-vault-red" : r.status === "warn" ? "text-vault-gold" : "text-vault-white/40")}>
                      {r.detail}
                    </p>
                  )}
                </div>
              </div>
            ))}
            {results.length === 0 && (
              <div className="flex items-center gap-2 text-vault-white/50 text-sm py-4">
                <Loader2 className="animate-spin" size={16} /> Running checks…
              </div>
            )}
          </div>

          <div className="mt-4 rounded-lg bg-vault-gold/5 border border-vault-gold/20 p-3 text-xs text-vault-white/60 flex gap-2">
            <Camera size={16} className="text-vault-gold shrink-0" />
            <span>
              Honest note: a browser cannot list every installed extension. These checks are
              deterrence + detection. Final integrity is confirmed by in-room invigilators.
            </span>
          </div>

          <label className="flex items-center gap-2 mt-4 text-sm text-vault-white/70">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
            I consent to live camera/microphone monitoring during the contest and confirm my
            environment is clean.
          </label>

          <div className="flex gap-2 mt-4">
            <button className="btn-outline" onClick={run} disabled={running}>Re-run checks</button>
            <button className="btn-primary flex-1" onClick={enter} disabled={!canEnter}>
              {!passable ? "Resolve failures to continue" : !ack ? "Confirm consent to continue" : "Enter the contest"}
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
