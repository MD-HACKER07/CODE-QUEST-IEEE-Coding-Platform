"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { AdminCtx } from "../page";
import { Card, PageHeader, SectionTitle, Field, Notice, Badge, Empty } from "@/components/ui";
import { Send } from "lucide-react";

export default function Announcements({ ctx }: { ctx: AdminCtx }) {
  const [list, setList] = useState<any[]>([]);
  const [message, setMessage] = useState("");
  const [severity, setSeverity] = useState("info");
  const [msg, setMsg] = useState<string | null>(null);

  async function load() {
    if (!ctx.contestId) return;
    setList(await api.adminAnnouncements(ctx.contestId));
  }
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); /* eslint-disable-next-line */ }, [ctx.contestId]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!ctx.contestId || !message) return;
    await api.adminAnnounce(ctx.contestId, message, severity);
    setMessage(""); setMsg("Broadcast sent.");
    load();
  }

  if (!ctx.contestId) return <><PageHeader title="Announcements" /><Empty>No event selected.</Empty></>;

  const tone = (s: string) => (s === "critical" ? "red" : s === "warning" ? "gold" : "slate") as any;

  return (
    <>
      <PageHeader title="Announcements" subtitle="Broadcast messages to all participants (shown live on their dashboard)." />
      {msg && <div className="mb-3"><Notice kind="ok">{msg}</Notice></div>}

      <Card className="mb-4">
        <SectionTitle>New broadcast</SectionTitle>
        <form onSubmit={send} className="mt-3 space-y-3">
          <Field label="Message">
            <textarea className="input" rows={2} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="e.g. Final Boss unlocks in 10 minutes!" />
          </Field>
          <div className="flex items-center gap-3">
            <select className="input w-40" value={severity} onChange={(e) => setSeverity(e.target.value)}>
              <option value="info">Info</option>
              <option value="warning">Warning</option>
              <option value="critical">Critical</option>
            </select>
            <button className="btn-primary ml-auto"><Send size={16} /> Broadcast</button>
          </div>
        </form>
      </Card>

      <Card>
        <SectionTitle>History</SectionTitle>
        <div className="mt-3 space-y-2">
          {list.length === 0 && <Empty>No announcements yet.</Empty>}
          {list.map((a, i) => (
            <div key={i} className="flex items-start justify-between border-b border-vault-slate/40 py-2">
              <p className="text-sm">{a.message}</p>
              <div className="flex items-center gap-2 shrink-0 ml-3">
                <Badge tone={tone(a.severity)}>{a.severity}</Badge>
                <span className="text-xs text-vault-white/30">{new Date(a.publish_time).toLocaleString()}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </>
  );
}
