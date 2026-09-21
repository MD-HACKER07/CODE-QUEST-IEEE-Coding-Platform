"use client";

import { useEffect, useState } from "react";
import { api, currentRole, clearSession } from "@/lib/api";
import { useRouter } from "next/navigation";

const STATES = ["DRAFT", "READY", "LIVE", "PAUSED", "ENDED", "FINALIZED"];

export default function Admin() {
  const router = useRouter();
  const [contest, setContest] = useState<any>(null);
  const [monitor, setMonitor] = useState<any>(null);
  const [integrity, setIntegrity] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);

  async function load() {
    try {
      const active = await api.activeContest();
      const c = await api.contest(active.id);
      setContest({ ...c, state: active.state });
      setMonitor(await api.adminMonitor(active.id));
      setIntegrity(await api.adminIntegrity(active.id));
    } catch (e: any) {
      setErr(e.message);
    }
  }

  useEffect(() => {
    const role = currentRole();
    if (!role || !["contest_admin", "tech_admin", "problem_setter"].includes(role)) {
      router.push("/login");
      return;
    }
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function setState(state: string) {
    try {
      await api.adminSetState(contest.id, state);
      setNote(`Contest → ${state}`);
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  async function announce() {
    if (!msg) return;
    await api.adminAnnounce(contest.id, msg);
    setMsg("");
    setNote("Announcement published");
  }

  async function finalize() {
    await api.adminFinalize(contest.id);
    setNote("Contest finalized and scores recomputed");
    load();
  }

  return (
    <main className="max-w-5xl mx-auto px-4 py-6">
      <header className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Admin Console</h1>
        <button className="btn-ghost text-xs" onClick={() => { clearSession(); router.push("/login"); }}>
          Logout
        </button>
      </header>
      {err && <p className="text-quest-bad mt-2">{err}</p>}
      {note && <p className="text-quest-good mt-2">{note}</p>}

      {contest && (
        <>
          <div className="card mt-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-semibold">{contest.title}</p>
                <p className="text-xs text-white/50">Current state: {contest.state}</p>
              </div>
              <div className="flex gap-2 flex-wrap">
                {STATES.map((s) => (
                  <button key={s} className="btn-ghost text-xs" onClick={() => setState(s)}>{s}</button>
                ))}
              </div>
            </div>
          </div>

          {/* Live monitor */}
          <div className="grid md:grid-cols-4 gap-3 mt-4">
            <Metric label="Queue depth" value={monitor?.queue_depth} />
            <Metric label="Pending" value={monitor?.pending_submissions} />
            <Metric label="Running" value={monitor?.running_submissions} />
            <Metric label="Participants" value={monitor?.participants} />
          </div>

          {/* Participant roster upload */}
          <RosterPanel />

          {/* Announcements */}
          <div className="card mt-4">
            <h2 className="font-semibold mb-2">Broadcast announcement</h2>
            <div className="flex gap-2">
              <input className="input" value={msg} onChange={(e) => setMsg(e.target.value)}
                placeholder="Message to all participants" />
              <button className="btn-primary" onClick={announce}>Send</button>
            </div>
          </div>

          {/* Integrity review */}
          <div className="card mt-4">
            <div className="flex items-center justify-between mb-2">
              <h2 className="font-semibold">Integrity events (review only — not auto-punished)</h2>
              <button className="btn-ghost text-xs" onClick={finalize}>
                Finalize contest
              </button>
            </div>
            <div className="max-h-80 overflow-y-auto text-sm">
              <table className="w-full">
                <thead className="text-white/40 text-xs">
                  <tr><th className="text-left">Participant</th><th className="text-left">Event</th><th className="text-left">When</th></tr>
                </thead>
                <tbody>
                  {integrity.map((e, i) => (
                    <tr key={i} className="border-t border-white/5">
                      <td>{e.display_name}</td>
                      <td className="text-quest-gold">{e.type}</td>
                      <td className="text-white/40">{e.created_at}</td>
                    </tr>
                  ))}
                  {integrity.length === 0 && (
                    <tr><td colSpan={3} className="text-white/40 py-2">No integrity events yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </main>
  );
}

function Metric({ label, value }: { label: string; value: any }) {
  return (
    <div className="card">
      <p className="text-xs text-white/50">{label}</p>
      <p className="text-2xl font-bold">{value ?? "—"}</p>
    </div>
  );
}

const CSV_TEMPLATE =
  "prn,first_name,last_name,email,department,year,section,mobile\n" +
  "SU2024CS001,Asha,Patil,asha.patil@sanjivani.edu.in,Computer Engineering,Third Year,A,9876543210\n";

function RosterPanel() {
  const [result, setResult] = useState<any>(null);
  const [roster, setRoster] = useState<any[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function refresh() {
    try { setRoster(await api.adminRoster()); } catch { /* ignore */ }
  }

  useEffect(() => { refresh(); }, []);

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr(null); setBusy(true); setResult(null);
    try {
      const text = await file.text();
      setResult(await api.adminUploadRoster(text));
      await refresh();
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
      e.target.value = "";
    }
  }

  function downloadTemplate() {
    const blob = new Blob([CSV_TEMPLATE], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = "codequest-roster-template.csv"; a.click();
    URL.revokeObjectURL(url);
  }

  const registered = roster.filter((r) => r.registered).length;

  return (
    <div className="card mt-4">
      <div className="flex items-center justify-between mb-2">
        <h2 className="font-semibold">Participant roster (registration whitelist)</h2>
        <div className="flex gap-2">
          <button className="btn-ghost text-xs" onClick={downloadTemplate}>Download CSV template</button>
          <label className="btn-primary text-xs cursor-pointer">
            {busy ? "Uploading…" : "Upload CSV"}
            <input type="file" accept=".csv,text/csv" className="hidden" onChange={onFile} />
          </label>
        </div>
      </div>
      <p className="text-xs text-white/40 mb-2">
        Only PRNs on this list can register. Columns: prn, first_name, last_name, email,
        department, year, section, mobile. Emails must be @sanjivani.edu.in or @sanjivani.org.in.
      </p>
      {err && <p className="text-quest-bad text-sm">{err}</p>}
      {result && (
        <p className="text-quest-good text-sm">
          Added {result.inserted}, existing/updated {result.updated_or_existing}, skipped {result.skipped}.
          {result.errors?.length ? ` (${result.errors.length} row issues)` : ""}
        </p>
      )}
      <p className="text-sm mt-2 text-white/70">
        Roster: <b>{roster.length}</b> allowed · <b className="text-quest-good">{registered}</b> registered
      </p>
    </div>
  );
}
