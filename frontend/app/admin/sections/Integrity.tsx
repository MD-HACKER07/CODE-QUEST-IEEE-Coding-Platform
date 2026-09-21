"use client";

import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/api";
import { AdminCtx } from "../page";
import { Card, PageHeader, SectionTitle, StatCard, Badge, Empty } from "@/components/ui";
import { ShieldAlert, Eye, Copy, Clipboard, Monitor } from "lucide-react";

const TYPE_LABEL: Record<string, string> = {
  tab_blur: "Tab switch / blur",
  window_hidden: "Window hidden",
  fullscreen_exit: "Fullscreen exit",
  copy: "Copy",
  paste: "Paste",
  large_paste: "Large paste",
  devtools_suspected: "DevTools suspected",
  rapid_submission: "Rapid submissions",
  multi_session: "Multiple sessions",
  similarity_flag: "Code similarity",
};

export default function Integrity({ ctx }: { ctx: AdminCtx }) {
  const [events, setEvents] = useState<any[]>([]);

  async function load() {
    if (!ctx.contestId) return;
    setEvents(await api.adminIntegrity(ctx.contestId));
  }
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); /* eslint-disable-next-line */ }, [ctx.contestId]);

  // Aggregate per participant + per type.
  const { byUser, byType } = useMemo(() => {
    const byUser: Record<string, { name: string; count: number; types: Record<string, number> }> = {};
    const byType: Record<string, number> = {};
    for (const e of events) {
      byType[e.type] = (byType[e.type] ?? 0) + 1;
      if (!byUser[e.user_id]) byUser[e.user_id] = { name: e.display_name, count: 0, types: {} };
      byUser[e.user_id].count++;
      byUser[e.user_id].types[e.type] = (byUser[e.user_id].types[e.type] ?? 0) + 1;
    }
    return { byUser, byType };
  }, [events]);

  const topUsers = Object.entries(byUser).sort((a, b) => b[1].count - a[1].count);

  if (!ctx.contestId) return <><PageHeader title="Integrity" /><Empty>No event selected.</Empty></>;

  return (
    <>
      <PageHeader title="Integrity" subtitle="Proctoring signals for organizer review — never used for automatic disqualification." />

      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard label="Total events" value={events.length} icon={<ShieldAlert size={18} />} accent="red" />
        <StatCard label="Tab / blur" value={byType["tab_blur"] ?? 0} icon={<Eye size={18} />} />
        <StatCard label="Large pastes" value={byType["large_paste"] ?? 0} icon={<Clipboard size={18} />} accent="gold" />
        <StatCard label="DevTools" value={byType["devtools_suspected"] ?? 0} icon={<Monitor size={18} />} />
      </div>

      <div className="grid md:grid-cols-2 gap-4 mt-4">
        <Card>
          <SectionTitle>Most-flagged participants</SectionTitle>
          <div className="mt-3 max-h-96 overflow-y-auto text-sm">
            {topUsers.length === 0 && <Empty>No integrity events.</Empty>}
            {topUsers.map(([uid, u]) => (
              <div key={uid} className="border-b border-vault-slate/40 py-2">
                <div className="flex justify-between">
                  <span>{u.name}</span>
                  <Badge tone={u.count > 10 ? "red" : "gold"}>{u.count} events</Badge>
                </div>
                <div className="flex gap-1 flex-wrap mt-1">
                  {Object.entries(u.types).map(([t, n]) => (
                    <span key={t} className="text-xs text-vault-white/40">{TYPE_LABEL[t] ?? t}: {n}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <SectionTitle>Event stream</SectionTitle>
          <div className="mt-3 max-h-96 overflow-y-auto text-sm">
            {events.length === 0 && <Empty>No integrity events.</Empty>}
            {events.map((e, i) => (
              <div key={i} className="flex items-center justify-between border-b border-vault-slate/40 py-1.5">
                <span className="truncate">{e.display_name}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge tone="red">{TYPE_LABEL[e.type] ?? e.type}</Badge>
                  <span className="text-xs text-vault-white/30">{new Date(e.created_at).toLocaleTimeString()}</span>
                </div>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
