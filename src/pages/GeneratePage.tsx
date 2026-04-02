import { useRef, useState } from "react";
import { Mic, Play, Loader, Mic2, RefreshCw, FolderOpen, ChevronRight, Volume2 } from "lucide-react";
import { openPath } from "@tauri-apps/plugin-opener";
import { appCacheDir } from "@tauri-apps/api/path";
import { readFile } from "@tauri-apps/plugin-fs";
import { useStore, type Format, type MistralVoice, type CustomVoice } from "../store";
import { mistralSpeech, mistralListVoices } from "../lib/voxtral";
import PageHeader from "../components/PageHeader";

const MIME: Record<string, string> = {
  wav: "audio/wav", mp3: "audio/mpeg", flac: "audio/flac", opus: "audio/ogg",
};

function extOf(path: string): string {
  return path.split(".").pop()?.toLowerCase() ?? "wav";
}

const FORMATS: Format[] = ["wav", "mp3", "flac", "opus"];

function outputPath(settings: import("../store").Settings): string {
  const ext = settings.format;
  if (settings.autoSave && settings.outputDir) {
    const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    return `${settings.outputDir}/voxtral_${ts}.${ext}`;
  }
  return `/tmp/voxtral-studio/output.${ext}`;
}

function VoiceCard({ name, sub, selected, cached, previewing, onClick, onPreview }: {
  name: string;
  sub?: string;
  selected: boolean;
  cached: boolean;
  previewing: boolean;
  onClick: () => void;
  onPreview: () => void;
}) {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        borderRadius: "4px",
        border: `1px solid ${selected ? "var(--accent-dim)" : "transparent"}`,
        background: selected ? "var(--accent-glow)" : "transparent",
        transition: "all 0.12s",
      }}
      onMouseEnter={(e) => {
        if (!selected) (e.currentTarget as HTMLDivElement).style.background = "var(--bg-3)";
      }}
      onMouseLeave={(e) => {
        if (!selected) (e.currentTarget as HTMLDivElement).style.background = "transparent";
      }}
    >
      <button
        onClick={onClick}
        style={{
          flex: 1,
          textAlign: "left",
          padding: "7px 6px 7px 10px",
          background: "none",
          border: "none",
          cursor: "pointer",
          minWidth: 0,
        }}
      >
        <div style={{
          fontFamily: "var(--font-display)",
          fontSize: "12px",
          fontWeight: selected ? 700 : 500,
          color: selected ? "var(--accent-bright)" : "var(--text-primary)",
          lineHeight: 1.3,
        }}>
          {name}
        </div>
        {sub && (
          <div style={{
            fontFamily: "var(--font-mono)",
            fontSize: "10px",
            color: selected ? "var(--accent-dim)" : "var(--text-muted)",
            marginTop: "1px",
          }}>
            {sub}
          </div>
        )}
      </button>
      <button
        onClick={(e) => { e.stopPropagation(); onPreview(); }}
        title={cached ? "Play cached preview" : "Generate preview"}
        style={{
          background: "none",
          border: "none",
          padding: "4px 6px",
          cursor: "pointer",
          flexShrink: 0,
          color: cached ? "var(--accent-dim)" : "var(--text-muted)",
          opacity: previewing ? 1 : undefined,
          display: "flex",
          alignItems: "center",
        }}
      >
        {previewing
          ? <Loader size={10} strokeWidth={2} style={{ animation: "spin 1s linear infinite" }} />
          : <Volume2 size={10} strokeWidth={cached ? 2 : 1.5} />}
      </button>
    </div>
  );
}

const sectionLabel: React.CSSProperties = {
  fontFamily: "var(--font-mono)",
  fontSize: "9px",
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase",
  color: "var(--text-muted)",
  padding: "4px 10px",
};

