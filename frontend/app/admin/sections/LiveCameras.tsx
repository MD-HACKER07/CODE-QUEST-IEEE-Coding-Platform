"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { AdminCtx } from "../page";
import { PageHeader, Card, Empty } from "@/components/ui";
import { Video, X } from "lucide-react";
import { cn } from "@/lib/cn";

// Live camera monitoring grid. Pulls the latest in-memory snapshot per streaming
// participant. Nothing is recorded — frames expire server-side within seconds.
export default function LiveCameras({ ctx }: { ctx: AdminCtx }) {
  const [tiles, setTiles] = useState<any[]>([]);
  const [frames, setFrames] = useState<Record<string, string>>({});
  const [enlarged, setEnlarged] = useState<string | null>(null);
  const busy = useRef(false);

  async function load() {
    if (!ctx.contestId || busy.current) return;
    busy.current = true;
    try {
      const list = await api.adminMonitorFrames(ctx.contestId);
      setTiles(list);
      // Fetch each frame (small; fine for classroom-scale). Fetch in parallel.
      const entries = await Promise.all(
        list.map(async (t: any) => {
          try {
            const f = await api.adminMonitorFrame(t.user_id);
            return [t.user_id, f.image] as const;
          } catch {
            return [t.user_id, ""] as const;
          }
        }),
      );
      setFrames(Object.fromEntries(entries));
    } catch { /* ignore */ }
    finally { busy.current = false; }
  }

  useEffect(() => {
    load();
    const iv = setInterval(load, 4000);
    return () => clearInterval(iv);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ctx.contestId]);

  if (!ctx.contestId) return <><PageHeader title="Live Cameras" /><Empty>No event selected.</Empty></>;

  return (
    <>
      <PageHeader
        title="Live Cameras"
        subtitle={`${tiles.length} participant${tiles.length === 1 ? "" : "s"} streaming. Live only — no recording or storage.`}
      />

      <Card>
        <div className="flex items-center gap-2 mb-3 text-xs text-vault-white/50">
          <Video size={14} className="text-vault-red" />
          Frames refresh every 4s and expire in memory. Nothing is saved to disk or database.
        </div>

        {tiles.length === 0 ? (
          <Empty>No participants are currently streaming. They appear here once they enter the contest with camera access.</Empty>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            {tiles.map((t) => {
              const img = frames[t.user_id];
              const stale = Date.now() - t.updated_at > 12000;
              return (
                <button key={t.user_id} onClick={() => setEnlarged(t.user_id)}
                  className="relative rounded-lg overflow-hidden border border-vault-slate bg-black group text-left">
                  {img ? (
                    <img src={img} alt={t.name} className={cn("w-full aspect-[4/3] object-cover", stale && "opacity-40")} />
                  ) : (
                    <div className="w-full aspect-[4/3] flex items-center justify-center text-vault-white/30 text-xs">no frame</div>
                  )}
                  <div className="absolute bottom-0 inset-x-0 bg-black/70 px-2 py-1 flex items-center justify-between">
                    <span className="text-xs truncate">{t.name}</span>
                    <span className={cn("inline-block w-1.5 h-1.5 rounded-full", stale ? "bg-vault-white/30" : "live-dot bg-vault-red")} />
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </Card>

      {/* Enlarged view */}
      {enlarged && frames[enlarged] && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-6" onClick={() => setEnlarged(null)}>
          <div className="relative max-w-2xl w-full" onClick={(e) => e.stopPropagation()}>
            <button className="absolute -top-10 right-0 btn-ghost" onClick={() => setEnlarged(null)}><X size={18} /></button>
            <img src={frames[enlarged]} alt="live" className="w-full rounded-lg border border-vault-slate" />
            <p className="text-center text-sm text-vault-white/60 mt-2">
              {tiles.find((t) => t.user_id === enlarged)?.name} · live view (not recorded)
            </p>
          </div>
        </div>
      )}
    </>
  );
}
