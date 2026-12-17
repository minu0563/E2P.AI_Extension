import { APP_URL, HANDOFF_KEY } from "./config";
import { TOKEN_KEY, type ConnectDone } from "./lib/auth";

/**
 * 서비스 워커
 * - 툴바 아이콘을 누르면 사이드패널을 연다
 * - 계정 연결: 일반 탭으로 /ext/connect를 열고, 그 화면이 content script(handoff.js)로 넘긴 일회용 코드를
 *   PKCE verifier와 함께 /api/ext/token에서 토큰으로 바꾼 뒤 탭을 닫는다. verifier는 이 워커(storage.session)에만 있다
 * - "웹에서 이어서 하기": 사이드패널이 chrome.storage.session에 넣어 둔 이미지·요청·모델을
 *   e2pai.app의 content script가 요청하면 한 번만 넘기고 지운다 (2분 지나면 버림)
 */
const HANDOFF_TTL_MS = 2 * 60_000;
const CONNECT_KEY = "e2p.connect";
const CONNECT_TTL_MS = 15 * 60_000; // 로그인까지 거치는 시간
const APP_ORIGIN = new URL(APP_URL).origin;

type Pending = { verifier: string; state: string; tabId: number; at: number };

const openOnClick = () => chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
chrome.runtime.onInstalled.addListener(openOnClick);
chrome.runtime.onStartup.addListener(openOnClick);

const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const random = (n: number) => b64url(crypto.getRandomValues(new Uint8Array(n)));

async function getPending(): Promise<Pending | null> {
  const p = (await chrome.storage.session.get(CONNECT_KEY))[CONNECT_KEY] as Pending | undefined;
  return p && Date.now() - p.at < CONNECT_TTL_MS ? p : null;
}

/** 사이드패널에 결과를 알린다 (패널이 닫혀 있으면 아무도 안 받음 — 다시 열 때 토큰으로 판단) */
function done(result: ConnectDone["result"]) {
  chrome.runtime.sendMessage({ type: "connect:done", result } satisfies ConnectDone).catch(() => {});
}

async function startConnect() {
  const old = await getPending();
  if (old) chrome.tabs.remove(old.tabId).catch(() => {});
  const verifier = random(32); // 43자
  const challenge = b64url(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const state = random(16);
  const url = new URL(`${APP_URL}/ext/connect`);
  url.searchParams.set("ext", chrome.runtime.id);
  url.searchParams.set("challenge", challenge);
  url.searchParams.set("state", state);
  const tab = await chrome.tabs.create({ url: url.toString() });
  await chrome.storage.session.set({ [CONNECT_KEY]: { verifier, state, tabId: tab.id ?? -1, at: Date.now() } satisfies Pending });
}

async function finishConnect(code: string, state: string, tabId: number): Promise<boolean> {
  const p = await getPending();
  if (!p || p.state !== state) return false;
  await chrome.storage.session.remove(CONNECT_KEY);
  try {
    const res = await fetch(`${APP_URL}/api/ext/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, verifier: p.verifier }),
    });
    const data = (await res.json().catch(() => null)) as { ok?: boolean; token?: string } | null;
    if (!data?.ok || !data.token) throw new Error("token exchange failed");
    await chrome.storage.local.set({ [TOKEN_KEY]: data.token });
  } catch {
    done("error");
    return false;
  }
  done("ok");
  setTimeout(() => chrome.tabs.remove(tabId).catch(() => {}), 1200); // "연결했습니다"를 잠깐 보여 준 뒤 닫기
  return true;
}

async function cancelConnect(state: string, tabId: number) {
  const p = await getPending();
  if (!p || p.state !== state) return;
  await chrome.storage.session.remove(CONNECT_KEY);
  done("cancelled");
  chrome.tabs.remove(tabId).catch(() => {});
}

// 연결 탭을 그냥 닫으면 취소
chrome.tabs.onRemoved.addListener((tabId) => {
  void getPending().then(async (p) => {
    if (!p || p.tabId !== tabId) return;
    await chrome.storage.session.remove(CONNECT_KEY);
    done("cancelled");
  });
});

/** 우리 서버 페이지의 content script에서 온 메시지인지 */
const fromApp = (sender: chrome.runtime.MessageSender) =>
  !!sender.tab && !!sender.url && new URL(sender.url).origin === APP_ORIGIN;

type Msg = { type?: string; code?: string; state?: string } | undefined;

chrome.runtime.onMessage.addListener((msg: Msg, sender, sendResponse) => {
  switch (msg?.type) {
    case "connect:start": {
      // 익스텐션 자신의 화면(사이드패널)만
      if (sender.id !== chrome.runtime.id || sender.tab) return;
      startConnect().then(() => sendResponse(true), () => (done("error"), sendResponse(false)));
      return true;
    }
    case "connect:code": {
      if (!fromApp(sender) || typeof msg.code !== "string" || typeof msg.state !== "string") return;
      finishConnect(msg.code, msg.state, sender.tab!.id!).then(sendResponse, () => sendResponse(false));
      return true;
    }
    case "connect:cancel": {
      if (!fromApp(sender) || typeof msg.state !== "string") return;
      cancelConnect(msg.state, sender.tab!.id!).then(() => sendResponse(true), () => sendResponse(false));
      return true;
    }
    case "handoff:get": {
      if (!fromApp(sender)) return;
      chrome.storage.session
        .get(HANDOFF_KEY)
        .then(async (v) => {
          const p = v[HANDOFF_KEY] as { at: number } | undefined;
          await chrome.storage.session.remove(HANDOFF_KEY);
          sendResponse(p && Date.now() - p.at < HANDOFF_TTL_MS ? p : null);
        })
        .catch(() => sendResponse(null));
      return true; // 비동기 응답
    }
  }
});
