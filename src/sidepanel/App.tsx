import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LIMITS, MODELS, type ProfileId } from "../config";
import { NotConnected, ackPolicy, disconnect, fetchMe, generate, type Me } from "../lib/api";
import { ConnectCancelled, TOKEN_KEY, connect } from "../lib/auth";
import { ImageReadError, resizeForUpload } from "../lib/client-image";
import type { GenResult, Stage } from "../lib/stream";
import { fmt, t } from "./i18n";
import { continueOnWeb, openWeb, setGateDontShow, slugOf, takeGate } from "./web";

const TYPES = ["image/jpeg", "image/png", "image/webp"];
const PROFILE_KEY = "e2p.profile";

export function App() {
  const [phase, setPhase] = useState<"loading" | "disconnected" | "ready">("loading");
  const [me, setMe] = useState<Me | null>(null);

  const refreshMe = useCallback(async () => {
    try {
      setMe(await fetchMe());
      setPhase("ready");
    } catch (e) {
      if (e instanceof NotConnected) {
        setMe(null);
        setPhase("disconnected");
      } else setPhase("ready"); // 네트워크 오류: 화면은 쓰게 두고(연결 직후 포함) 생성 때 다시 안내
    }
  }, []);

  useEffect(() => {
    void refreshMe();
    // 패널을 닫았다 연 사이에 연결이 끝났거나, 다른 곳에서 토큰이 바뀐 경우
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
      if (area === "local" && TOKEN_KEY in changes) void refreshMe();
    };
    chrome.storage.onChanged.addListener(onChanged);
    return () => chrome.storage.onChanged.removeListener(onChanged);
  }, [refreshMe]);

  if (phase === "loading") return <Shell me={null} />;
  if (phase === "disconnected") return <Connect onDone={refreshMe} />;
  return (
    <Shell
      me={me}
      onLogout={async () => {
        await disconnect();
        setMe(null);
        setPhase("disconnected");
      }}
    >
      <Generator onCredits={refreshMe} onDisconnected={() => setPhase("disconnected")} />
    </Shell>
  );
}

function Shell({ me, onLogout, children }: { me: Me | null; onLogout?: () => void; children?: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between border-b border-border bg-bg px-3.5 py-2.5">
        <span className="font-mono text-[15px] font-bold tracking-tight">
          E2P<span className="text-accent">.</span>AI
        </span>
        {me && (
          <span className="font-mono text-[11px] text-muted">
            {fmt(t.credits, { n: me.credits })} ·{" "}
            <button onClick={onLogout} className="underline decoration-border underline-offset-2 hover:text-text">
              {t.logout}
            </button>
          </span>
        )}
      </header>
      <main className="flex-1 bg-surface">{children}</main>
      <footer className="flex justify-between border-t border-border bg-bg px-3.5 py-2 text-[11px] text-faint">
        <span>{t.aiNote}</span>
        <button onClick={() => openWeb("")} className="hover:text-text">
          e2pai.app
        </button>
      </footer>
    </div>
  );
}

