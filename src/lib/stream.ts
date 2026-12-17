/**
 * 원본: E2P.AI/app/[lang]/generate/generator.tsx readStream (웹에서 바뀌면 같이 고칠 것)
 * 생성 응답(NDJSON): {type:"stage"} … {type:"result"}
 */
export type Stage = "analyzing" | "writing";

export type GenResult =
  | {
      ok: true;
      requestId: string;
      prompt: string;
      negativePrompt?: string;
      notices: string[];
      timings: { totalMs: number };
    }
  | { ok: false; requestId?: string; code: string; message: string; creditNotice?: "blockFee" | "blockWarn" | null; abuseNotice?: "abuseWarn" | "abuseRestricted" | null };

export async function readStream(body: ReadableStream<Uint8Array>, onStage: (s: Stage) => void): Promise<GenResult> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buf = "";
  let result: GenResult | null = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      const msg = JSON.parse(line) as { type: "stage"; stage: Stage } | { type: "result"; result: GenResult };
      if (msg.type === "stage") onStage(msg.stage);
      else result = msg.result;
    }
  }
  if (!result) throw new Error("stream ended without result");
  return result;
}
