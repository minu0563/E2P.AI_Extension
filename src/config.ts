/** 서버 주소 (빌드 모드별: .env.development → localhost, .env.production → e2pai.app) */
export const APP_URL = (import.meta.env.VITE_APP_URL as string | undefined)?.replace(/\/$/, "") || "https://e2pai.app";

/** 웹 config/app.json 과 같은 값 (서버가 다시 검사한다) */
export const LIMITS = {
  max_source_bytes: 20 * 1024 * 1024,
  max_image_side: 1024,
  max_request_chars: 300,
};

export const MODELS = [
  { profile: "minimax-h3-i2v", slug: "h3", label: "MiniMax H3" },
  { profile: "wan22-i2v", slug: "wan", label: "Wan 2.2" },
] as const;
export type ProfileId = (typeof MODELS)[number]["profile"];

/** "웹에서 이어서 하기" 데이터 (chrome.storage.session) */
export const HANDOFF_KEY = "e2p.handoff";
