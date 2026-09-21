"use client";

// Pre-contest environment checks. Honest scope: a browser can verify fullscreen
// support, camera+mic permission, secure context, and heuristically detect
// multiple displays / devtools. It CANNOT enumerate installed browser
// extensions (a deliberate browser security boundary), so "extension detection"
// here is best-effort heuristics, not a guarantee.

export interface CheckResult {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail" | "pending";
  detail?: string;
}

export async function runSystemChecks(): Promise<CheckResult[]> {
  const results: CheckResult[] = [];

  // 1. Secure context (needed for camera/mic + crypto).
  results.push({
    id: "secure",
    label: "Secure connection (HTTPS)",
    status: typeof window !== "undefined" && window.isSecureContext ? "pass" : "warn",
    detail: window?.isSecureContext ? "HTTPS / secure context" : "Camera & mic need HTTPS. Use the https:// link.",
  });

  // 2. Fullscreen support.
  results.push({
    id: "fullscreen",
    label: "Fullscreen supported",
    status: document.documentElement.requestFullscreen ? "pass" : "fail",
  });

  // 3. Single display.
  let displays: any = (window.screen as any).isExtended;
  results.push({
    id: "display",
    label: "Single display",
    status: displays === true ? "warn" : "pass",
    detail: displays === true ? "A second display was detected. Please disconnect extra monitors." : "One display detected.",
  });

  // 4. DevTools heuristic (window size delta).
  const wDelta = window.outerWidth - window.innerWidth;
  const hDelta = window.outerHeight - window.innerHeight;
  const devtoolsOpen = wDelta > 200 || hDelta > 220;
  results.push({
    id: "devtools",
    label: "Developer tools closed",
    status: devtoolsOpen ? "warn" : "pass",
    detail: devtoolsOpen ? "Developer tools may be open. Please close them." : undefined,
  });

  // 5. Extension / automation heuristic (best-effort only).
  const suspicious = detectSuspiciousArtifacts();
  results.push({
    id: "extensions",
    label: "No known automation/cheat artifacts",
    status: suspicious.length ? "warn" : "pass",
    detail: suspicious.length ? `Detected: ${suspicious.join(", ")}. Browsers can't list all extensions — invigilators verify in person.` : "No obvious artifacts. Note: full extension detection isn't possible in a browser.",
  });

  // 6. Camera + microphone permission.
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
    stream.getTracks().forEach((t) => t.stop());
    results.push({ id: "camera", label: "Camera & microphone access", status: "pass", detail: "Granted." });
  } catch (e: any) {
    results.push({
      id: "camera",
      label: "Camera & microphone access",
      status: "fail",
      detail: "Permission denied. You must allow camera & mic to enter the contest.",
    });
  }

  return results;
}

function detectSuspiciousArtifacts(): string[] {
  const found: string[] = [];
  try {
    // Common automation flags.
    if ((navigator as any).webdriver) found.push("webdriver");
    if ((window as any).callPhantom || (window as any)._phantom) found.push("phantomjs");
    if ((window as any).Cypress) found.push("cypress");
    if ((window as any).__nightmare) found.push("nightmare");
    // Some cheat helpers inject globals / DOM nodes.
    if (document.querySelector("[data-cheat], .leetcode-helper, #chatgpt-helper")) found.push("helper-overlay");
  } catch {
    /* ignore */
  }
  return found;
}

export function allBlocking(results: CheckResult[]): boolean {
  // Fails on camera/secure/fullscreen block entry; warns are allowed but shown.
  return results.every((r) => r.status !== "fail");
}
