"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { api } from "@/lib/api";

// Departments grouped by Sanjivani University schools.
const DEPARTMENT_GROUPS: { school: string; items: string[] }[] = [
  {
    school: "School of Engineering & Technology",
    items: [
      "B.Tech - AIDS",
      "B.Tech - AIML",
      "B.Tech - CSE",
      "B.Tech - Cyber Security",
      "Bachelor of Computer Applications (BCA)",
      "Integrated B.Tech - CSE (Diploma + Degree)",
      "Integrated M.Tech - CSE",
      "M.Tech - CSE",
      "Master of Computer Applications (MCA)",
      "Ph.D. - Computer Science & Engineering",
      "Training & Placement (TNP)",
    ],
  },
  {
    school: "School of Commerce & Management",
    items: [
      "Bachelor of Business Administration (BBA)",
      "Bachelor of Commerce (B.Com)",
      "Commerce and Management (Ph.D)",
      "Master of Business Administration (MBA)",
    ],
  },
  {
    school: "School of Foreign Languages",
    items: ["French Language", "German Language", "Japanese Language", "Korean Language"],
  },
  {
    school: "School of Pharmaceutical Science",
    items: ["B.Pharm", "M.Pharm", "Ph.D. - Pharmaceutical Science"],
  },
  {
    school: "School of Sciences",
    items: ["B.Sc.", "M.Sc."],
  },
];
const YEARS = ["First Year", "Second Year", "Third Year", "Final Year"];
const SECTIONS = ["A", "B", "C", "D", "E"];

export default function Register() {
  const router = useRouter();
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    department: "",
    year_of_study: "",
    section: "",
    prn: "",
    mobile: "",
    password: "",
    confirm_password: "",
  });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<any>) =>
    setForm({ ...form, [k]: e.target.value });

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (form.password !== form.confirm_password) {
      setErr("Passwords do not match");
      return;
    }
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
    <main className="min-h-screen">
      {/* Header band */}
      <div className="relative overflow-hidden border-b border-vault-slate">
        <div className="absolute inset-0 vault-grid" />
        <div className="relative max-w-3xl mx-auto px-6 py-10 flex items-center gap-4">
          <Image src="/ieee-logo.png" alt="IEEE" width={48} height={48} className="rounded-full" />
          <div>
            <p className="font-display text-vault-gold text-sm uppercase tracking-[0.25em]">Code Quest</p>
            <h1 className="font-display text-2xl font-bold">Register for the contest</h1>
          </div>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-6 py-10">
        <p className="text-sm text-vault-white/50 mb-6">
          Registration is open only to approved Sanjivani participants. Use your institutional email
          and PRN exactly as provided by the organizers.
        </p>

        <form onSubmit={submit} className="card space-y-5">
          {err && <p className="badge-red block w-full text-center py-2">{err}</p>}

          <div className="grid md:grid-cols-2 gap-4">
            <Field label="First Name" required>
              <input className="input" placeholder="First name" required
                value={form.first_name} onChange={set("first_name")} />
            </Field>
            <Field label="Last Name" required>
              <input className="input" placeholder="Last name" required
                value={form.last_name} onChange={set("last_name")} />
            </Field>
          </div>

          <Field label="Email Address" required
            hint="Only @sanjivani.edu.in or @sanjivani.org.in addresses are accepted.">
            <input className="input" type="email" placeholder="you@sanjivani.edu.in" required
              value={form.email} onChange={set("email")} />
          </Field>

          <div className="grid md:grid-cols-3 gap-4">
            <Field label="Department / Program" required>
              <select className="input" required value={form.department} onChange={set("department")}>
                <option value="">Select your department</option>
                {DEPARTMENT_GROUPS.map((g) => (
                  <optgroup key={g.school} label={g.school}>
                    {g.items.map((d) => <option key={d} value={d}>{d}</option>)}
                  </optgroup>
                ))}
              </select>
            </Field>
            <Field label="Year of Study" required>
              <select className="input" required value={form.year_of_study} onChange={set("year_of_study")}>
                <option value="">Select year</option>
                {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
              </select>
            </Field>
            <Field label="Section" required>
              <select className="input" required value={form.section} onChange={set("section")}>
                <option value="">Select section</option>
                {SECTIONS.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </Field>
          </div>

          <Field label="PRN Number" required hint="Your PRN can be used to login instead of email.">
            <input className="input font-mono" placeholder="e.g. 2124UCSM2001" required
              value={form.prn} onChange={set("prn")} />
          </Field>

          <Field label="Mobile Number" required>
            <input className="input" placeholder="98765 43210" required
              value={form.mobile} onChange={set("mobile")} />
          </Field>

          <div className="grid md:grid-cols-2 gap-4">
            <Field label="Password" required>
              <input className="input" type="password" placeholder="Min 8 characters" required
                value={form.password} onChange={set("password")} />
            </Field>
            <Field label="Confirm Password" required>
              <input className="input" type="password" placeholder="Re-enter password" required
                value={form.confirm_password} onChange={set("confirm_password")} />
            </Field>
          </div>

          <button className="btn-primary w-full" disabled={busy}>
            {busy ? "Creating account…" : "Register"}
          </button>
        </form>

        <p className="text-sm text-vault-white/50 mt-4">
          Already registered?{" "}
          <Link href="/login" className="text-vault-gold hover:text-vault-gold-bright">Login</Link>
        </p>
      </div>
    </main>
  );
}

function Field({
  label, required, hint, children,
}: { label: string; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm text-vault-white/80">
        {label} {required && <span className="text-vault-red">*</span>}
      </span>
      <div className="mt-1">{children}</div>
      {hint && <span className="text-xs text-vault-white/40 mt-1 block">{hint}</span>}
    </label>
  );
}
