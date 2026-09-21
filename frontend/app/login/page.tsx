"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { api, setSession, sessionId } from "@/lib/api";

export default function Login() {
  const router = useRouter();
  const [form, setForm] = useState({ identifier: "", password: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = await api.login({ ...form, session_id: sessionId() });
      setSession(res.token, res.role, res.user_id);
      if (["contest_admin", "tech_admin", "problem_setter"].includes(res.role)) {
        router.push("/admin");
      } else {
        router.push("/lobby");
      }
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen grid md:grid-cols-2">
      {/* Left brand panel */}
      <div className="relative hidden md:flex flex-col justify-between border-r border-vault-slate p-10 overflow-hidden">
        <div className="absolute inset-0 vault-grid" />
        <div className="absolute inset-0 vault-scanlines opacity-60" />
        <div className="relative flex items-center gap-3">
          <Image src="/ieee-logo.png" alt="IEEE" width={40} height={40} className="rounded-full" />
          <p className="font-display text-vault-gold text-sm uppercase tracking-[0.25em]">Code Quest</p>
        </div>
        <div className="relative">
          <h1 className="font-display text-4xl font-black leading-tight">
            Solve the <span className="text-vault-gold">missions</span>.
            <br />
            Beat the <span className="text-vault-red">Final Boss</span>.
          </h1>
          <p className="mt-4 text-vault-white/60 max-w-md text-sm">
            A gamified, proctored coding contest by the IEEE Student Branch, Sanjivani University.
            The judge decides correctness; the server is the source of truth.
          </p>
        </div>
        <p className="relative text-xs text-vault-white/30 font-mono">
          Sanjivani University · IEEE Student Branch · Secure sandboxed judge
        </p>
      </div>

      {/* Right form */}
      <div className="flex items-center justify-center p-8">
        <div className="w-full max-w-sm">
          <div className="md:hidden flex items-center gap-3 mb-8">
            <Image src="/ieee-logo.png" alt="IEEE" width={36} height={36} className="rounded-full" />
            <p className="font-display text-vault-gold text-sm uppercase tracking-[0.25em]">Code Quest</p>
          </div>

          <h2 className="font-display text-2xl font-bold">Sign in</h2>
          <p className="text-vault-white/50 text-sm mt-1">Use your PRN or institutional email.</p>

          <form onSubmit={submit} className="mt-6 space-y-4">
            {err && <p className="badge-red block w-full text-center py-2">{err}</p>}

            <label className="block">
              <span className="text-sm text-vault-white/80">PRN or Email</span>
              <input className="input mt-1" placeholder="2124UCSM2001 or you@sanjivani.edu.in" required
                value={form.identifier} onChange={(e) => setForm({ ...form, identifier: e.target.value })} />
            </label>

            <label className="block">
              <span className="text-sm text-vault-white/80">Password</span>
              <input className="input mt-1" type="password" placeholder="Your password" required
                value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
            </label>

            <button className="btn-primary w-full" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="text-sm text-vault-white/50 mt-6">
            New here? <Link href="/register" className="text-vault-gold hover:text-vault-gold-bright">Register with your PRN</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
