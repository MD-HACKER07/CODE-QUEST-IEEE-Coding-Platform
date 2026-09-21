// Thin API client. The browser is never trusted for score/time/coins — this
// only reads server-authoritative state and posts user intent.

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE || "http://localhost:8080";

function token(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("cq_token");
}

export function setSession(t: string, role: string, userId: string) {
  localStorage.setItem("cq_token", t);
  localStorage.setItem("cq_role", role);
  localStorage.setItem("cq_uid", userId);
}

export function clearSession() {
  localStorage.removeItem("cq_token");
  localStorage.removeItem("cq_role");
  localStorage.removeItem("cq_uid");
}

export function currentRole(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("cq_role");
}

async function req<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(opts.headers as Record<string, string>),
  };
  const t = token();
  if (t) headers["Authorization"] = `Bearer ${t}`;

  const res = await fetch(`${API_BASE}${path}`, { ...opts, headers });
  if (!res.ok) {
    let msg = `request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch {
      /* ignore */
    }
    throw new Error(msg);
  }
  const ct = res.headers.get("content-type") || "";
  if (ct.includes("application/json")) return res.json();
  return (await res.text()) as unknown as T;
}

// reqArr guarantees an array result. The Go backend returns JSON `null` for
// empty slices, which would crash `.map(...)`; coerce to [] here.
async function reqArr<T>(path: string, opts: RequestInit = {}): Promise<T[]> {
  const v = await req<T[] | null>(path, opts);
  return Array.isArray(v) ? v : [];
}

export const api = {
  register: (b: {
    first_name: string;
    last_name: string;
    email: string;
    department: string;
    year_of_study: string;
    section: string;
    prn: string;
    mobile: string;
    password: string;
    confirm_password: string;
  }) => req<{ id: string; prn: string }>("/auth/register", { method: "POST", body: JSON.stringify(b) }),

  login: (b: { identifier: string; password: string; session_id: string }) =>
    req<{ token: string; role: string; user_id: string }>("/auth/login", {
      method: "POST",
      body: JSON.stringify(b),
    }),

  adminUploadRoster: (csvText: string) =>
    req<any>("/admin/roster/upload", {
      method: "POST",
      headers: { "Content-Type": "text/csv" },
      body: csvText,
    }),
  adminRoster: () => reqArr<any>("/admin/roster"),

  activeContest: () => req<{ id: string; title: string; state: string }>(`/contests/active`),
  contest: (id: string) => req<any>(`/contests/${id}`),
  clock: (id: string) => req<any>(`/contests/${id}/state`),
  missions: (id: string) => reqArr<any>(`/contests/${id}/missions`),
  leaderboard: (id: string) => reqArr<any>(`/contests/${id}/leaderboard`),
  announcements: (id: string) => reqArr<any>(`/contests/${id}/announcements`),

  problem: (id: string) => req<any>(`/problems/${id}`),
  hints: (id: string) => reqArr<any>(`/problems/${id}/hints`),
  buyHint: (pid: string, hintId: string) =>
    req<any>(`/problems/${pid}/hints/${hintId}/purchase`, { method: "POST" }),

  submit: (pid: string, b: { language: string; code: string }) =>
    req<{ submission_id: string; verdict: string }>(`/problems/${pid}/submissions`, {
      method: "POST",
      body: JSON.stringify(b),
    }),
  submission: (id: string) => req<any>(`/submissions/${id}`),

  wallet: (contestId: string) => req<any>(`/me/wallet?contest_id=${contestId}`),
  powerups: (contestId: string) => reqArr<any>(`/me/powerups?contest_id=${contestId}`),
  usePowerup: (id: string, contestId: string, problemId?: string) =>
    req<any>(
      `/powerups/${id}/use?contest_id=${contestId}${problemId ? `&problem_id=${problemId}` : ""}`,
      { method: "POST" },
    ),

  // Anti-cheat: report an integrity signal (server logs it for review).
  reportIntegrity: (contestId: string, b: { type: string; problem_id?: string; detail?: any }) =>
    req<any>(`/contests/${contestId}/integrity`, { method: "POST", body: JSON.stringify(b) }),

  // Live camera monitoring (no recording; frames held in memory server-side).
  pushFrame: (contestId: string, image: string) =>
    req<any>(`/me/monitor/frame`, { method: "POST", body: JSON.stringify({ contest_id: contestId, image }) }),
  adminMonitorFrames: (contestId: string) => reqArr<any>(`/admin/contests/${contestId}/monitor/frames`),
  adminMonitorFrame: (userId: string) => req<any>(`/admin/monitor/frame/${userId}`),

  // Admin
  adminMonitor: (id: string) => req<any>(`/admin/contests/${id}/monitor`),
  adminIntegrity: (id: string) => reqArr<any>(`/admin/contests/${id}/integrity`),
  adminSetState: (id: string, state: string) =>
    req<any>(`/admin/contests/${id}/state`, { method: "POST", body: JSON.stringify({ state }) }),
  adminAnnounce: (id: string, message: string, severity = "info") =>
    req<any>(`/admin/contests/${id}/announcements`, {
      method: "POST",
      body: JSON.stringify({ message, severity }),
    }),
  adminFinalize: (id: string) =>
    req<any>(`/admin/contests/${id}/finalize`, { method: "POST" }),

  // --- Dashboard endpoints ---
  adminContests: () => reqArr<any>(`/admin/contests`),
  adminCreateContest: (b: any) =>
    req<{ id: string }>(`/admin/contests`, { method: "POST", body: JSON.stringify(b) }),
  adminUpdateConfig: (id: string, b: any) =>
    req<any>(`/admin/contests/${id}/config`, { method: "PATCH", body: JSON.stringify(b) }),
  adminStats: (id: string) => req<any>(`/admin/contests/${id}/stats`),
  adminProblems: (id: string) => reqArr<any>(`/admin/contests/${id}/problems`),
  adminParticipants: (id: string) => reqArr<any>(`/admin/contests/${id}/participants`),
  adminSubmissions: (id: string) => reqArr<any>(`/admin/contests/${id}/submissions`),
  adminAnnouncements: (id: string) => reqArr<any>(`/admin/contests/${id}/announcements`),

  adminCreateProblem: (b: any) =>
    req<{ id: string }>(`/admin/problems`, { method: "POST", body: JSON.stringify(b) }),
  adminGetProblem: (pid: string) => req<any>(`/admin/problems/${pid}`),
  adminProblemTests: (pid: string) => reqArr<any>(`/admin/problems/${pid}/testcases`),
  adminProblemHints: (pid: string) => reqArr<any>(`/admin/problems/${pid}/hints`),
  adminAddTestCase: (pid: string, b: any) =>
    req<any>(`/admin/problems/${pid}/testcases`, { method: "POST", body: JSON.stringify(b) }),
  adminAddHint: (pid: string, b: any) =>
    req<any>(`/admin/problems/${pid}/hints`, { method: "POST", body: JSON.stringify(b) }),
  adminSetProblemStatus: (pid: string, status: string) =>
    req<any>(`/admin/problems/${pid}/status`, { method: "POST", body: JSON.stringify({ status }) }),
  adminDeleteProblem: (pid: string) =>
    req<any>(`/admin/problems/${pid}`, { method: "DELETE" }),
  adminDeleteTestCase: (tid: string) =>
    req<any>(`/admin/testcases/${tid}`, { method: "DELETE" }),
  adminManualUnlock: (id: string, problemId: string, userId?: string) =>
    req<any>(`/admin/contests/${id}/unlock`, {
      method: "POST",
      body: JSON.stringify({ problem_id: problemId, user_id: userId || "" }),
    }),
  adminSetParticipantStatus: (uid: string, status: string) =>
    req<any>(`/admin/participants/${uid}/status`, { method: "POST", body: JSON.stringify({ status }) }),
  adminChangePassword: (current_password: string, new_password: string) =>
    req<any>(`/admin/change-password`, {
      method: "POST",
      body: JSON.stringify({ current_password, new_password }),
    }),
  resultsCsvUrl: (id: string) => `${API_BASE}/admin/contests/${id}/results.csv`,
};

// Stable per-browser session id for one-account enforcement.
// Generate a UUID-ish id without requiring a secure context. crypto.randomUUID
// is only available over HTTPS/localhost, so we fall back to getRandomValues,
// then Math.random, ensuring login works over plain HTTP too.
function makeId(): string {
  try {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
      return crypto.randomUUID();
    }
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
      const b = new Uint8Array(16);
      crypto.getRandomValues(b);
      return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
    }
  } catch {
    /* fall through */
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}-${Math.random()
    .toString(16)
    .slice(2)}`;
}

export function sessionId(): string {
  if (typeof window === "undefined") return "server";
  let s = localStorage.getItem("cq_sid");
  if (!s) {
    s = makeId();
    localStorage.setItem("cq_sid", s);
  }
  return s;
}
