// e2pai.app 전용 content script: "웹에서 이어서 하기"로 익스텐션이 넘긴 이미지·요청·모델을 웹 생성기에 전달한다.
// 생성기는 ?from=extension 으로 열렸을 때만, 같은 창·같은 출처의 메시지만 받는다 (E2P.AI generator.tsx).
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
