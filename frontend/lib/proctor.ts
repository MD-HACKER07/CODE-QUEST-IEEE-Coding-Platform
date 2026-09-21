"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "./api";

// What the proctor can and cannot see (be honest with participants):
//  - CAN detect (inside this browser tab): losing focus, tab switch / minimise,
//    exiting fullscreen, copy, paste, large paste, and a devtools-open heuristic.
//  - CANNOT detect: a second device, a phone, another person, a desktop AI tool.
// Every signal is sent to the server as an integrity event for organizer review.
// It is never used to auto-punish (per requirements §18).

export interface ProctorState {
  fullscreen: boolean;
  warnings: number;
  lastEvent: string | null;
}

interface Options {
  contestId: string;
  problemId?: string;
  enabled: boolean;
}

export function useProctor({ contestId, problemId, enabled }: Options) {
  const [state, setState] = useState<ProctorState>({
    fullscreen: false,
    warnings: 0,
    lastEvent: null,
  });
  const warnRef = useRef(0);

  // Debounce identical rapid events.
  const lastSent = useRef<Record<string, number>>({});

  function report(type: string, detail: Record<string, unknown> = {}) {
    const now = Date.now();
    if (lastSent.current[type] && now - lastSent.current[type] < 1000) return;
    lastSent.current[type] = now;

    warnRef.current += 1;
    setState((s) => ({ ...s, warnings: warnRef.current, lastEvent: type }));
    // Fire-and-forget; failures must not disrupt the contest.
    api.reportIntegrity(contestId, { type, problem_id: problemId, detail }).catch(() => {});
  }

  async function enterFullscreen() {
    try {
      await document.documentElement.requestFullscreen();
      setState((s) => ({ ...s, fullscreen: true }));
    } catch {
      /* user denied; deterrence only */
    }
  }

  useEffect(() => {
    if (!enabled) return;

    const onBlur = () => report("tab_blur");
    const onVisibility = () => {
      if (document.hidden) report("window_hidden");
    };
    const onFsChange = () => {
      const fs = !!document.fullscreenElement;
      setState((s) => ({ ...s, fullscreen: fs }));
      if (!fs) report("fullscreen_exit");
    };
    const onCopy = () => report("copy");
    const onPaste = (e: ClipboardEvent) => {
      const text = e.clipboardData?.getData("text") ?? "";
      // Flag large pastes (likely external code) separately.
      if (text.length > 120) {
        report("large_paste", { length: text.length });
      } else {
        report("paste", { length: text.length });
      }
    };
    const onContextMenu = (e: MouseEvent) => e.preventDefault();
    const onKeyDown = (e: KeyboardEvent) => {
      // Block common devtools / view-source shortcuts (deterrence).
      const k = e.key.toLowerCase();
      if (
        e.key === "F12" ||
        (e.ctrlKey && e.shiftKey && (k === "i" || k === "j" || k === "c")) ||
        (e.ctrlKey && k === "u")
      ) {
        e.preventDefault();
        report("devtools_suspected", { key: e.key });
      }
    };

    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFsChange);
    document.addEventListener("copy", onCopy);
    document.addEventListener("paste", onPaste);
    document.addEventListener("contextmenu", onContextMenu);
    document.addEventListener("keydown", onKeyDown);

    // Devtools-open heuristic via window size delta.
    const devtoolsCheck = setInterval(() => {
      const wDelta = window.outerWidth - window.innerWidth;
      const hDelta = window.outerHeight - window.innerHeight;
      if (wDelta > 200 || hDelta > 220) report("devtools_suspected", { wDelta, hDelta });
    }, 4000);

    return () => {
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFsChange);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("contextmenu", onContextMenu);
      document.removeEventListener("keydown", onKeyDown);
      clearInterval(devtoolsCheck);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, contestId, problemId]);

  return { state, enterFullscreen, report };
}
