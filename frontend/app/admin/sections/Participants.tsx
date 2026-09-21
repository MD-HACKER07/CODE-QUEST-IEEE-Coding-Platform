"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { AdminCtx } from "../page";
import { Card, PageHeader, SectionTitle, Notice, Badge, Empty, verdictTone } from "@/components/ui";
import { Upload, Download, Search, Ban, CheckCircle2, Flag } from "lucide-react";

const CSV_TEMPLATE =
  "prn,first_name,last_name,email,department,year,section,mobile\n" +
  "2124UCSM2001,Asha,Patil,asha.patil@sanjivani.edu.in,B.Tech - CSE,Third Year,A,9876543210\n";

export default function Participants({ ctx }: { ctx: AdminCtx }) {
  const [rows, setRows] = useState<any[]>([]);
  const [roster, setRoster] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    if (!ctx.contestId) return;
    setRows(await api.adminParticipants(ctx.contestId));
    setRoster(await api.adminRoster());
  }
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [ctx.contestId]);

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    if (!f) return;
    setErr(null); setMsg(null);
    try {
      const text = await f.text();
      const res = await api.adminUploadRoster(text);
      setMsg(`Roster: +${res.inserted} added, ${res.updated_or_existing} existing, ${res.skipped} skipped.`);
      load();
    } catch (e: any) { setErr(e.message); }
    finally { if (fileRef.current) fileRef.current.value = ""; }
  }

  function downloadTemplate() {
    const blob = new Blob([CSV_TEMPLATE], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "codequest-roster-template.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  async function setStatus(uid: string, status: string) {
    await api.adminSetParticipantStatus(uid, status);
    load();
  }

  const filtered = rows.filter((r) =>
    !q || `${r.display_name} ${r.prn} ${r.email} ${r.department}`.toLowerCase().includes(q.toLowerCase()));
  const registered = roster.filter((r) => r.registered).length;

  if (!ctx.contestId) return <><PageHeader title="Participants" /><Empty>No event selected.</Empty></>;

  return (
    <>
      <PageHeader
        title="Participants"
        subtitle={`${rows.length} enrolled · roster: ${roster.length} allowed, ${registered} registered`}
        actions={
          <>
            <button className="btn-ghost" onClick={downloadTemplate}><Download size={16} /> CSV template</button>
            <label className="btn-primary cursor-pointer"><Upload size={16} /> Upload roster
              <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={upload} />
            </label>
          </>
        }
      />
      {msg && <div className="mb-3"><Notice kind="ok">{msg}</Notice></div>}
      {err && <div className="mb-3"><Notice kind="err">{err}</Notice></div>}

      <Card>
        <div className="flex items-center gap-2 mb-3">
          <Search size={16} className="text-vault-white/40" />
          <input className="input" placeholder="Search name, PRN, email, department" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-vault-white/50 border-b border-vault-slate">
                <th className="py-2 px-2 font-medium">Name</th>
                <th className="py-2 px-2 font-medium">PRN</th>
                <th className="py-2 px-2 font-medium">Department</th>
                <th className="py-2 px-2 font-medium">Score</th>
                <th className="py-2 px-2 font-medium">Solved</th>
                <th className="py-2 px-2 font-medium">Coins</th>
                <th className="py-2 px-2 font-medium">Flags</th>
                <th className="py-2 px-2 font-medium">Status</th>
                <th className="py-2 px-2 font-medium text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && <tr><td colSpan={9}><Empty>No participants.</Empty></td></tr>}
              {filtered.map((r) => (
                <tr key={r.id} className="border-b border-vault-slate/40 hover:bg-white/5">
                  <td className="py-2 px-2">{r.display_name}</td>
                  <td className="py-2 px-2 font-mono text-xs">{r.prn}</td>
                  <td className="py-2 px-2 text-vault-white/60">{r.department}</td>
                  <td className="py-2 px-2 text-vault-gold">{r.score}</td>
                  <td className="py-2 px-2">{r.solved}</td>
                  <td className="py-2 px-2">{r.coins}</td>
                  <td className="py-2 px-2">{r.flags > 0 ? <Badge tone="red">{r.flags}</Badge> : <span className="text-vault-white/30">0</span>}</td>
                  <td className="py-2 px-2"><Badge tone={verdictTone(r.status)}>{r.status}</Badge></td>
                  <td className="py-2 px-2">
                    <div className="flex gap-1 justify-end">
                      <button className="btn-ghost text-xs text-emerald-400" title="Set active" onClick={() => setStatus(r.id, "active")}><CheckCircle2 size={14} /></button>
                      <button className="btn-ghost text-xs text-vault-gold" title="Flag for review" onClick={() => setStatus(r.id, "flagged")}><Flag size={14} /></button>
                      <button className="btn-ghost text-xs text-vault-red" title="Disable" onClick={() => setStatus(r.id, "disabled")}><Ban size={14} /></button>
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
