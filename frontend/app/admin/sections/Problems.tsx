"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { AdminCtx } from "../page";
import { Card, PageHeader, SectionTitle, Field, Notice, Badge, Empty, verdictTone } from "@/components/ui";
import { Plus, Trash2, FlaskConical, Lightbulb, ArrowLeft, Power } from "lucide-react";

const DIFFICULTIES = ["easy", "easy_medium", "medium", "medium_hard", "hard"];

export default function Problems({ ctx }: { ctx: AdminCtx }) {
  const [problems, setProblems] = useState<any[]>([]);
  const [editing, setEditing] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  const [np, setNp] = useState<any>({
    title: "", statement: "", difficulty: "easy", max_score: 50,
    time_limit_ms: 2000, memory_limit_mb: 256, mission_order: 1,
    is_final_boss: false, unlock_type: "available", unlock_at_min: 0,
    unlock_min_score: 0, unlock_solve_count: 1,
  });

  async function load() {
    if (!ctx.contestId) return;
    setProblems(await api.adminProblems(ctx.contestId));
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [ctx.contestId]);

  function unlockRule(): any {
    switch (np.unlock_type) {
      case "time": return { type: "time", at_ms: np.unlock_at_min * 60000 };
      case "score": return { type: "score", min_score: np.unlock_min_score };
      case "manual": return { type: "manual" };
      default: return { type: "available" };
    }
  }

  async function createProblem(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setMsg(null);
    try {
      await api.adminCreateProblem({
        contest_id: ctx.contestId,
        title: np.title, statement: np.statement, difficulty: np.difficulty,
        max_score: +np.max_score, time_limit_ms: +np.time_limit_ms,
        memory_limit_mb: +np.memory_limit_mb, mission_order: +np.mission_order,
        is_final_boss: np.is_final_boss, unlock_rule: unlockRule(),
      });
      setMsg("Problem created.");
      setCreating(false);
      setNp({ ...np, title: "", statement: "" });
      load();
    } catch (e: any) { setErr(e.message); }
  }

  async function toggleStatus(p: any) {
    await api.adminSetProblemStatus(p.id, p.status === "active" ? "disabled" : "active");
    load();
  }
  async function del(p: any) {
    if (!confirm(`Delete "${p.title}"? This removes its tests, hints and submissions.`)) return;
    await api.adminDeleteProblem(p.id);
    load();
  }

  if (!ctx.contestId) return <><PageHeader title="Problems" /><Empty>No event selected.</Empty></>;
  if (editing) return <ProblemEditor pid={editing} onBack={() => { setEditing(null); load(); }} />;

  return (
    <>
      <PageHeader
        title="Problems"
        subtitle="Missions for the selected event."
        actions={<button className="btn-primary" onClick={() => setCreating((c) => !c)}><Plus size={16} /> New problem</button>}
      />
      {msg && <div className="mb-3"><Notice kind="ok">{msg}</Notice></div>}
      {err && <div className="mb-3"><Notice kind="err">{err}</Notice></div>}

      {creating && (
        <Card className="mb-4">
          <SectionTitle>Create problem</SectionTitle>
          <form onSubmit={createProblem} className="mt-3 grid md:grid-cols-2 gap-3">
            <Field label="Title"><input className="input" required value={np.title} onChange={(e) => setNp({ ...np, title: e.target.value })} /></Field>
            <Field label="Difficulty">
              <select className="input" value={np.difficulty} onChange={(e) => setNp({ ...np, difficulty: e.target.value })}>
                {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </Field>
            <div className="md:col-span-2">
              <Field label="Statement (markdown/plain)">
                <textarea className="input font-mono" rows={5} required value={np.statement} onChange={(e) => setNp({ ...np, statement: e.target.value })} />
              </Field>
            </div>
            <Field label="Max score"><input type="number" className="input" value={np.max_score} onChange={(e) => setNp({ ...np, max_score: e.target.value })} /></Field>
            <Field label="Mission order"><input type="number" className="input" value={np.mission_order} onChange={(e) => setNp({ ...np, mission_order: e.target.value })} /></Field>
            <Field label="Time limit (ms)"><input type="number" className="input" value={np.time_limit_ms} onChange={(e) => setNp({ ...np, time_limit_ms: e.target.value })} /></Field>
            <Field label="Memory limit (MB)"><input type="number" className="input" value={np.memory_limit_mb} onChange={(e) => setNp({ ...np, memory_limit_mb: e.target.value })} /></Field>
            <Field label="Unlock rule">
              <select className="input" value={np.unlock_type} onChange={(e) => setNp({ ...np, unlock_type: e.target.value })}>
                <option value="available">Available immediately</option>
                <option value="time">Time-based (after N minutes)</option>
                <option value="score">Score-based (min total score)</option>
                <option value="manual">Manual (admin unlocks)</option>
              </select>
            </Field>
            {np.unlock_type === "time" && <Field label="Unlock after (minutes)"><input type="number" className="input" value={np.unlock_at_min} onChange={(e) => setNp({ ...np, unlock_at_min: +e.target.value })} /></Field>}
            {np.unlock_type === "score" && <Field label="Min total score"><input type="number" className="input" value={np.unlock_min_score} onChange={(e) => setNp({ ...np, unlock_min_score: +e.target.value })} /></Field>}
            <label className="flex items-center gap-2 text-sm text-vault-white/70">
              <input type="checkbox" checked={np.is_final_boss} onChange={(e) => setNp({ ...np, is_final_boss: e.target.checked })} />
              Final Boss (high-value advanced challenge)
            </label>
            <div className="md:col-span-2"><button className="btn-primary w-full">Create problem</button></div>
          </form>
        </Card>
      )}

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-vault-white/50 border-b border-vault-slate">
                <th className="py-2 px-2 font-medium">#</th>
                <th className="py-2 px-2 font-medium">Title</th>
                <th className="py-2 px-2 font-medium">Difficulty</th>
                <th className="py-2 px-2 font-medium">Score</th>
                <th className="py-2 px-2 font-medium">Tests</th>
                <th className="py-2 px-2 font-medium">Hints</th>
                <th className="py-2 px-2 font-medium">Status</th>
                <th className="py-2 px-2 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {problems.length === 0 && <tr><td colSpan={8}><Empty>No problems yet. Create one above.</Empty></td></tr>}
              {problems.map((p) => (
                <tr key={p.id} className="border-b border-vault-slate/40 hover:bg-white/5">
                  <td className="py-2 px-2 text-vault-white/40">{p.mission_order}</td>
                  <td className="py-2 px-2">{p.is_final_boss ? "👑 " : ""}{p.title}</td>
                  <td className="py-2 px-2 text-vault-white/60">{p.difficulty}</td>
                  <td className="py-2 px-2">{p.max_score}</td>
                  <td className="py-2 px-2">{p.tests} <span className="text-vault-white/40">({p.hidden_tests} hidden)</span></td>
                  <td className="py-2 px-2">{p.hints}</td>
                  <td className="py-2 px-2"><Badge tone={verdictTone(p.status)}>{p.status}</Badge></td>
                  <td className="py-2 px-2">
                    <div className="flex gap-1 justify-end">
                      <button className="btn-ghost text-xs" onClick={() => setEditing(p.id)} title="Tests & hints"><FlaskConical size={14} /></button>
                      <button className="btn-ghost text-xs" onClick={() => toggleStatus(p)} title="Enable/disable"><Power size={14} /></button>
                      <button className="btn-ghost text-xs text-vault-red" onClick={() => del(p)} title="Delete"><Trash2 size={14} /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

// ---- Problem editor: test cases + hints ----
function ProblemEditor({ pid, onBack }: { pid: string; onBack: () => void }) {
  const [problem, setProblem] = useState<any>(null);
  const [tests, setTests] = useState<any[]>([]);
  const [hints, setHints] = useState<any[]>([]);
  const [msg, setMsg] = useState<string | null>(null);

  const [nt, setNt] = useState({ input: "", expected_output: "", hidden: true, weight: 1, ordinal: 0 });
  const [nh, setNh] = useState({ level: 1, text: "", coin_cost: 10, score_penalty: 2 });

  async function load() {
    setProblem(await api.adminGetProblem(pid));
    setTests(await api.adminProblemTests(pid));
    setHints(await api.adminProblemHints(pid));
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [pid]);

  async function addTest(e: React.FormEvent) {
    e.preventDefault();
    await api.adminAddTestCase(pid, { ...nt, ordinal: tests.length });
    setNt({ input: "", expected_output: "", hidden: true, weight: 1, ordinal: 0 });
    setMsg("Test case added."); load();
  }
  async function delTest(id: string) { await api.adminDeleteTestCase(id); load(); }
  async function addHint(e: React.FormEvent) {
    e.preventDefault();
    await api.adminAddHint(pid, nh);
    setNh({ level: hints.length + 2, text: "", coin_cost: 10, score_penalty: 2 });
    setMsg("Hint added."); load();
  }

  return (
    <>
      <PageHeader
        title={problem?.title ?? "Problem"}
        subtitle="Manage hidden test cases and tiered hints."
        actions={<button className="btn-ghost" onClick={onBack}><ArrowLeft size={16} /> Back to problems</button>}
      />
      {msg && <div className="mb-3"><Notice kind="ok">{msg}</Notice></div>}

      <div className="grid lg:grid-cols-2 gap-4">
        {/* Test cases */}
        <Card>
          <SectionTitle>Test cases <span className="text-vault-white/40">({tests.length})</span></SectionTitle>
          <p className="text-xs text-vault-white/40 mt-1">Hidden tests never reach participants. Add at least one sample (hidden off) so they see an example.</p>
          <div className="mt-3 max-h-64 overflow-y-auto space-y-2">
            {tests.length === 0 && <Empty>No test cases yet.</Empty>}
            {tests.map((t) => (
              <div key={t.id} className="bg-black/30 rounded p-2 text-xs">
                <div className="flex justify-between mb-1">
                  <Badge tone={t.hidden ? "slate" : "green"}>{t.hidden ? "hidden" : "sample"} · w{t.weight}</Badge>
                  <button className="text-vault-red" onClick={() => delTest(t.id)}><Trash2 size={13} /></button>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <pre className="whitespace-pre-wrap break-words">{t.input}</pre>
                  <pre className="whitespace-pre-wrap break-words text-emerald-400/80">{t.expected_output}</pre>
                </div>
              </div>
            ))}
          </div>
          <form onSubmit={addTest} className="mt-3 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <Field label="Input"><textarea className="input font-mono" rows={3} value={nt.input} onChange={(e) => setNt({ ...nt, input: e.target.value })} /></Field>
              <Field label="Expected output"><textarea className="input font-mono" rows={3} required value={nt.expected_output} onChange={(e) => setNt({ ...nt, expected_output: e.target.value })} /></Field>
            </div>
            <div className="flex items-center gap-3">
              <label className="flex items-center gap-2 text-sm text-vault-white/70">
                <input type="checkbox" checked={nt.hidden} onChange={(e) => setNt({ ...nt, hidden: e.target.checked })} /> Hidden
              </label>
              <div className="flex items-center gap-2 text-sm">
                <span className="text-vault-white/60">Weight</span>
                <input type="number" className="input w-20" value={nt.weight} onChange={(e) => setNt({ ...nt, weight: +e.target.value })} />
              </div>
              <button className="btn-primary ml-auto"><Plus size={14} /> Add test</button>
            </div>
          </form>
        </Card>

        {/* Hints */}
        <Card>
          <SectionTitle>Hints <span className="text-vault-white/40">({hints.length})</span></SectionTitle>
          <div className="mt-3 max-h-64 overflow-y-auto space-y-2">
            {hints.length === 0 && <Empty>No hints yet.</Empty>}
            {hints.map((h) => (
              <div key={h.id} className="bg-black/30 rounded p-2 text-sm">
                <div className="flex justify-between">
                  <Badge tone="gold">Level {h.level} · {h.coin_cost} coins · −{h.score_penalty} pts</Badge>
                </div>
                <p className="text-vault-white/70 mt-1">{h.text}</p>
              </div>
            ))}
          </div>
          <form onSubmit={addHint} className="mt-3 space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <Field label="Level"><input type="number" className="input" value={nh.level} onChange={(e) => setNh({ ...nh, level: +e.target.value })} /></Field>
              <Field label="Coin cost"><input type="number" className="input" value={nh.coin_cost} onChange={(e) => setNh({ ...nh, coin_cost: +e.target.value })} /></Field>
              <Field label="Score penalty"><input type="number" className="input" value={nh.score_penalty} onChange={(e) => setNh({ ...nh, score_penalty: +e.target.value })} /></Field>
            </div>
            <Field label="Hint text"><textarea className="input" rows={2} required value={nh.text} onChange={(e) => setNh({ ...nh, text: e.target.value })} /></Field>
            <button className="btn-primary w-full"><Lightbulb size={14} /> Add hint</button>
          </form>
        </Card>
      </div>
    </>
  );
}
