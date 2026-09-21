"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { AdminCtx } from "../page";
import { Card, PageHeader, SectionTitle, Field, Notice, Badge } from "@/components/ui";
import { cn } from "@/lib/cn";

const STATES = ["DRAFT", "READY", "LIVE", "PAUSED", "ENDED", "FINALIZED"];
const LANGS = ["python", "cpp", "java"];

export default function Events({ ctx }: { ctx: AdminCtx }) {
  const current = ctx.contests.find((c) => c.id === ctx.contestId);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  // Create form
  const [nf, setNf] = useState({
    title: "", start_time: "", end_time: "", rules: "",
    starting_coins: 100, penalty_per_wrong: 0, languages: ["python", "cpp", "java"] as string[],
  });

  // Config editor for the selected event
  const [cfg, setCfg] = useState({ title: "", rules: "", start_time: "", end_time: "", starting_coins: 100, penalty_per_wrong: 0, languages: [] as string[] });

  useEffect(() => {
    (async () => {
      if (!ctx.contestId) return;
      try {
        const c = await api.contest(ctx.contestId);
        setCfg({
          title: c.title ?? "",
          rules: c.rules ?? "",
          start_time: "",
          end_time: "",
          starting_coins: c.config?.starting_coins ?? 100,
          penalty_per_wrong: c.config?.penalty_per_wrong ?? 0,
          languages: c.config?.languages ?? ["python", "cpp", "java"],
        });
      } catch { /* ignore */ }
    })();
  }, [ctx.contestId]);

  async function createEvent(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setMsg(null);
    try {
      const body = {
        title: nf.title,
        start_time: nf.start_time ? new Date(nf.start_time).toISOString() : null,
        end_time: nf.end_time ? new Date(nf.end_time).toISOString() : null,
        rules: nf.rules,
        config: {
          starting_coins: Number(nf.starting_coins),
          penalty_per_wrong: Number(nf.penalty_per_wrong),
          languages: nf.languages,
        },
      };
      const res = await api.adminCreateContest(body);
      setMsg("Event created.");
      await ctx.refreshContests();
      ctx.setContestId(res.id);
      setNf({ ...nf, title: "" });
    } catch (e: any) { setErr(e.message); }
  }

  async function setState(state: string) {
    if (!ctx.contestId) return;
    setErr(null); setMsg(null);
    try {
      await api.adminSetState(ctx.contestId, state);
      setMsg(`Event → ${state}`);
      await ctx.refreshContests();
    } catch (e: any) { setErr(e.message); }
  }

  async function saveConfig() {
    if (!ctx.contestId) return;
    setErr(null); setMsg(null);
    try {
      const body: any = {
        title: cfg.title,
        rules: cfg.rules,
        config: {
          starting_coins: Number(cfg.starting_coins),
          penalty_per_wrong: Number(cfg.penalty_per_wrong),
          languages: cfg.languages,
        },
      };
      if (cfg.start_time) body.start_time = new Date(cfg.start_time).toISOString();
      if (cfg.end_time) body.end_time = new Date(cfg.end_time).toISOString();
      await api.adminUpdateConfig(ctx.contestId, body);
      setMsg("Configuration saved.");
      await ctx.refreshContests();
    } catch (e: any) { setErr(e.message); }
  }

  function toggleLang(list: string[], l: string, set: (v: string[]) => void) {
    set(list.includes(l) ? list.filter((x) => x !== l) : [...list, l]);
  }

  return (
    <>
      <PageHeader title="Events & Config" subtitle="Create a contest, control its state, and tune its rules." />
      {msg && <div className="mb-3"><Notice kind="ok">{msg}</Notice></div>}
      {err && <div className="mb-3"><Notice kind="err">{err}</Notice></div>}

      {/* State control */}
      {current && (
        <Card className="mb-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <SectionTitle>Contest state machine</SectionTitle>
              <p className="text-sm text-vault-white/60 mt-1">
                {current.title} — current: <Badge tone={current.state === "LIVE" ? "green" : "slate"}>{current.state}</Badge>
              </p>
              <p className="text-xs text-vault-white/40 mt-1">DRAFT → READY → LIVE ⇄ PAUSED → ENDED → FINALIZED</p>
            </div>
            <div className="flex gap-2 flex-wrap">
              {STATES.map((sst) => (
                <button key={sst}
                  className={cn("btn-outline text-xs", current.state === sst && "bg-vault-gold/10")}
                  onClick={() => setState(sst)}>
                  {sst}
                </button>
              ))}
            </div>
          </div>
        </Card>
      )}

      <div className="grid md:grid-cols-2 gap-4">
        {/* Create new */}
        <Card>
          <SectionTitle>Create new event</SectionTitle>
          <form onSubmit={createEvent} className="mt-3 space-y-3">
            <Field label="Title">
              <input className="input" required value={nf.title} onChange={(e) => setNf({ ...nf, title: e.target.value })} placeholder="CODE QUEST 2026" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Start time">
                <input type="datetime-local" className="input" value={nf.start_time} onChange={(e) => setNf({ ...nf, start_time: e.target.value })} />
              </Field>
              <Field label="End time">
                <input type="datetime-local" className="input" value={nf.end_time} onChange={(e) => setNf({ ...nf, end_time: e.target.value })} />
              </Field>
            </div>
            <Field label="Rules">
              <textarea className="input font-mono" rows={3} value={nf.rules} onChange={(e) => setNf({ ...nf, rules: e.target.value })} placeholder="Contest rules & AI-tool policy" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Starting coins">
                <input type="number" className="input" value={nf.starting_coins} onChange={(e) => setNf({ ...nf, starting_coins: +e.target.value })} />
              </Field>
              <Field label="Penalty / wrong">
                <input type="number" className="input" value={nf.penalty_per_wrong} onChange={(e) => setNf({ ...nf, penalty_per_wrong: +e.target.value })} />
              </Field>
            </div>
            <Field label="Languages">
              <div className="flex gap-2">
                {LANGS.map((l) => (
                  <button type="button" key={l}
                    className={cn("btn-outline text-xs", nf.languages.includes(l) && "bg-vault-gold/15 text-vault-gold")}
                    onClick={() => toggleLang(nf.languages, l, (v) => setNf({ ...nf, languages: v }))}>
                    {l}
                  </button>
                ))}
              </div>
            </Field>
            <button className="btn-primary w-full">Create event</button>
          </form>
        </Card>

        {/* Edit selected */}
        <Card>
          <SectionTitle>Edit selected event</SectionTitle>
          {!ctx.contestId ? (
            <p className="text-sm text-vault-white/40 mt-3">Select or create an event first.</p>
          ) : (
            <div className="mt-3 space-y-3">
              <Field label="Title">
                <input className="input" value={cfg.title} onChange={(e) => setCfg({ ...cfg, title: e.target.value })} />
              </Field>
              <Field label="Rules">
                <textarea className="input font-mono" rows={3} value={cfg.rules} onChange={(e) => setCfg({ ...cfg, rules: e.target.value })} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="New start time" hint="leave blank to keep">
                  <input type="datetime-local" className="input" value={cfg.start_time} onChange={(e) => setCfg({ ...cfg, start_time: e.target.value })} />
                </Field>
                <Field label="New end time" hint="leave blank to keep">
                  <input type="datetime-local" className="input" value={cfg.end_time} onChange={(e) => setCfg({ ...cfg, end_time: e.target.value })} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Starting coins">
                  <input type="number" className="input" value={cfg.starting_coins} onChange={(e) => setCfg({ ...cfg, starting_coins: +e.target.value })} />
                </Field>
                <Field label="Penalty / wrong">
                  <input type="number" className="input" value={cfg.penalty_per_wrong} onChange={(e) => setCfg({ ...cfg, penalty_per_wrong: +e.target.value })} />
                </Field>
              </div>
              <Field label="Languages">
                <div className="flex gap-2">
                  {LANGS.map((l) => (
                    <button type="button" key={l}
                      className={cn("btn-outline text-xs", cfg.languages.includes(l) && "bg-vault-gold/15 text-vault-gold")}
                      onClick={() => toggleLang(cfg.languages, l, (v) => setCfg({ ...cfg, languages: v }))}>
                      {l}
                    </button>
                  ))}
                </div>
              </Field>
              <button className="btn-primary w-full" onClick={saveConfig}>Save configuration</button>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
