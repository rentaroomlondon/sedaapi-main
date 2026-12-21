/* Client for the SEDAAPI MedIntel chatbot API (FastAPI backend in /Users/pse/backend).
   The base URL comes from NEXT_PUBLIC_MEDINTEL_API_URL; locally the Docker stack runs on :8000. */

export const API_URL = (process.env.NEXT_PUBLIC_MEDINTEL_API_URL || "http://localhost:8000").replace(/\/$/, "");
/* Test login (POST /v1/dev/login) exists only when the backend runs with ENV=local. Production uses Cognito. */
export const DEV_LOGIN = process.env.NEXT_PUBLIC_MEDINTEL_DEV_LOGIN !== "false";

const TOKEN_KEY = "medintel.token";

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(t) {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* private mode: the session simply won't survive a reload */
  }
}

export class ApiError extends Error {
  constructor(status, detail) {
    super(typeof detail === "string" ? detail : detail?.code || `HTTP ${status}`);
    this.status = status;
    this.detail = detail;
  }
}

/* Every 401 / 428 is reported once so the app can send the user to login or consent. */
let onAuthProblem = () => {};
export function setAuthProblemHandler(fn) {
  onAuthProblem = fn;
}

function headers(extra = {}) {
  const h = { ...extra };
  const t = getToken();
  if (t) h.Authorization = `Bearer ${t}`;
  return h;
}

async function parse(res) {
  if (res.status === 204) return null;
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  if (!res.ok) {
    const detail = body?.detail ?? body;
    const err = new ApiError(res.status, detail);
    if (res.status === 401 || res.status === 428) onAuthProblem(err);
    throw err;
  }
  return body;
}

export async function api(path, { method = "GET", body, form, auth = true } = {}) {
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers: auth ? headers(body ? { "Content-Type": "application/json" } : {}) : body ? { "Content-Type": "application/json" } : {},
      body: form || (body ? JSON.stringify(body) : undefined),
    });
  } catch {
    throw new ApiError(0, "network");
  }
  return parse(res);
}

/* Downloads a protected file: the login token can't be sent with a plain link. */
export async function download(path, filename) {
  let res;
  try {
    res = await fetch(`${API_URL}${path}`, { headers: headers() });
  } catch {
    throw new ApiError(0, "network");
  }
  if (!res.ok) return void (await parse(res));
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

/* Human text for an error, in the UI language. */
export function errorText(err, t) {
  if (!err) return "";
  if (err.status === 0) return t("err.network");
  if (err.status === 429) return t("err.rate");
  if (err.status === 402) return t("err.credits");
  if (err.status === 413) return t("err.tooBig");
  const d = err.detail;
  if (Array.isArray(d)) return d.map((x) => x.msg).join(" · ");
  if (typeof d === "string") return d;
  return t("err.generic");
}

/* Sends a chat message and calls onEvent(name, data) for every Server-Sent Event as it arrives.
   EventSource can't POST, so the stream is read with fetch. */
export async function streamMessage(convId, content, idempotencyKey, onEvent, signal) {
  let res;
  try {
    res = await fetch(`${API_URL}/v1/conversations/${convId}/messages`, {
      method: "POST",
      headers: headers({ "Content-Type": "application/json", Accept: "text/event-stream" }),
      body: JSON.stringify({ content, idempotency_key: idempotencyKey }),
      signal,
    });
  } catch (e) {
    if (e?.name === "AbortError") return;
    throw new ApiError(0, "network");
  }
  if (!res.ok || !res.body) return void (await parse(res));

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      let name = "message";
      const data = [];
      for (const line of block.split("\n")) {
        if (line.startsWith("event:")) name = line.slice(6).trim();
        else if (line.startsWith("data:")) data.push(line.slice(5).trimStart());
      }
      if (!data.length) continue;
      let parsed;
      try {
        parsed = JSON.parse(data.join("\n"));
      } catch {
        parsed = data.join("\n");
      }
      onEvent(name, parsed);
    }
  }
}

export function newKey() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
