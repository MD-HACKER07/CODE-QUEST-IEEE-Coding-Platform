"use client";

import { useState } from "react";
import { api } from "@/lib/api";
import { AdminCtx } from "../page";
import { Card, PageHeader, SectionTitle, Field, Notice } from "@/components/ui";
import { KeyRound, ShieldCheck } from "lucide-react";

export default function SettingsSection({ ctx }: { ctx: AdminCtx }) {
  const [cur, setCur] = useState("");
  const [nw, setNw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  async function changePw(e: React.FormEvent) {
    e.preventDefault();
    setErr(null); setMsg(null);
    if (nw !== confirm) { setErr("New passwords do not match"); return; }
    if (nw.length < 8) { setErr("New password must be at least 8 characters"); return; }
    try {
      await api.adminChangePassword(cur, nw);
      setMsg("Password changed. Use it on your next login.");
      setCur(""); setNw(""); setConfirm("");
    } catch (e: any) { setErr(e.message); }
  }

  return (
    <>
      <PageHeader title="Settings" subtitle="Account security and platform configuration." />

      <div className="grid md:grid-cols-2 gap-4">
        <Card accent="gold">
          <SectionTitle>Change admin password</SectionTitle>
          <p className="text-xs text-vault-white/40 mt-1">Rotate the default seed password before the event.</p>
          <form onSubmit={changePw} className="mt-3 space-y-3">
            {msg && <Notice kind="ok">{msg}</Notice>}
            {err && <Notice kind="err">{err}</Notice>}
            <Field label="Current password">
              <input type="password" className="input" value={cur} onChange={(e) => setCur(e.target.value)} required />
            </Field>
            <Field label="New password">
              <input type="password" className="input" value={nw} onChange={(e) => setNw(e.target.value)} required />
            </Field>
            <Field label="Confirm new password">
              <input type="password" className="input" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
            </Field>
            <button className="btn-primary w-full"><KeyRound size={16} /> Update password</button>
          </form>
        </Card>

        <Card>
          <SectionTitle>Security posture</SectionTitle>
          <ul className="mt-3 space-y-2 text-sm text-vault-white/70">
            {[
              "Untrusted code runs in disposable sandboxes (no network, dropped capabilities, CPU/mem/time caps)",
              "Hidden test cases never leave the backend",
              "Server-authoritative score, timer, coins, unlocks",
              "Bcrypt password hashing + JWT auth + role-based access",
              "Rate limiting on login and submissions",
              "One account per PRN; registration gated by CSV roster",
              "Immutable audit log for score-affecting actions",
              "Proctoring signals logged for review, never auto-punish",
            ].map((t) => (
              <li key={t} className="flex gap-2">
                <ShieldCheck size={16} className="text-emerald-400 shrink-0 mt-0.5" /> <span>{t}</span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-vault-white/40 mt-3">
            For maximum security, run behind HTTPS (enables secure browser APIs) and pair with in-room invigilation.
          </p>
        </Card>
      </div>
    </>
  );
}
