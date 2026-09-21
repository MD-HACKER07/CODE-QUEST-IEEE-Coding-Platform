"use client";

import { useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { api } from "@/lib/api";
import { useProctor } from "@/lib/proctor";

// Load Monaco only in the browser to avoid SSR/prerender issues.
const Editor = dynamic(() => import("@monaco-editor/react").then((m) => m.default), {
  ssr: false,
  loading: () => <div className="p-4 text-white/40 text-sm">Loading editor…</div>,
});

const LANGS = [
  { key: "python", label: "Python 3", monaco: "python", starter: "a, b = map(int, input().split())\nprint(a + b)\n" },
  { key: "cpp", label: "C++17", monaco: "cpp", starter: "#include <iostream>\nusing namespace std;\nint main(){ long long a,b; cin>>a>>b; cout<<a+b; }\n" },
  { key: "java", label: "Java", monaco: "java", starter: "import java.util.*;\npublic class Main{ public static void main(String[] a){ Scanner s=new Scanner(System.in); System.out.println(s.nextLong()+s.nextLong()); }}\n" },
];

export default function Mission() {
  const { id, pid } = useParams<{ id: string; pid: string }>();
  const router = useRouter();
  const proctor = useProctor({ contestId: id, problemId: pid, enabled: true });

  const [problem, setProblem] = useState<any>(null);
  const [lang, setLang] = useState(LANGS[0]);
  const [code, setCode] = useState(LANGS[0].starter);
  const [hints, setHints] = useState<any[]>([]);
  const [verdict, setVerdict] = useState<string | null>(null);
  const [detail, setDetail] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const pollRef = useRef<any>(null);

  useEffect(() => {
    (async () => {
      try {
        setProblem(await api.problem(pid));
        setHints(await api.hints(pid));
      } catch (e: any) {
        setErr(e.message);
      }
    })();
    return () => pollRef.current && clearInterval(pollRef.current);
  }, [pid]);

  function pickLang(key: string) {
    const l = LANGS.find((x) => x.key === key)!;
    setLang(l);
    // Only replace code if untouched starter.
    if (LANGS.some((x) => x.starter === code)) setCode(l.starter);
  }

  async function submit() {
    setErr(null);
    setBusy(true);
    setVerdict("PENDING");
    setDetail(null);
    try {
      const res = await api.submit(pid, { language: lang.key, code });
      // Poll for the verdict.
      pollRef.current = setInterval(async () => {
        const s = await api.submission(res.submission_id);
        setVerdict(s.verdict);
        if (!["PENDING", "RUNNING"].includes(s.verdict)) {
          clearInterval(pollRef.current);
          setDetail(s);
          setBusy(false);
          api.hints(pid).then(setHints).catch(() => {});
        }
      }, 1200);
    } catch (e: any) {
      setErr(e.message);
      setVerdict(null);
      setBusy(false);
    }
  }

  async function buyHint(hintId: string) {
    try {
      await api.buyHint(pid, hintId);
      setHints(await api.hints(pid));
    } catch (e: any) {
      setErr(e.message);
    }
  }

  const verdictColor =
    verdict === "ACCEPTED" ? "text-quest-good" :
    verdict && !["PENDING", "RUNNING"].includes(verdict) ? "text-quest-bad" : "text-quest-gold";

  return (
    <main className="h-screen flex flex-col">
      <header className="card m-3 flex items-center justify-between">
        <button className="btn-ghost text-xs" onClick={() => router.push(`/contest/${id}`)}>← Dashboard</button>
        <h1 className="font-bold">{problem?.title ?? "Mission"}</h1>
        <span className="text-xs text-white/40">Proctor flags: {proctor.state.warnings}</span>
      </header>

      <div className="flex-1 grid md:grid-cols-2 gap-3 px-3 pb-3 overflow-hidden">
        {/* Statement + hints */}
        <section className="card overflow-y-auto">
          {err && <p className="text-quest-bad text-sm mb-2">{err}</p>}
          {problem && (
            <>
              <p className="text-xs text-white/40 mb-2">
                {problem.difficulty} • {problem.max_score} pts • {problem.time_limit_ms}ms •{" "}
                {problem.memory_limit_mb}MB
              </p>
              <p className="whitespace-pre-wrap text-sm text-white/80">{problem.statement}</p>

              {problem.samples?.length > 0 && (
                <div className="mt-4">
                  <h3 className="font-semibold text-sm mb-1">Sample</h3>
                  {problem.samples.map((s: any, i: number) => (
                    <div key={i} className="grid grid-cols-2 gap-2 text-xs mb-2">
                      <pre className="bg-black/30 rounded p-2 overflow-x-auto">{s.input}</pre>
                      <pre className="bg-black/30 rounded p-2 overflow-x-auto">{s.output}</pre>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-5">
                <h3 className="font-semibold text-sm mb-2">Hint Market</h3>
                <div className="space-y-2">
                  {hints.map((h) => (
                    <div key={h.id} className="bg-black/20 rounded-lg p-2 text-sm">
                      <div className="flex justify-between">
                        <span>Hint {h.level} — {h.coin_cost} coins (−{h.score_penalty} pts)</span>
                        {!h.purchased ? (
                          <button className="btn-ghost text-xs" onClick={() => buyHint(h.id)}>Buy</button>
                        ) : (
                          <span className="text-quest-good text-xs">Unlocked</span>
                        )}
                      </div>
                      {h.purchased && h.text && <p className="mt-1 text-white/70">{h.text}</p>}
                    </div>
                  ))}
                  {hints.length === 0 && <p className="text-white/40 text-sm">No hints for this mission.</p>}
                </div>
              </div>
            </>
          )}
        </section>

        {/* Editor + submit */}
        <section className="card flex flex-col">
          <div className="flex items-center justify-between mb-2">
            <select className="input w-40" value={lang.key} onChange={(e) => pickLang(e.target.value)}>
              {LANGS.map((l) => <option key={l.key} value={l.key}>{l.label}</option>)}
            </select>
            <div className="flex items-center gap-3">
              {verdict && (
                <span className={`font-mono text-sm ${verdictColor}`}>
                  {verdict}
                  {detail ? ` (${detail.passed_tests}/${detail.total_tests})` : ""}
                </span>
              )}
              <button className="btn-primary" disabled={busy} onClick={submit}>
                {busy ? "Judging…" : "Submit"}
              </button>
            </div>
          </div>

          <div className="flex-1 border border-white/10 rounded-lg overflow-hidden">
            <Editor
              height="100%"
              theme="vs-dark"
              language={lang.monaco}
              value={code}
              onChange={(v) => setCode(v ?? "")}
              options={{ minimap: { enabled: false }, fontSize: 14 }}
            />
          </div>

          {detail?.compile_log && (
            <pre className="mt-2 text-xs bg-black/40 rounded p-2 text-quest-bad max-h-32 overflow-auto">
              {detail.compile_log}
            </pre>
          )}
        </section>
      </div>
    </main>
  );
}
