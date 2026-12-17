import { APP_URL, type ProfileId } from "../config";
import { clearToken, getToken } from "./auth";
import { readStream, type GenResult, type Stage } from "./stream";

/** 토큰이 없거나 서버가 거절(401)하면: 연결이 끊긴 것 → 다시 연결 */
export class NotConnected extends Error {}

async function authed(path: string, init: RequestInit = {}) {
  const token = await getToken();
  if (!token) throw new NotConnected();
  const res = await fetch(`${APP_URL}${path}`, {
    ...init,
    headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` },
  });
  if (res.status === 401) {
    await clearToken();
    throw new NotConnected();
  }
  return res;
}

export type Me = { email: string; credits: number; policyAck: boolean };

export async function fetchMe(): Promise<Me> {
  const res = await authed("/api/ext/me");
  const d = (await res.json()) as { ok: boolean } & Me;
  if (!d.ok) throw new Error("me failed");
  return d;
}

export async function ackPolicy() {
  const res = await authed("/api/ext/policy-ack", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: true }),
  });
  if (!res.ok) throw new Error("ack failed");
}

export async function disconnect() {
  await authed("/api/ext/logout", { method: "POST" }).catch(() => {});
  await clearToken();
}

/** 생성. 서버 검사·크레딧·기록은 웹과 같다. 거절(4xx JSON)도 결과로 돌려준다 */
export async function generate(
  args: { image: File; request: string; profile: ProfileId },
  onStage: (s: Stage) => void,
  signal: AbortSignal,
): Promise<GenResult> {
  const form = new FormData();
  form.set("image", args.image);
  form.set("profile", args.profile);
  form.set("inputMode", "natural");
  form.set("request", args.request);
  const res = await authed("/api/ext/generate", { method: "POST", body: form, signal });
  const type = res.headers.get("content-type") ?? "";
  if (type.includes("application/x-ndjson") && res.body) return readStream(res.body, onStage);
  const d = (await res.json().catch(() => null)) as GenResult | null;
  return d ?? { ok: false, code: "SYSTEM_ERROR", message: "" };
}
