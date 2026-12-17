import { APP_URL } from "../config";

/**
 * 계정 연결 (E2P.AI 서버 lib/ext-auth.ts 와 짝).
 * 웹 연결 화면을 launchWebAuthFlow 창으로 열고, 돌아온 일회용 코드를 PKCE verifier와 함께 토큰으로 바꾼다.
 * 토큰은 이 기기의 chrome.storage.local에만 둔다 (sync 금지).
 */
const TOKEN_KEY = "e2p.token";

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)));

export async function getToken(): Promise<string | null> {
  const v = (await chrome.storage.local.get(TOKEN_KEY))[TOKEN_KEY];
  return typeof v === "string" ? v : null;
}

export async function clearToken() {
  await chrome.storage.local.remove(TOKEN_KEY);
}

export class ConnectCancelled extends Error {}

export async function connect(): Promise<string> {
  const verifier = random(32); // 43자
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const state = random(16);
  const url = new URL(`${APP_URL}/ext/connect`);
  url.searchParams.set("ext", chrome.runtime.id);
  url.searchParams.set("challenge", challenge);
  url.searchParams.set("state", state);

  let back: string | undefined;
  try {
    back = await chrome.identity.launchWebAuthFlow({ url: url.toString(), interactive: true });
  } catch {
    throw new ConnectCancelled("closed"); // 사용자가 창을 닫음
  }
  if (!back) throw new ConnectCancelled("no redirect");
  const params = new URL(back).searchParams;
  if (params.get("state") !== state) throw new Error("state mismatch");
  if (params.get("error")) throw new ConnectCancelled("denied");
  const code = params.get("code");
  if (!code) throw new Error("no code");

  const res = await fetch(`${APP_URL}/api/ext/token`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, verifier }),
  });
  const data = (await res.json().catch(() => null)) as { ok?: boolean; token?: string } | null;
  if (!data?.ok || !data.token) throw new Error("token exchange failed");
  await chrome.storage.local.set({ [TOKEN_KEY]: data.token });
  return data.token;
}