function Connect({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return (
    <Shell me={null}>
      <div className="flex flex-col gap-4 px-4 py-10">
        <h1 className="text-lg font-semibold tracking-tight">{t.connectTitle}</h1>
        <p className="text-[13px] leading-relaxed text-muted">{t.connectBody}</p>
        {error && <p className="rounded-md bg-danger-soft px-3 py-2 text-[13px] text-danger">{t.connectError}</p>}
        <button
          className="btn btn-accent py-2.5"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError(false);
            try {
              await connect();
              onDone();
            } catch (e) {
              if (!(e instanceof ConnectCancelled)) setError(true);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? t.connecting : t.connect}
        </button>
      </div>
    </Shell>
  );
}

function Generator({ onCredits, onDisconnected }: { onCredits: () => void; onDisconnected: () => void }) {
  const [profile, setProfile] = useState<ProfileId>("minimax-h3-i2v");
  const [image, setImage] = useState<File | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [request, setRequest] = useState("");
  const [hint, setHint] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const [stage, setStage] = useState<Stage | null>(null);
  const [result, setResult] = useState<GenResult | null>(null);
  const [gate, setGate] = useState<{ canDismiss: boolean } | null>(null);
  const [ack, setAck] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const requestRef = useRef<HTMLTextAreaElement>(null);

  // 마지막으로 고른 모델 기억
  useEffect(() => {
    void chrome.storage.local.get(PROFILE_KEY).then((v) => {
      const p = v[PROFILE_KEY];
      if (MODELS.some((m) => m.profile === p)) setProfile(p as ProfileId);
    });
  }, []);
  const pickProfile = (p: ProfileId) => {
    setProfile(p);
    void chrome.storage.local.set({ [PROFILE_KEY]: p });
  };

  async function pickImage(f: File | null | undefined) {
    setImageError(null);
    if (!f) return;
    if (!TYPES.includes(f.type)) return setImageError(t.imageError);
    if (f.size > LIMITS.max_source_bytes) return setImageError(t.imageTooBig);
    try {
      setImage(await resizeForUpload(f, LIMITS.max_image_side));
      setHint(null);
      requestRef.current?.focus();
    } catch (e) {
      setImageError(e instanceof ImageReadError ? t.imageError : t.imageError);
    }
  }

  // 붙여넣기(Ctrl+V)로도 이미지 받기
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])].find((x) => TYPES.includes(x.type));
      if (f) void pickImage(f);
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  async function run() {
    if (!image) return;
    setRunning(true);
    setResult(null);
    setStage(null);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    try {
      const r = await generate({ image, request: request.trim(), profile }, setStage, ctrl.signal);
      if (!r.ok && r.code === "POLICY_ACK_REQUIRED") {
        setAck(true);
        return;
      }
      setResult(r);
    } catch (e) {
      if (e instanceof NotConnected) return onDisconnected();
      if (ctrl.signal.aborted) return; // 취소 (서버가 크레딧을 돌려준다)
      setResult({ ok: false, code: "NETWORK", message: "" });
    } finally {
      setRunning(false);
      setStage(null);
      abortRef.current = null;
      onCredits();
    }
  }

  async function submit() {
    if (!image) return setHint(t.needImage);
    if (!request.trim()) return setHint(t.needRequest);
    setHint(null);
    const g = await takeGate();
    if (g.show) setGate({ canDismiss: g.canDismiss });
    else void run();
  }

  const reset = () => {
    setResult(null);
    setImage(null);
    setRequest("");
  };

  if (result) {
    return (
      <ResultView
        result={result}
        profile={profile}
        image={image}
        request={request}
        onRegenerate={() => void run()}
        onNew={reset}
        onEdit={() => setResult(null)}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3.5 p-3.5">
      <ModelSwitch profile={profile} onChange={pickProfile} disabled={running} />

      <section className="flex flex-col gap-1.5">
        <Label>{t.image}</Label>
        <ImageDrop image={image} onPick={pickImage} disabled={running} />
        {imageError ? <p className="text-[12px] text-danger">{imageError}</p> : <p className="text-[11px] text-faint">{t.consentHint}</p>}
      </section>

      <section className="flex flex-col gap-1.5">
        <Label>{t.motion}</Label>
        <textarea
          ref={requestRef}
          value={request}
          disabled={running}
          maxLength={LIMITS.max_request_chars}
          onChange={(e) => setRequest(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) void submit();
          }}
          placeholder={t.motionPlaceholder}
          rows={3}
          className="w-full resize-none rounded-md border border-border bg-bg px-3 py-2 text-[13px] outline-none focus:border-line"
        />
        <div className="flex flex-wrap gap-1.5">
          {t.examples.map((ex) => (
            <button
              key={ex}
              disabled={running}
              onClick={() => setRequest(ex)}
              className="rounded-full border border-border px-2.5 py-0.5 text-[11.5px] text-muted hover:border-line hover:text-text"
            >
              {ex}
            </button>
          ))}
        </div>
        <p className="text-right font-mono text-[10.5px] text-faint">
          {request.length}/{LIMITS.max_request_chars}
        </p>
      </section>

      {running ? (
        <div className="flex items-center justify-between rounded-md border border-border bg-bg px-3 py-3 font-mono text-[12.5px] text-muted">
          <span>
            {stage === "writing" ? t.writing : stage === "analyzing" ? t.analyzing : t.sending}
            <span className="animate-pulse">▍</span>
          </span>
          <button onClick={() => abortRef.current?.abort()} className="text-[12px] underline decoration-border underline-offset-2 hover:text-text">
            {t.cancel}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5">
          <button onClick={() => void submit()} className="btn btn-primary py-2.5">
            {t.submit}
          </button>
          {hint && <p className="text-[12px] text-danger">{hint}</p>}
        </div>
      )}

      <button
        onClick={() => void continueOnWeb({ image, request, profile })}
        className="text-center text-[12px] text-accent underline decoration-accent/40 underline-offset-2 hover:text-accent-hover"
      >
        {t.moreOnWeb} ↗
      </button>

      {gate && (
        <GateDialog
          canDismiss={gate.canDismiss}
          onWeb={async () => {
            setGate(null);
            await continueOnWeb({ image, request, profile });
          }}
          onHere={() => {
            setGate(null);
            void run();
          }}
          onClose={() => setGate(null)}
        />
      )}
      {ack && (
        <AckDialog
          onClose={() => setAck(false)}
          onDone={() => {
            setAck(false);
            void run();
          }}
        />
      )}
    </div>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <p className="text-[12px] font-semibold text-muted">{children}</p>;
}

