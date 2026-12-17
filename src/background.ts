import { APP_URL, HANDOFF_KEY } from "./config";

/**
 * 서비스 워커
 * - 툴바 아이콘을 누르면 사이드패널을 연다
 * - "웹에서 이어서 하기": 사이드패널이 chrome.storage.session에 넣어 둔 이미지·요청·모델을
 *   e2pai.app의 content script(handoff.js)가 요청하면 한 번만 넘기고 지운다 (2분 지나면 버림)
 */
const HANDOFF_TTL_MS = 2 * 60_000;

const openOnClick = () => chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
chrome.runtime.onInstalled.addListener(openOnClick);
chrome.runtime.onStartup.addListener(openOnClick);

chrome.runtime.onMessage.addListener((msg: { type?: string } | undefined, sender, sendResponse) => {
  if (msg?.type !== "handoff:get") return;
  // 우리 서버 페이지의 content script만
  const from = sender.url ? new URL(sender.url).origin : "";
  if (!sender.tab || from !== new URL(APP_URL).origin) return;
  chrome.storage.session
    .get(HANDOFF_KEY)
    .then(async (v) => {
      const p = v[HANDOFF_KEY] as { at: number } | undefined;
      await chrome.storage.session.remove(HANDOFF_KEY);
      sendResponse(p && Date.now() - p.at < HANDOFF_TTL_MS ? p : null);
    })
    .catch(() => sendResponse(null));
  return true; // 비동기 응답
});