export default function GeneratePage() {
  const { settings, setSettings, lastAudioPath, setLastAudioPath, customVoices, builtInVoices, userApiVoices, setBuiltInVoices, setUserApiVoices, voicePreviewPaths, setVoicePreviewPath } = useStore();
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"idle" | "generating" | "ready" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [customOpen, setCustomOpen] = useState(true);
  const [builtInOpen, setBuiltInOpen] = useState(true);
  const [previewingIds, setPreviewingIds] = useState<Set<string>>(new Set());
  const audioRef = useRef<HTMLAudioElement>(null);
  const blobUrlRef = useRef<string | null>(null);

  const playFile = async (path: string) => {
    if (!audioRef.current) return;
    const bytes = await readFile(path);
    const mime = MIME[extOf(path)] ?? "audio/wav";
    if (blobUrlRef.current) URL.revokeObjectURL(blobUrlRef.current);
    const url = URL.createObjectURL(new Blob([bytes], { type: mime }));
    blobUrlRef.current = url;
    audioRef.current.src = url;
    audioRef.current.play();
  };

  const previewVoice = async (voiceId: string) => {
    if (previewingIds.has(voiceId) || !settings.mistralApiKey || !settings.exampleText) return;

    // If already cached, just play it
    if (voicePreviewPaths[voiceId]) {
      try { await playFile(voicePreviewPaths[voiceId]); return; } catch {}
      // Cache path stale — fall through to regenerate
    }

    setPreviewingIds((s) => new Set(s).add(voiceId));
    try {
      const cacheDir = (await appCacheDir()).replace(/\/+$/, "");
      const outPath = `${cacheDir}/previews/${voiceId}.wav`;
      const saved = await mistralSpeech({
        apiKey: settings.mistralApiKey,
        input: settings.exampleText,
        voiceId,
        format: "wav",
        outputPath: outPath,
      });
      setVoicePreviewPath(voiceId, saved);
      await playFile(saved);
    } catch (e: unknown) {
      setErrorMsg(`Preview failed: ${String(e)}`);
      setStatus("error");
    } finally {
      setPreviewingIds((s) => { const n = new Set(s); n.delete(voiceId); return n; });
    }
  };

  const refreshVoices = async () => {
    if (!settings.mistralApiKey || refreshing) return;
    setRefreshing(true);
    try {
      const all = await mistralListVoices(settings.mistralApiKey);
      setBuiltInVoices(all.filter((v) => v.userId === null));
      setUserApiVoices(all.filter((v) => v.userId !== null));
    } catch {}
    setRefreshing(false);
  };
  // API user voices not already tracked in the local store
  const localIds = new Set(customVoices.map((v) => v.mistralVoiceId));
  const unlinkedApiVoices = userApiVoices.filter((v) => !localIds.has(v.id));

  const hasVoices = builtInVoices.length > 0 || customVoices.length > 0 || unlinkedApiVoices.length > 0;
  const canGenerate = !!text.trim() && !!settings.voice && !!settings.mistralApiKey && status !== "generating";

  const generate = async () => {
    if (!canGenerate) return;
    setStatus("generating");
    setErrorMsg("");
    try {
      const path = await mistralSpeech({
        apiKey: settings.mistralApiKey,
        input: text.trim(),
        voiceId: settings.voice,
        format: settings.format,
        outputPath: outputPath(settings),
      });
      setLastAudioPath(path);
      setStatus("ready");
    } catch (e: unknown) {
      setErrorMsg(String(e));
      setStatus("error");
    }
  };

  const play = async () => {
    if (!lastAudioPath) return;
    try {
      await playFile(lastAudioPath);
    } catch (e: unknown) {
      setErrorMsg(`Play failed: ${String(e)}`);
      setStatus("error");
    }
  };

  const openOutputDir = async () => {
    // Derive the directory from lastAudioPath if available, otherwise fall back to configured dir
    let dir: string;
    if (lastAudioPath) {
      dir = lastAudioPath.substring(0, lastAudioPath.lastIndexOf("/")) || "/tmp/voxtral-studio";
    } else {
      dir = settings.autoSave && settings.outputDir ? settings.outputDir : "/tmp/voxtral-studio";
    }
    try {
      await openPath(dir);
    } catch (e: unknown) {
      setErrorMsg(`Open folder failed: ${String(e)}`);
      setStatus("error");
    }
  };

  const statusText = () => {
    if (status === "generating") return "Generating…";
    if (status === "ready") return `Saved: ${lastAudioPath}`;
    if (status === "error") return errorMsg;
    if (!settings.mistralApiKey) return "Set your Mistral API key in Settings to get started";
    if (!hasVoices) return "Loading voices…";
    if (!settings.voice) return "Select a voice to get started";
    return "Ready";
  };

  const builtInSub = (v: MistralVoice) =>
    v.languages[0] ?? undefined;

  const customSub = (v: CustomVoice) =>
    v.transcript || `${v.durationSec.toFixed(1)}s`;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <PageHeader title="Generate" subtitle="text to speech" />

      {/* Main body — voice panel left, content right */}
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>

        {/* Left: voice panel */}
        <div style={{
          width: "200px",
          flexShrink: 0,
          borderRight: "1px solid var(--border)",
          display: "flex",
          flexDirection: "column",
          overflow: "hidden",
        }}>
          <div style={{
            padding: "8px 10px 8px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            gap: "6px",
            flexShrink: 0,
          }}>
            <Mic2 size={12} color="var(--text-muted)" strokeWidth={1.5} />
            <span className="section-label" style={{ marginBottom: 0, flex: 1 }}>Voice</span>
            <button
              onClick={refreshVoices}
              disabled={!settings.mistralApiKey || refreshing}
              title="Refresh voice list"
              style={{
                background: "none",
                border: "none",
                padding: "2px",
                cursor: "pointer",
                color: "var(--text-muted)",
                display: "flex",
                alignItems: "center",
              }}
            >
              <RefreshCw size={11} strokeWidth={1.5} style={{ animation: refreshing ? "spin 1s linear infinite" : "none" }} />
            </button>
          </div>

          <div style={{ flex: 1, overflowY: "auto", padding: "6px" }}>
            {!hasVoices ? (
              <div style={{
                padding: "16px 8px",
                textAlign: "center",
                fontFamily: "var(--font-mono)",
                fontSize: "10px",
                color: "var(--text-muted)",
              }}>
                {settings.mistralApiKey ? "Loading…" : "No API key set"}
              </div>
            ) : (
              <>
                {(customVoices.length > 0 || unlinkedApiVoices.length > 0) && (
                  <div style={{ marginBottom: "8px" }}>
                    <button
                      onClick={() => setCustomOpen((o) => !o)}
                      style={{ ...sectionLabel, display: "flex", alignItems: "center", gap: "4px", width: "100%", background: "none", border: "none", cursor: "pointer", padding: "4px 10px" }}
                    >
                      <ChevronRight size={10} strokeWidth={2} style={{ transition: "transform 0.15s", transform: customOpen ? "rotate(90deg)" : "rotate(0deg)", flexShrink: 0 }} />
                      Custom
                    </button>
                    {customOpen && <>
                      {customVoices.map((v) => (
                        <VoiceCard
                          key={v.mistralVoiceId}
                          name={v.name}
                          sub={customSub(v)}
                          selected={settings.voice === v.mistralVoiceId}
                          cached={!!voicePreviewPaths[v.mistralVoiceId]}
                          previewing={previewingIds.has(v.mistralVoiceId)}
                          onClick={() => setSettings({ voice: v.mistralVoiceId })}
                          onPreview={() => previewVoice(v.mistralVoiceId)}
                        />
                      ))}
                      {unlinkedApiVoices.map((v) => (
                        <VoiceCard
                          key={v.id}
                          name={v.name}
                          selected={settings.voice === v.id}
                          cached={!!voicePreviewPaths[v.id]}
                          previewing={previewingIds.has(v.id)}
                          onClick={() => setSettings({ voice: v.id })}
                          onPreview={() => previewVoice(v.id)}
                        />
                      ))}
                    </>}
                  </div>
                )}
                {builtInVoices.length > 0 && (
                  <div>
                    <button
                      onClick={() => setBuiltInOpen((o) => !o)}
                      style={{ ...sectionLabel, display: "flex", alignItems: "center", gap: "4px", width: "100%", background: "none", border: "none", cursor: "pointer", padding: "4px 10px" }}
                    >
                      <ChevronRight size={10} strokeWidth={2} style={{ transition: "transform 0.15s", transform: builtInOpen ? "rotate(90deg)" : "rotate(0deg)", flexShrink: 0 }} />
                      Built-in
                    </button>
                    {builtInOpen && builtInVoices.map((v) => (
                      <VoiceCard
                        key={v.id}
                        name={v.name}
                        sub={builtInSub(v)}
                        selected={settings.voice === v.id}
                        cached={!!voicePreviewPaths[v.id]}
                        previewing={previewingIds.has(v.id)}
                        onClick={() => setSettings({ voice: v.id })}
                        onPreview={() => previewVoice(v.id)}
                      />
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Right: textarea + controls */}
        <div style={{ flex: 1, display: "flex", flexDirection: "column", padding: "28px", gap: "14px", overflow: "hidden" }}>
          <textarea
            placeholder="Enter text to synthesize… (Ctrl+Enter to generate)"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) generate(); }}
            style={{ flex: 1, resize: "none", fontSize: "14px", lineHeight: 1.6, padding: "12px" }}
          />

          <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
            <div className="section-label" style={{ marginBottom: 0 }}>Format</div>
            <div style={{ display: "flex", gap: "4px" }}>
              {FORMATS.map((f) => (
                <button
                  key={f}
                  className={settings.format === f ? "btn-primary" : "btn-ghost"}
                  onClick={() => setSettings({ format: f })}
                  style={{ padding: "6px 10px", fontSize: "11px" }}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "flex", gap: "10px" }}>
            <button
              className="btn-primary"
              onClick={generate}
              disabled={!canGenerate}
              style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: "6px" }}
            >
              {status === "generating"
                ? <Loader size={14} style={{ animation: "spin 1s linear infinite" }} />
                : <Mic size={14} />}
              {status === "generating" ? "Generating…" : "Generate"}
            </button>
            <button
              className="btn-ghost"
              onClick={play}
              disabled={!lastAudioPath}
              style={{ display: "flex", alignItems: "center", gap: "6px", padding: "0 20px" }}
            >
              <Play size={14} />
              Play
            </button>
            <button
              className="btn-ghost"
              onClick={openOutputDir}
              title="Open output directory"
              style={{ display: "flex", alignItems: "center", gap: "6px", padding: "0 16px" }}
            >
              <FolderOpen size={14} />
            </button>
          </div>

          <div style={{
            fontFamily: "var(--font-mono)",
            fontSize: "12px",
            padding: "8px 10px",
            borderRadius: "4px",
            background: "var(--bg-2)",
            border: "1px solid var(--border)",
            color: status === "error" ? "var(--red)" : status === "ready" ? "var(--green)" : "var(--text-muted)",
          }}>
            {statusText()}
          </div>
        </div>

      </div>

      <audio ref={audioRef} style={{ display: "none" }} />
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
