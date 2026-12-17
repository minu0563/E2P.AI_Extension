// e2pai.app 전용 content script
// 1) 계정 연결 화면(/ext/connect): 화면이 넘긴 일회용 코드를 백그라운드에 전달 (E2P.AI connect-buttons.tsx)
// 2) "웹에서 이어서 하기": 익스텐션이 넘긴 이미지·요청·모델을 웹 생성기에 전달한다.
//    생성기는 ?from=extension 으로 열렸을 때만, 같은 창·같은 출처의 메시지만 받는다 (E2P.AI generator.tsx).
(() => {
  if (!/^\/(ko\/|en\/)?ext\/connect\/?$/.test(location.pathname)) return;
  window.addEventListener("message", (e) => {
    const d = e.data;
    if (e.source !== window || e.origin !== location.origin || d?.source !== "e2p-web") return;
    if (d.ext !== chrome.runtime.id || typeof d.state !== "string") return; // 다른 익스텐션용 요청
    const reply = (ok) =>
      window.postMessage({ source: "e2p-ext", type: ok ? "ext-connect-ok" : "ext-connect-fail", state: d.state }, location.origin);
    if (d.type === "ext-connect" && typeof d.code === "string") {
      chrome.runtime.sendMessage({ type: "connect:code", code: d.code, state: d.state }, (ok) => reply(!chrome.runtime.lastError && ok === true));
    } else if (d.type === "ext-cancel") {
      chrome.runtime.sendMessage({ type: "connect:cancel", state: d.state }, () => void chrome.runtime.lastError);
    }
  });
})();

(() => {
  if (!/^\/(ko\/|en\/)?generate(\/|$)/.test(location.pathname)) return;
  chrome.runtime.sendMessage({ type: "handoff:get" }, (payload) => {
    if (chrome.runtime.lastError || !payload) return;
    let ok = false;
    let tries = 0;
    const send = () =>
      window.postMessage(
        { source: "e2p-ext", type: "handoff", image: payload.image, request: payload.request, profile: payload.profile },
        location.origin,
      );
    window.addEventListener("message", (e) => {
      if (e.source !== window || e.origin !== location.origin || e.data?.source !== "e2p-web") return;
      if (e.data.type === "handoff-ok") ok = true;
      else if (e.data.type === "handoff-ready" && !ok) send();
    });
    // 생성기가 아직 준비되지 않았을 수 있어 받았다는 응답이 올 때까지 잠깐 다시 보낸다
    const timer = setInterval(() => {
      if (ok || ++tries > 30) return clearInterval(timer);
      send();
    }, 300);
    send();
  });
})();