function ModelSwitch({ profile, onChange, disabled }: { profile: ProfileId; onChange: (p: ProfileId) => void; disabled: boolean }) {
  return (
    <div role="tablist" className="flex rounded-md bg-surface-2 p-0.5">
      {MODELS.map((m) => (
        <button
          key={m.profile}
          role="tab"
          aria-selected={m.profile === profile}
          disabled={disabled}
          onClick={() => onChange(m.profile)}
          className={`flex-1 rounded px-2 py-1.5 text-[12.5px] transition ${
            m.profile === profile ? "bg-text font-semibold text-bg" : "text-muted hover:text-text"
          }`}
        >
          {m.label}
        </button>
      ))}
    </div>
  );
}

function ImageDrop({ image, onPick, disabled }: { image: File | null; onPick: (f: File | undefined) => void; disabled: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const preview = useMemo(() => (image ? URL.createObjectURL(image) : null), [image]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  return (
    <div
      onClick={() => !disabled && input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        if (!disabled) onPick(e.dataTransfer.files[0]);
      }}
      className={`relative flex cursor-pointer items-center justify-center overflow-hidden rounded-lg border-[1.5px] border-dashed transition ${
        drag ? "border-accent bg-accent-soft" : "border-border bg-bg hover:border-faint"
      } ${preview ? "h-44" : "h-32"}`}
    >
      {preview ? (
        <>
          <img src={preview} alt="" className="h-full w-full object-contain" />
          <span className="absolute right-2 bottom-2 rounded bg-text/80 px-2 py-0.5 text-[11px] text-bg">{t.change}</span>
        </>
      ) : (
        <div className="text-center text-[12.5px] text-muted">
          <p>{t.drop}</p>
          <p className="mt-0.5 text-[11px] text-faint">{t.dropHint}</p>
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept={TYPES.join(",")}
        className="hidden"
        onChange={(e) => {
          onPick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </div>
  );
}

function ResultView({
  result,
  profile,
  image,
  request,
  onRegenerate,
  onNew,
  onEdit,
}: {
  result: GenResult;
  profile: ProfileId;
  image: File | null;
  request: string;
  onRegenerate: () => void;
  onNew: () => void;
  onEdit: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [copiedNeg, setCopiedNeg] = useState(false);
  const preview = useMemo(() => (image ? URL.createObjectURL(image) : null), [image]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  const other = MODELS.find((m) => m.profile !== profile)!;

  return (
    <div className="flex flex-col gap-3 p-3.5">
      <button onClick={onEdit} className="flex items-center gap-2.5 rounded-lg border border-border bg-bg p-2 text-left hover:border-faint">
        {preview && <img src={preview} alt="" className="h-12 w-12 shrink-0 rounded object-cover" />}
        <span className="min-w-0">
          <span className="block text-[11px] text-faint">{MODELS.find((m) => m.profile === profile)!.label}</span>
          <span className="block truncate text-[12.5px] text-muted">“{request}”</span>
        </span>
      </button>

      {result.ok ? (
        <>
          {result.notices.includes("neutralized") && (
            <p className="border-l-2 border-warn bg-warn-soft px-3 py-2 text-[12px] text-warn">{t.neutralized}</p>
          )}
          <pre className="max-h-[22rem] overflow-auto border-l-2 border-accent bg-bg p-3 font-mono text-[11.5px] leading-relaxed whitespace-pre-wrap">
            {result.prompt}
          </pre>
          <div className="flex gap-2">
            <button
              className="btn btn-primary flex-1"
              onClick={async () => {
                await navigator.clipboard.writeText(result.prompt);
                setCopied(true);
              }}
            >
              {copied ? t.copied : t.copy}
            </button>
            <button className="btn btn-ghost flex-1" onClick={onRegenerate}>
              {t.regenerate}
            </button>
          </div>

          {result.negativePrompt && (
            <div>
              <p className="mb-1 text-[12px] font-semibold text-muted">{t.negative}</p>
              <pre className="max-h-32 overflow-auto border-l-2 border-border bg-bg p-2.5 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-muted">
                {result.negativePrompt}
              </pre>
              <button
                className="btn btn-ghost mt-1.5 w-full"
                onClick={async () => {
                  await navigator.clipboard.writeText(result.negativePrompt!);
                  setCopiedNeg(true);
                }}
              >
                {copiedNeg ? t.copied : t.copyNegative}
              </button>
            </div>
          )}

          <div className="flex flex-col gap-1.5 rounded-lg bg-accent-soft p-2.5">
            <p className="text-[12px] font-semibold text-accent">{t.nextTitle}</p>
            <NextLink
              label={fmt(t.convertTo, { model: other.label })}
              onClick={() => openWeb(`/convert?source=${encodeURIComponent(result.requestId)}`)}
            />
            <NextLink label={t.fineTune} onClick={() => openWeb(`/generate/${slugOf(profile)}?load=${encodeURIComponent(result.requestId)}`)} />
            <p className="text-[11px] text-muted">{t.savedNote}</p>
          </div>
        </>
      ) : (
        <div className="border-l-2 border-danger bg-danger-soft p-3 text-[12.5px] text-danger">
          <p>{t.errors[result.code] ?? t.errors.SYSTEM_ERROR}</p>
          {result.creditNotice && <p className="mt-1.5 text-[11.5px] font-medium">{t[result.creditNotice]}</p>}
          {result.abuseNotice && <p className="mt-1.5 text-[11.5px] font-semibold">{t[result.abuseNotice]}</p>}
          {["RESTRICTED", "AGE_UNCERTAIN", "SEXUAL_IMAGE", "SEXUAL_REQUEST", "THIRD_PARTY_CLAIM", "OUTPUT_FILTER"].includes(result.code) && (
            <button onClick={() => openWeb("/contact")} className="mt-1.5 text-[11.5px] underline">
              {t.contact}
            </button>
          )}
        </div>
      )}

      <button onClick={onNew} className="btn btn-ghost">
        {t.newOne}
      </button>
    </div>
  );
}

function NextLink({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex items-center justify-between rounded-md bg-surface px-2.5 py-2 text-left text-[12.5px] hover:bg-bg">
      <span>{label}</span>
      <span className="text-[11.5px] font-medium text-accent">
        {t.web} →
      </span>
    </button>
  );
}

/** 바깥(어두운 영역)을 누르면 닫힌다 */
function Overlay({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <div onClick={onClose} className="fixed inset-0 z-50 flex items-center bg-black/45 p-3.5">
      <div onClick={(e) => e.stopPropagation()} className="w-full rounded-lg bg-surface p-4 shadow-lg">
        {children}
      </div>
    </div>
  );
}

function GateDialog({ canDismiss, onWeb, onHere, onClose }: { canDismiss: boolean; onWeb: () => void; onHere: () => void; onClose: () => void }) {
  const [dontShow, setDontShow] = useState(false);
  const done = (fn: () => void) => () => {
    if (canDismiss) void setGateDontShow(dontShow);
    fn();
  };
  return (
    <Overlay onClose={onClose}>
      <p className="text-[15px] font-semibold">{t.gateTitle}</p>
      <p className="mt-1 text-[12.5px] text-muted">{t.gateBody}</p>
      <ul className="mt-2.5 flex flex-col gap-1 text-[12.5px] text-muted">
        {t.gatePoints.map((p) => (
          <li key={p}>· {p}</li>
        ))}
      </ul>
      <p className="mt-3 rounded-md bg-accent-soft px-2.5 py-1.5 text-[11.5px] text-accent">{t.gateCarry}</p>
      <div className="mt-3 flex flex-col gap-2">
        <button className="btn btn-accent py-2.5" onClick={done(onWeb)}>
          {t.gateWeb} ↗
        </button>
        <button className="btn btn-ghost py-2.5" onClick={done(onHere)}>
          {t.gateHere}
        </button>
      </div>
      {canDismiss && (
        <label className="mt-3 flex items-center gap-2 text-[11.5px] text-faint">
          <input type="checkbox" checked={dontShow} onChange={(e) => setDontShow(e.target.checked)} />
          {t.gateDontShow}
        </label>
      )}
    </Overlay>
  );
}

function AckDialog({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  return (
    <Overlay onClose={onClose}>
      <p className="text-[15px] font-semibold">{t.ack.title}</p>
      <ul className="mt-2.5 flex flex-col gap-1.5 text-[12.5px] leading-relaxed text-muted">
        {t.ack.points.map((p) => (
          <li key={p}>· {p}</li>
        ))}
      </ul>
      <p className="mt-2.5 text-[12px] text-muted">
        {t.ack.read}{" "}
        <button onClick={() => openWeb("/terms")} className="underline">
          {t.ack.terms}
        </button>{" "}
        ·{" "}
        <button onClick={() => openWeb("/policy")} className="underline">
          {t.ack.policy}
        </button>
      </p>
      <label className="mt-3 flex items-start gap-2 text-[12.5px]">
        <input type="checkbox" className="mt-0.5" checked={checked} onChange={(e) => setChecked(e.target.checked)} />
        {t.ack.confirm}
      </label>
      {error && <p className="mt-2 text-[12px] text-danger">{t.ack.error}</p>}
      <div className="mt-3 flex flex-col gap-2">
        <button
          className="btn btn-primary py-2.5"
          disabled={!checked || busy}
          onClick={async () => {
            setBusy(true);
            setError(false);
            try {
              await ackPolicy();
              onDone();
            } catch {
              setError(true);
            } finally {
              setBusy(false);
            }
          }}
        >
          {t.ack.button}
        </button>
        <button className="btn btn-ghost py-2.5" onClick={onClose}>
          {t.ack.cancel}
        </button>
      </div>
    </Overlay>
  );
}
