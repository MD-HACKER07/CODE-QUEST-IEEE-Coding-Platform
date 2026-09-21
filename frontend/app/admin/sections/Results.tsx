"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { AdminCtx } from "../page";
import { Card, PageHeader, SectionTitle, Notice, Empty } from "@/components/ui";
import { Download, Lock, Medal } from "lucide-react";

export default function Results({ ctx }: { ctx: AdminCtx }) {
  const [rows, setRows] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    if (!ctx.contestId) return;
    setRows(await api.leaderboard(ctx.contestId));
  }
  useEffect(() => { load(); const t = setInterval(load, 6000); return () => clearInterval(t); /* eslint-disable-next-line */ }, [ctx.contestId]);

  async function finalize() {
    if (!ctx.contestId) return;
    if (!confirm("Finalize the contest? This recomputes all scores and locks results.")) return;
    setErr(null); setMsg(null);
    try {
      const res = await api.adminFinalize(ctx.contestId);
      setMsg(`Finalized. Recomputed ${res.recomputed ?? ""} score rows.`);
      await ctx.refreshContests();
      load();
    } catch (e: any) { setErr(e.message); }
  }

  function exportCsv() {
    if (!ctx.contestId) return;
    const token = localStorage.getItem("cq_token");
    // Open with token in query (backend accepts token query param).
    window.open(`${api.resultsCsvUrl(ctx.contestId)}?token=${encodeURIComponent(token || "")}`, "_blank");
  }

  if (!ctx.contestId) return <><PageHeader title="Results" /><Empty>No event selected.</Empty></>;

  const medal = (rank: number) => (rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `#${rank}`);

  return (
    <>
      <PageHeader
        title="Results & Leaderboard"
        subtitle="Live rankings. Finalize to lock and recompute."
        actions={
          <>
            <button className="btn-ghost" onClick={exportCsv}><Download size={16} /> Export CSV</button>
            <button className="btn-danger" onClick={finalize}><Lock size={16} /> Finalize</button>
          </>
        }
      />
      {msg && <div className="mb-3"><Notice kind="ok">{msg}</Notice></div>}
      {err && <div className="mb-3"><Notice kind="err">{err}</Notice></div>}

      <Card>
        <SectionTitle>Standings</SectionTitle>
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-vault-white/50 border-b border-vault-slate">
                <th className="py-2 px-2 font-medium">Rank</th>
                <th className="py-2 px-2 font-medium">Participant</th>
                <th className="py-2 px-2 font-medium">Solved</th>
                <th className="py-2 px-2 font-medium text-right">Score</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && <tr><td colSpan={4}><Empty>No scores yet.</Empty></td></tr>}
              {rows.map((r) => (
                <tr key={r.user_id} className="border-b border-vault-slate/40 hover:bg-white/5">
                  <td className="py-2 px-2 font-display">{medal(r.rank)}</td>
                  <td className="py-2 px-2">{r.display_name}</td>
                  <td className="py-2 px-2">{r.solved}</td>
                  <td className="py-2 px-2 text-right text-vault-gold font-bold">{r.total_score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}
