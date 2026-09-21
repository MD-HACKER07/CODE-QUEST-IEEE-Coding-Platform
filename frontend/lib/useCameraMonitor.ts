"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "./api";

// Captures the participant's camera (and keeps the mic track open) and pushes a
// small JPEG snapshot to the server every few seconds. NOTHING is recorded or
// stored to disk — the server keeps only the latest frame in memory for the
// admin's live view. Stops cleanly on unmount / contest exit.
export function useCameraMonitor(contestId: string, enabled: boolean) {
  const [active, setActive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!enabled || !contestId) return;
    let stopped = false;
    let interval: any;

    (async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: 320, height: 240, facingMode: "user" },
          audio: true,
        });
        if (stopped) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;

        const video = document.createElement("video");
        video.srcObject = stream;
        video.muted = true;
        video.playsInline = true;
        await video.play().catch(() => {});
        videoRef.current = video;

        const canvas = document.createElement("canvas");
        canvas.width = 320; canvas.height = 240;
        canvasRef.current = canvas;

        setActive(true);

        const capture = () => {
          const v = videoRef.current, c = canvasRef.current;
          if (!v || !c) return;
          const ctx = c.getContext("2d");
          if (!ctx) return;
          ctx.drawImage(v, 0, 0, c.width, c.height);
          // Low-quality JPEG keeps payload small.
          const data = c.toDataURL("image/jpeg", 0.4);
          api.pushFrame(contestId, data).catch(() => {});
        };
        // First capture soon, then every 4s.
        setTimeout(capture, 1200);
        interval = setInterval(capture, 4000);
      } catch (e: any) {
        setError("Camera unavailable — monitoring cannot start.");
      }
    })();

    return () => {
      stopped = true;
      clearInterval(interval);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
      setActive(false);
    };
  }, [contestId, enabled]);

  return { active, error };
}
