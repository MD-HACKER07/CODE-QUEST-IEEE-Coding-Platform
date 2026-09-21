"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { api } from "@/lib/api";

export default function Register() {
  const router = useRouter();
  const [form, setForm] = useState({ username: "", email: "", password: "", display_name: "" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await api.register(form);
      router.push("/login");
    } catch (e: any) {
      setErr(e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="max-w-md mx-auto px-6 py-20">
      <h1 className="text-2xl font-bold mb-6">Create your CODE QUEST account</h1>
      <form onSubmit={submit} className="card space-y-4">
        {err && <p className="text-quest-bad text-sm">{err}</p>}
        <input className="input" placeholder="Username" required
          value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
        <input className="input" placeholder="Display name" 
          value={form.display_name} onChange={(e) => setForm({ ...form, display_name: e.target.value })} />
        <input className="input" type="email" placeholder="Email" required
          value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
        <input className="input" type="password" placeholder="Password (min 8 chars)" required
          value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? "Creating..." : "Register"}
        </button>
      </form>
      <p className="text-sm text-white/60 mt-4">
        Already registered? <Link href="/login" className="text-quest-accent">Login</Link>
      </p>
    </main>
  );
}
