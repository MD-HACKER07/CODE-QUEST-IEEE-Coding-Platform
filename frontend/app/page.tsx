import Link from "next/link";

export default function Landing() {
  return (
    <main className="max-w-4xl mx-auto px-6 py-16">
      <div className="text-center">
        <p className="text-quest-gold tracking-widest text-sm">IEEE STUDENT BRANCH</p>
        <h1 className="text-5xl font-black mt-2">CODE QUEST</h1>
        <p className="mt-4 text-white/70">
          A one-day gamified coding contest. Solve missions, spend hint coins,
          use power-ups, and climb the live leaderboard — judged by a secure,
          isolated online judge.
        </p>
        <div className="mt-8 flex gap-3 justify-center">
          <Link href="/register" className="btn-primary">Register</Link>
          <Link href="/login" className="btn-ghost">Login</Link>
        </div>
      </div>

      <div className="grid md:grid-cols-3 gap-4 mt-14">
        {[
          ["Missions & Quests", "Unlock problems by progress, time or score. Face the Final Boss."],
          ["Secure Judge", "Every submission runs in a disposable, network-isolated sandbox."],
          ["Proctored & Fair", "Integrity signals are logged for organizer review — server is the source of truth."],
        ].map(([t, d]) => (
          <div key={t} className="card">
            <h3 className="font-semibold text-quest-accent">{t}</h3>
            <p className="text-sm text-white/60 mt-1">{d}</p>
          </div>
        ))}
      </div>

      <div className="card mt-10 text-sm text-white/60">
        <strong className="text-white/80">Contest flow:</strong> Register → Login →
        Lobby → Quest Dashboard → Mission → Code → Judge → Score →
        Hint/Power-up → Unlock → Final Boss → Leaderboard → Results.
      </div>
    </main>
  );
}
