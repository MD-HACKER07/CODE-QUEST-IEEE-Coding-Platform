"use client";

import { cn } from "@/lib/cn";

// ---- Card ----
export function Card({
  children, className, accent,
}: { children: React.ReactNode; className?: string; accent?: "gold" | "red" }) {
  return (
    <div
      className={cn(
        "rounded-lg bg-black-soft border p-4",
        accent === "gold" ? "border-vault-gold/30" : accent === "red" ? "border-vault-red/40" : "border-vault-slate",
        className,
      )}
    >
      {children}
    </div>
  );
}

// ---- Section title ----
export function SectionTitle({ children, red }: { children: React.ReactNode; red?: boolean }) {
  return (
    <h2 className={cn("font-display text-sm uppercase tracking-widest", red ? "text-vault-red" : "text-vault-gold")}>
      {children}
    </h2>
  );
}

// ---- Page header ----
export function PageHeader({
  title, subtitle, actions,
}: { title: string; subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between mb-6 gap-4 flex-wrap">
      <div>
        <h1 className="font-display text-2xl font-bold">{title}</h1>
        {subtitle && <p className="text-vault-white/50 text-sm mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex gap-2 flex-wrap">{actions}</div>}
    </div>
  );
}

// ---- Stat card ----
export function StatCard({
  label, value, sub, icon, accent,
}: {
  label: string; value: React.ReactNode; sub?: string;
  icon?: React.ReactNode; accent?: "gold" | "red";
}) {
  return (
    <Card accent={accent}>
      <div className="flex items-center justify-between">
        <p className="text-xs text-vault-white/50 uppercase tracking-wide">{label}</p>
        {icon && <span className={accent === "red" ? "text-vault-red" : "text-vault-gold"}>{icon}</span>}
      </div>
      <p className={cn("font-display font-bold text-2xl mt-1", accent === "gold" && "text-vault-gold", accent === "red" && "text-vault-red")}>
        {value}
      </p>
      {sub && <p className="text-xs text-vault-white/40 mt-0.5">{sub}</p>}
    </Card>
  );
}

// ---- Badge ----
const badgeStyles: Record<string, string> = {
  gold: "bg-vault-gold/15 text-vault-gold",
  red: "bg-vault-red/15 text-vault-red",
  slate: "bg-vault-slate/40 text-vault-white/70",
  green: "bg-emerald-500/15 text-emerald-400",
};
export function Badge({
  children, tone = "slate",
}: { children: React.ReactNode; tone?: keyof typeof badgeStyles }) {
  return <span className={cn("px-2 py-0.5 rounded text-xs font-medium", badgeStyles[tone])}>{children}</span>;
}

// Verdict / state → badge tone.
export function verdictTone(v: string): keyof typeof badgeStyles {
  if (v === "ACCEPTED" || v === "SOLVED" || v === "LIVE" || v === "active") return "green";
  if (["WRONG_ANSWER", "TLE", "MLE", "RUNTIME_ERROR", "COMPILATION_ERROR", "SYSTEM_ERROR", "disabled", "DISABLED", "flagged"].includes(v)) return "red";
  if (["PENDING", "RUNNING", "AVAILABLE", "IN_PROGRESS", "PAUSED", "READY"].includes(v)) return "gold";
  return "slate";
}

// ---- Field wrapper ----
export function Field({
  label, hint, children,
}: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-sm text-vault-white/80">{label}</span>
      <div className="mt-1">{children}</div>
      {hint && <span className="text-xs text-vault-white/40 mt-1 block">{hint}</span>}
    </label>
  );
}

// ---- Toast/inline message ----
export function Notice({ kind, children }: { kind: "ok" | "err" | "info"; children: React.ReactNode }) {
  if (!children) return null;
  const cls =
    kind === "ok" ? "bg-emerald-500/15 text-emerald-400"
    : kind === "err" ? "bg-vault-red/15 text-vault-red"
    : "bg-vault-slate/40 text-vault-white/70";
  return <div className={cn("rounded-md px-3 py-2 text-sm", cls)}>{children}</div>;
}

// ---- Empty state ----
export function Empty({ children }: { children: React.ReactNode }) {
  return <p className="text-vault-white/40 text-sm py-4 text-center">{children}</p>;
}
