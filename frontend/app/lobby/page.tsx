"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api";

export default function Lobby() {
  const router = useRouter();
  const [contest, setContest] = useState<any>(null);
  const [rules, setRules] = useState<string>("");
  const [ack, setAck] = useState(false);
  const [ready, setReady] = useState({ fullscreen: false, clock: false });
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const active = await api.activeContest();
        const c = await api.contest(active.id);
        setContest(c);
        setRules(c.rules || "");
        const clk = await api.clock(active.id);
        setReady((r) => ({ ...r, clock: !!clk.server_now_ms }));
      } catch (e: any) {
        setErr(e.message);
      }
    })();
  }, []);

  async function checkFullscreen() {
    try {
      await document.documentElement.requestFullscreen();
      setReady((r) => ({ ...r, fullscreen: true }));
    } catch {
      setErr("Fullscreen was blocked. Allow it for the proctored contest.");
    }
  }

  const canStart = ack && ready.fullscreen && ready.clock && contest?.state === "LIVE";

  return (
    <main className="max-w-2xl mx-auto px-6 py-16">
      <h1 className="text-3xl font-bold">Contest Lobby</h1>
      {err && <p className="text-quest-bad mt-2">{err}</p>}
      {contest && (
        <>
          <p className="text-white/60 mt-1">
            {contest.title} —{" "}
            <span className="badge bg-white/10">{contest.state}</span>
          </p>

          <div className="card mt-6">
            <h2 className="font-semibold mb-2">Rules</h2>
            <p className="text-sm text-white/70 whitespace-pre-wrap">
              {rules || "Solve missions honestly. The judge decides correctness. AI-tool policy is published by organizers."}
            </p>
          </div>

          <div className="card mt-4">
            <h2 className="font-semibold mb-3">System readiness</h2>
            <ul className="space-y-2 text-sm">
              <li className="flex justify-between">
                <span>Server clock reachable</span>
                <span className={ready.clock ? "text-quest-good" : "text-white/40"}>
                  {ready.clock ? "OK" : "…"}
                </span>
              </li>
              <li className="flex justify-between items-center">
                <span>Fullscreen (proctoring)</span>
                {ready.fullscreen ? (
                  <span className="text-quest-good">OK</span>
                ) : (
                  <button className="btn-ghost text-xs" onClick={checkFullscreen}>Enable</button>
                )}
              </li>
            </ul>
          </div>

          <label className="flex items-center gap-2 mt-4 text-sm text-white/70">
            <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
            I have read the rules and understand my activity is proctored and logged.
          </label>

          <button
            className="btn-primary w-full mt-4"
            disabled={!canStart}
            onClick={() => router.push(`/contest/${contest.id}`)}
          >
            {contest.state !== "LIVE" ? "Waiting for contest to go LIVE" : "Enter Quest Dashboard"}
          </button>
        </>
      )}
    </main>
  );
}
