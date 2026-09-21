import Link from "next/link";
import Image from "next/image";
import {
  Trophy, ShieldCheck, Terminal, Coins, Lock, Zap, Timer,
  Cpu, Eye, Flag, ChevronRight, Target,
} from "lucide-react";

export default function Landing() {
  return (
    <main className="min-h-screen">
      {/* ===================== NAV ===================== */}
      <nav className="sticky top-0 z-30 border-b border-vault-slate bg-black/80 backdrop-blur">
        <div className="max-w-6xl mx-auto px-5 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Image src="/ieee-logo.png" alt="IEEE Sanjivani" width={36} height={36} className="rounded-full" />
            <div className="leading-tight">
              <p className="font-display text-vault-gold text-sm uppercase tracking-[0.25em]">Code Quest</p>
              <p className="text-[10px] text-vault-white/40 uppercase tracking-widest">IEEE Student Branch</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/login" className="btn-ghost">Login</Link>
            <Link href="/register" className="btn-primary">Register</Link>
          </div>
        </div>
      </nav>

      {/* ===================== HERO ===================== */}
      <section className="relative overflow-hidden border-b border-vault-slate">
        <div className="absolute inset-0 vault-grid" />
        <div className="absolute inset-0 vault-scanlines opacity-60" />
        <div className="relative max-w-6xl mx-auto px-5 py-20 md:py-28">
          <div className="flex items-center gap-3 mb-6">
            <span className="badge-red flex items-center gap-2">
              <span className="inline-block w-2 h-2 rounded-full live-dot bg-vault-red" />
              LIVE ONE-DAY CONTEST
            </span>
            <span className="badge-slate">Individual • 2–3 hours</span>
          </div>

          <h1 className="font-display text-5xl md:text-7xl font-black leading-[1.05]">
            Solve the <span className="text-vault-gold">missions</span>.
            <br />
            Beat the <span className="text-vault-red">Final Boss</span>.
          </h1>

          <p className="mt-6 max-w-2xl text-vault-white/70 text-base md:text-lg">
            CODE QUEST is a gamified coding contest by the{" "}
            <span className="text-vault-white">IEEE Student Branch, Sanjivani University</span>.
            Progress through coding missions, spend hint coins, use power-ups, and climb a live
            leaderboard — every submission judged by a secure, isolated online judge.
          </p>

          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/register" className="btn-primary text-base px-6 py-3">
              Register with PRN <ChevronRight size={18} />
            </Link>
            <Link href="/login" className="btn-outline text-base px-6 py-3">
              I already have an account
            </Link>
          </div>

          <p className="mt-4 text-xs text-vault-white/40 font-mono">
            Registration open to approved @sanjivani.edu.in / @sanjivani.org.in participants only.
          </p>

          {/* Stat strip */}
          <div className="mt-14 grid grid-cols-2 md:grid-cols-4 gap-3">
            <Stat icon={<Target size={18} />} value="5" label="Missions + Final Boss" />
            <Stat icon={<Terminal size={18} />} value="3" label="Languages: Py / C++ / Java" />
            <Stat icon={<Cpu size={18} />} value="500" label="Concurrent participants" />
            <Stat icon={<Trophy size={18} />} value="LIVE" label="Real-time leaderboard" gold />
          </div>
        </div>
      </section>

      {/* ===================== CONTEST FLOW ===================== */}
      <section className="max-w-6xl mx-auto px-5 py-20">
        <h2 className="section-title">The Quest</h2>
        <p className="font-display text-2xl md:text-3xl font-bold mt-2">How the contest flows</p>
        <div className="mt-10 grid md:grid-cols-3 gap-4">
          <Step n="01" title="Register & Login" icon={<Lock size={20} />}>
            Sign up with your approved PRN and institutional email. Log in with your PRN or email
            and acknowledge the rules in the contest lobby.
          </Step>
          <Step n="02" title="Open a Mission" icon={<Terminal size={20} />}>
            The quest dashboard shows locked, available and solved missions. Open one to read the
            problem, write code in the editor, and submit.
          </Step>
          <Step n="03" title="Get Judged" icon={<Cpu size={20} />}>
            Your code runs in an isolated sandbox against hidden test cases and returns a real
            verdict: Accepted, Wrong Answer, TLE, MLE, Runtime or Compile Error.
          </Step>
          <Step n="04" title="Spend Coins on Hints" icon={<Coins size={20} />}>
            Stuck? Buy tiered hints with your coin wallet. Each hint has a cost and may reduce that
            problem&apos;s max score — strategy matters.
          </Step>
          <Step n="05" title="Use Power-ups" icon={<Zap size={20} />}>
            Time Boost, Retry Shield and more. Applied server-side, logged, and never able to bypass
            the judge.
          </Step>
          <Step n="06" title="Face the Final Boss" icon={<Flag size={20} />}>
            Unlock the high-value advanced challenge, then watch the final leaderboard freeze and
            rankings lock in.
          </Step>
        </div>
      </section>

      {/* ===================== FEATURES: GAMIFICATION + JUDGE ===================== */}
      <section className="border-y border-vault-slate bg-black-soft/40">
        <div className="max-w-6xl mx-auto px-5 py-20 grid md:grid-cols-2 gap-10">
          <div>
            <h2 className="section-title">Gamified</h2>
            <p className="font-display text-2xl font-bold mt-2">Coding first, game mechanics on top</p>
            <ul className="mt-6 space-y-4">
              <Feature icon={<Coins size={18} />} title="Hint coin economy">
                Start with a coin balance. Every purchase is recorded server-side and reflected on
                your score.
              </Feature>
              <Feature icon={<Target size={18} />} title="Mission unlocks">
                Progress-, time- and score-based unlock rules — configurable by organizers, never
                gated behind a single hard problem.
              </Feature>
              <Feature icon={<Timer size={18} />} title="Server-authoritative timer">
                The server is the source of truth for time, score, coins and unlocks. The browser is
                never trusted.
              </Feature>
            </ul>
          </div>

          <div>
            <h2 className="section-title" style={{ color: "var(--color-red)" }}>
              Secure Judge
            </h2>
            <p className="font-display text-2xl font-bold mt-2">Untrusted code, safely contained</p>
            <div className="mt-6 card font-mono text-xs text-vault-white/80 space-y-1">
              <p><span className="text-vault-gold">$</span> docker run --rm \</p>
              <p className="pl-4">--network <span className="text-vault-red">none</span> \</p>
              <p className="pl-4">--read-only --cap-drop <span className="text-vault-red">ALL</span> \</p>
              <p className="pl-4">--pids-limit 64 --memory 256m \</p>
              <p className="pl-4">--security-opt no-new-privileges \</p>
              <p className="pl-4">codequest-sandbox</p>
              <p className="text-vault-white/40 pt-2">// destroyed after every submission</p>
            </div>
            <ul className="mt-6 space-y-4">
              <Feature icon={<ShieldCheck size={18} />} title="Isolated per-submission sandbox">
                No network, read-only filesystem, dropped capabilities, and CPU/memory/time caps.
              </Feature>
              <Feature icon={<Eye size={18} />} title="Hidden tests never exposed">
                Test cases stay on the backend. The frontend only ever sees samples.
              </Feature>
            </ul>
          </div>
        </div>
      </section>

      {/* ===================== INTEGRITY ===================== */}
      <section className="max-w-6xl mx-auto px-5 py-20">
        <div className="card-gold">
          <div className="flex flex-col md:flex-row md:items-center gap-6 justify-between">
            <div className="max-w-2xl">
              <h2 className="section-title">Contest Integrity</h2>
              <p className="font-display text-2xl font-bold mt-2">Fair play, monitored honestly</p>
              <p className="mt-3 text-vault-white/70 text-sm">
                Proctoring logs tab switches, fullscreen exits, copy/paste and large-paste events
                for organizer review. Signals are used for review — never automatic disqualification.
                We&apos;re upfront: no browser can catch a second device or phone, so this pairs
                deterrence, detection and logging the way real assessment platforms do.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs shrink-0">
              <span className="badge-slate">Tab-switch</span>
              <span className="badge-slate">Fullscreen exit</span>
              <span className="badge-slate">Copy / paste</span>
              <span className="badge-slate">One account / PRN</span>
              <span className="badge-slate">Audit log</span>
              <span className="badge-slate">Rate limiting</span>
            </div>
          </div>
        </div>
      </section>

      {/* ===================== CTA ===================== */}
      <section className="relative overflow-hidden border-y border-vault-slate">
        <div className="absolute inset-0 vault-grid opacity-70" />
        <div className="relative max-w-3xl mx-auto px-5 py-20 text-center">
          <h2 className="font-display text-3xl md:text-4xl font-black">
            Ready to enter the <span className="text-vault-gold">Quest</span>?
          </h2>
          <p className="mt-3 text-vault-white/60">
            Register with your PRN, warm up, and be ready when the contest goes live.
          </p>
          <div className="mt-8 flex justify-center gap-3">
            <Link href="/register" className="btn-primary text-base px-6 py-3">Register now</Link>
            <Link href="/login" className="btn-outline text-base px-6 py-3">Login</Link>
          </div>
        </div>
      </section>

      {/* ===================== FOOTER ===================== */}
      <footer className="max-w-6xl mx-auto px-5 py-12">
        <div className="flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <Image src="/sanjivani-logo.png" alt="Sanjivani University" width={44} height={44} />
            <Image src="/ieee-logo.png" alt="IEEE Student Branch" width={40} height={40} className="rounded-full" />
            <div className="text-sm">
              <p className="text-vault-white/80 font-medium">IEEE Student Branch</p>
              <p className="text-vault-white/40 text-xs">Sanjivani University</p>
            </div>
          </div>
          <p className="text-xs text-vault-white/30 font-mono text-center md:text-right">
            CODE QUEST · Sanjivani University · Powered by the IEEE Student Branch technical team
          </p>
        </div>
      </footer>
    </main>
  );
}

/* ---------- small presentational pieces ---------- */

function Stat({ icon, value, label, gold }: { icon: React.ReactNode; value: string; label: string; gold?: boolean }) {
  return (
    <div className="card flex items-center gap-3">
      <span className={gold ? "text-vault-gold" : "text-vault-white/60"}>{icon}</span>
      <div>
        <p className={`font-display font-bold text-xl ${gold ? "text-vault-gold" : ""}`}>{value}</p>
        <p className="text-xs text-vault-white/50">{label}</p>
      </div>
    </div>
  );
}

function Step({ n, title, icon, children }: { n: string; title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="card hover:border-vault-gold/40 transition-colors">
      <div className="flex items-center justify-between">
        <span className="text-vault-gold">{icon}</span>
        <span className="font-mono text-xs text-vault-white/30">{n}</span>
      </div>
      <p className="font-display font-semibold mt-3">{title}</p>
      <p className="text-sm text-vault-white/60 mt-1">{children}</p>
    </div>
  );
}

function Feature({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 text-vault-gold shrink-0">{icon}</span>
      <div>
        <p className="font-medium">{title}</p>
        <p className="text-sm text-vault-white/60">{children}</p>
      </div>
    </li>
  );
}
