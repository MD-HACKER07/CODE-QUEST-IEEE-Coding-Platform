"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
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
      // Admins/setters go to the admin console; everyone else to the lobby.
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
    <main className="max-w-md mx-auto px-6 py-20">
      <h1 className="text-2xl font-bold mb-6">Login to CODE QUEST</h1>
      <form onSubmit={submit} className="card space-y-4">
        {err && <p className="text-quest-bad text-sm">{err}</p>}
        <input className="input" placeholder="PRN or Email" required
          value={form.identifier} onChange={(e) => setForm({ ...form, identifier: e.target.value })} />
        <input className="input" type="password" placeholder="Password" required
          value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? "Signing in..." : "Login"}
        </button>
      </form>
      <p className="text-sm text-white/60 mt-4">
        New here? <Link href="/register" className="text-quest-accent">Register</Link>
      </p>
    </main>
  );
}
