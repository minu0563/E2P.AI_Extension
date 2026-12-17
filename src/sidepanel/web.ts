import { APP_URL, HANDOFF_KEY, MODELS, type ProfileId } from "../config";
import { locale } from "./i18n";

/** 웹 주소 (언어별 주소로 바로 연다) */
export const webUrl = (path: string) => `${APP_URL}/${locale}${path}`;

export const slugOf = (p: ProfileId) => MODELS.find((m) => m.profile === p)!.slug;

export function openWeb(path: string) {
  void chrome.tabs.create({ url: webUrl(path) });
}

const readAsDataUrl = (f: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(f);
  });

/**
 * "웹에서 이어서 하기": 이미지·요청·모델을 잠깐 넣어 두고 웹 생성기를 연다.
 * e2pai.app의 content script(public/handoff.js)가 백그라운드에서 한 번 꺼내 생성기에 넘긴다.
 */
export async function continueOnWeb(args: { image: File | null; request: string; profile: ProfileId }) {
  await chrome.storage.session.set({
    [HANDOFF_KEY]: {
      at: Date.now(),
      image: args.image ? await readAsDataUrl(args.image) : null,
      request: args.request,
      profile: args.profile,
    },
  });
  await chrome.tabs.create({ url: webUrl(`/generate/${slugOf(args.profile)}?from=extension`) });
}

/** 생성 전 웹 안내 창: 처음 3번은 항상, 그 뒤 "다시 보지 않기"를 고를 수 있고, 골라도 2주에 한 번은 다시 */
const GATE_KEY = "e2p.gate";
const ALWAYS = 3;
const REMIND_MS = 14 * 86_400_000;
type Gate = { count: number; dontShow: boolean; lastShown: number };

async function readGate(): Promise<Gate> {
  const g = (await chrome.storage.local.get(GATE_KEY))[GATE_KEY] as Gate | undefined;
  return g ?? { count: 0, dontShow: false, lastShown: 0 };
}

/** 이번에 띄울지. 띄우면 횟수·시각을 기록하고, 다시 보지 않기 칸을 보여줄지 함께 돌려준다 */
export async function takeGate(): Promise<{ show: boolean; canDismiss: boolean }> {
  const g = await readGate();
  const show = g.count < ALWAYS || !g.dontShow || Date.now() - g.lastShown > REMIND_MS;
  if (!show) return { show: false, canDismiss: false };
  await chrome.storage.local.set({ [GATE_KEY]: { ...g, count: g.count + 1, lastShown: Date.now() } });
  return { show: true, canDismiss: g.count + 1 > ALWAYS };
}

export async function setGateDontShow(v: boolean) {
  const g = await readGate();
  await chrome.storage.local.set({ [GATE_KEY]: { ...g, dontShow: v } });
}
