/**
 * 계정 연결 (E2P.AI 서버 lib/ext-auth.ts 와 짝). 실제 흐름은 백그라운드(background.ts)가 맡는다:
 * 일반 탭으로 웹 연결 화면을 열고 → 그 화면이 content script로 넘긴 일회용 코드를 PKCE verifier와 함께 토큰으로 바꾸고 → 탭을 닫는다.
 * 토큰은 이 기기의 chrome.storage.local에만 둔다 (sync 금지).
 */
export const TOKEN_KEY = "e2p.token";

export async function getToken(): Promise<string | null> {
  const v = (await chrome.storage.local.get(TOKEN_KEY))[TOKEN_KEY];
  return typeof v === "string" ? v : null;
}

export async function clearToken() {
  await chrome.storage.local.remove(TOKEN_KEY);
}

export class ConnectCancelled extends Error {}

export type ConnectDone = { type: "connect:done"; result: "ok" | "cancelled" | "error" };

/** 연결 탭을 열고, 끝날 때(연결·취소·탭 닫음·실패)까지 기다린다 */
export function connect(): Promise<void> {
  return new Promise((resolve, reject) => {
    const onMessage = (msg: ConnectDone | undefined) => {
      if (msg?.type !== "connect:done") return;
      chrome.runtime.onMessage.removeListener(onMessage);
      if (msg.result === "ok") resolve();
      else reject(msg.result === "cancelled" ? new ConnectCancelled() : new Error("connect failed"));
    };
    chrome.runtime.onMessage.addListener(onMessage);
    chrome.runtime.sendMessage({ type: "connect:start" }).catch(() => {
      chrome.runtime.onMessage.removeListener(onMessage);
      reject(new Error("background unavailable"));
    });
  });
}
