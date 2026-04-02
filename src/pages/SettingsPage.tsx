import { invoke } from "@tauri-apps/api/core";
import { useState } from "react";
import { FolderOpen, Eye, EyeOff, Loader } from "lucide-react";
import { appCacheDir } from "@tauri-apps/api/path";
import { useStore } from "../store";
import { BUILT_IN_THEMES } from "../lib/themes";
import { mistralTestConnection, mistralSpeech } from "../lib/voxtral";
import PageHeader from "../components/PageHeader";

const label: React.CSSProperties = {
  fontFamily: "var(--font-display)",
  fontSize: "11px",
  fontWeight: 700,
  letterSpacing: "0.08em",
  textTransform: "uppercase" as const,
  color: "var(--text-muted)",
  marginBottom: "5px",
};

const field: React.CSSProperties = { marginBottom: "20px" };

type TestStatus = "idle" | "testing" | "ok" | "fail";

export default function SettingsPage() {
  const { settings, setSettings, builtInVoices, userApiVoices, customVoices, voicePreviewPaths, setVoicePreviewPath, clearVoicePreviewPaths } = useStore();
  const [localScale, setLocalScale] = useState(settings.uiScale ?? 1.0);
  const [localExampleText, setLocalExampleText] = useState(settings.exampleText);
  const [showApiKey, setShowApiKey] = useState(false);
  const [testStatus, setTestStatus] = useState<TestStatus>("idle");
  const [testError, setTestError] = useState("");
  const [previewGenStatus, setPreviewGenStatus] = useState<"idle" | "running" | "done">("idle");
  const [previewGenProgress, setPreviewGenProgress] = useState({ done: 0, total: 0 });

  const commitExampleText = () => {
    if (localExampleText !== settings.exampleText) {
      clearVoicePreviewPaths();
      setSettings({ exampleText: localExampleText });
    }
  };

  const generateAllPreviews = async () => {
    if (!settings.mistralApiKey || !settings.exampleText || previewGenStatus === "running") return;
    const allVoices = [
      ...builtInVoices.map((v) => v.id),
      ...userApiVoices.map((v) => v.id),
      ...customVoices.map((v) => v.mistralVoiceId),
    ];
    const uncached = allVoices.filter((id) => !voicePreviewPaths[id]);
    if (uncached.length === 0) { setPreviewGenStatus("done"); return; }
    setPreviewGenStatus("running");
    setPreviewGenProgress({ done: 0, total: uncached.length });
    const cacheDir = (await appCacheDir()).replace(/\/+$/, "");
    for (const voiceId of uncached) {
      try {
        const outPath = `${cacheDir}/previews/${voiceId}.wav`;
        const saved = await mistralSpeech({
          apiKey: settings.mistralApiKey,
          input: settings.exampleText,
          voiceId,
          format: "wav",
          outputPath: outPath,
        });
        setVoicePreviewPath(voiceId, saved);
      } catch {}
      setPreviewGenProgress((p) => ({ ...p, done: p.done + 1 }));
    }
    setPreviewGenStatus("done");
  };

  const pickDir = async () => {
    const dir = await invoke<string | null>("pick_directory");
    if (dir) setSettings({ outputDir: dir });
  };

  const testConnection = async () => {
    if (!settings.mistralApiKey) return;
    setTestStatus("testing");
    setTestError("");
    try {
      await mistralTestConnection(settings.mistralApiKey);
      setTestStatus("ok");
    } catch (e) {
      setTestStatus("fail");
      setTestError(String(e));
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <PageHeader title="Settings" subtitle="output & display" />

      <div style={{ flex: 1, overflowY: "auto", padding: "28px" }}>
        <div style={{ maxWidth: "680px" }}>

          {/* API */}
          <div style={{
            fontFamily: "var(--font-display)", fontSize: "14px", fontWeight: 700,
            color: "var(--text-primary)", marginBottom: "16px",
            paddingBottom: "8px", borderBottom: "1px solid var(--border)",
          }}>
            Mistral API
          </div>

          <div style={field}>
            <div style={label}>API Key</div>
            <div style={{ fontFamily: "var(--font-body)", fontStyle: "italic", fontSize: "14px", color: "var(--text-secondary)", marginBottom: "6px" }}>
              Your Mistral API key. Get one at <code style={{ fontFamily: "var(--font-mono)", fontSize: "12px" }}>console.mistral.ai</code>.
            </div>
            <div style={{ display: "flex", gap: "6px" }}>
              <input
                type={showApiKey ? "text" : "password"}
                value={settings.mistralApiKey}
                onChange={(e) => { setSettings({ mistralApiKey: e.target.value }); setTestStatus("idle"); }}
                placeholder="your-mistral-api-key"
                style={{ flex: 1, fontFamily: "var(--font-mono)", fontSize: "12px" }}
              />
              <button
                className="btn-ghost"
                onClick={() => setShowApiKey((v) => !v)}
                style={{ flexShrink: 0, padding: "0 10px" }}
                title={showApiKey ? "Hide key" : "Show key"}
              >
                {showApiKey ? <EyeOff size={13} /> : <Eye size={13} />}
              </button>
              <button
                className="btn-ghost"
                onClick={testConnection}
                disabled={!settings.mistralApiKey || testStatus === "testing"}
                style={{
                  flexShrink: 0,
                  padding: "0 12px",
                  fontSize: "11px",
                  color: testStatus === "ok" ? "var(--green)" : testStatus === "fail" ? "var(--red-bright)" : undefined,
                  borderColor: testStatus === "ok" ? "var(--green)" : testStatus === "fail" ? "var(--red)" : undefined,
                }}
              >
                {testStatus === "testing" ? "Testing…" : testStatus === "ok" ? "✓ Connected" : testStatus === "fail" ? "✗ Failed" : "Test"}
              </button>
            </div>
            {testStatus === "fail" && testError && (
              <div style={{ fontFamily: "var(--font-mono)", fontSize: "11px", color: "var(--red-bright)", marginTop: "6px" }}>
                {testError}
              </div>
            )}
          </div>

          {/* Output */}
          <div style={{ height: "1px", background: "var(--border)", marginBottom: "20px" }} />
          <div style={{
            fontFamily: "var(--font-display)", fontSize: "14px", fontWeight: 700,
            color: "var(--text-primary)", marginBottom: "16px",
            paddingBottom: "8px", borderBottom: "1px solid var(--border)",
          }}>
            Output
          </div>

          <div style={field}>
            <div style={label}>Output Directory</div>
            <div style={{ display: "flex", gap: "6px" }}>
              <input
                value={settings.outputDir}
                onChange={(e) => setSettings({ outputDir: e.target.value })}
                placeholder="/tmp/voxtral-studio (default)"
                style={{ flex: 1, fontFamily: "var(--font-mono)", fontSize: "12px" }}
              />
              <button className="btn-ghost" onClick={pickDir} style={{ flexShrink: 0, padding: "0 10px" }}>
                <FolderOpen size={13} />
              </button>
            </div>
            <label style={{
              display: "flex",
              alignItems: "center",
              gap: "6px",
              marginTop: "8px",
              fontFamily: "var(--font-body)",
              fontSize: "13px",
              color: "var(--text-secondary)",
              cursor: "pointer",
            }}>
              <input
                type="checkbox"
                checked={settings.autoSave}
                onChange={(e) => setSettings({ autoSave: e.target.checked })}
              />
              Auto-save each generation to output directory
            </label>
          </div>

          {/* Voice Preview */}
          <div style={{ height: "1px", background: "var(--border)", marginBottom: "20px" }} />
          <div style={{
            fontFamily: "var(--font-display)", fontSize: "14px", fontWeight: 700,
            color: "var(--text-primary)", marginBottom: "16px",
            paddingBottom: "8px", borderBottom: "1px solid var(--border)",
          }}>
            Voice Preview
          </div>

          <div style={field}>
            <div style={label}>Example Text</div>
            <div style={{ fontFamily: "var(--font-body)", fontStyle: "italic", fontSize: "14px", color: "var(--text-secondary)", marginBottom: "6px" }}>
              Text used when previewing voices. Saved on blur — changing it clears cached previews.
            </div>
            <textarea
              value={localExampleText}
              onChange={(e) => setLocalExampleText(e.target.value)}
              onBlur={commitExampleText}
              rows={3}
              style={{ width: "100%", fontFamily: "var(--font-mono)", fontSize: "12px", resize: "vertical" }}
            />
          </div>

          <div style={field}>
            <div style={label}>Cached Previews</div>
            <div style={{ fontFamily: "var(--font-body)", fontStyle: "italic", fontSize: "14px", color: "var(--text-secondary)", marginBottom: "8px" }}>
              {Object.keys(voicePreviewPaths).length} of {builtInVoices.length + userApiVoices.length + customVoices.length} voices cached.
            </div>
            <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
              <button
                className="btn-ghost"
                onClick={generateAllPreviews}
                disabled={!settings.mistralApiKey || previewGenStatus === "running"}
                style={{ display: "flex", alignItems: "center", gap: "6px", padding: "6px 14px" }}
              >
                {previewGenStatus === "running"
                  ? <><Loader size={12} style={{ animation: "spin 1s linear infinite" }} /> Generating… {previewGenProgress.done}/{previewGenProgress.total}</>
                  : previewGenStatus === "done" ? "✓ Done" : "Generate All Previews"}
              </button>
              {Object.keys(voicePreviewPaths).length > 0 && (
                <button
                  className="btn-ghost"
                  onClick={clearVoicePreviewPaths}
                  style={{ padding: "6px 14px", fontSize: "11px", color: "var(--text-muted)" }}
                >
                  Clear Cache
                </button>
              )}
            </div>
          </div>

          {/* Display */}
          <div style={{ height: "1px", background: "var(--border)", marginBottom: "20px" }} />
          <div style={{
            fontFamily: "var(--font-display)", fontSize: "14px", fontWeight: 700,
            color: "var(--text-primary)", marginBottom: "16px",
            paddingBottom: "8px", borderBottom: "1px solid var(--border)",
          }}>
            Display
          </div>

          <div style={field}>
            <div style={label}>UI Scale</div>
            <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
              <input
                type="range"
                min="0.7"
                max="1.5"
                step="0.05"
                value={localScale}
                onChange={(e) => setLocalScale(parseFloat(e.target.value))}
                onPointerUp={(e) => setSettings({ uiScale: parseFloat((e.target as HTMLInputElement).value) })}
                style={{ flex: 1, padding: 0, border: "none", background: "transparent", accentColor: "var(--accent)", cursor: "pointer" }}
              />
              <span style={{ fontFamily: "var(--font-mono)", fontSize: "13px", color: "var(--accent-bright)", width: "42px", textAlign: "right", flexShrink: 0 }}>
                {Math.round(localScale * 100)}%
              </span>
              <button
                className="btn-ghost"
                onClick={() => { setLocalScale(1.0); setSettings({ uiScale: 1.0 }); }}
                style={{ padding: "4px 10px", fontSize: "11px", flexShrink: 0 }}
              >
                Reset
              </button>
            </div>
          </div>

          <div style={field}>
            <div style={label}>Theme</div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "6px" }}>
              {BUILT_IN_THEMES.map((t) => {
                const active = settings.theme === t.id;
                const isColorblindFriendly = t.id === "colorblind";
                const escapeStyle = isColorblindFriendly ? {
                  background: active ? "rgba(29, 78, 216, 0.20)" : "transparent",
                  border: `1px solid ${active ? "#3b82f6" : "rgba(59, 130, 246, 0.4)"}`,
                  color: "#3b82f6",
                } : {
                  background: active ? "var(--accent-glow)" : "transparent",
                  border: `1px solid ${active ? "var(--accent-dim)" : "var(--border)"}`,
                  color: active ? "var(--accent-bright)" : "var(--text-secondary)",
                };
                return (
                  <button
                    key={t.id}
                    onClick={() => setSettings({ theme: t.id })}
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: "11px",
                      fontWeight: 600,
                      letterSpacing: "0.04em",
                      textTransform: "uppercase",
                      padding: "5px 10px",
                      borderRadius: "4px",
                      cursor: "pointer",
                      transition: "all 0.15s",
                      ...escapeStyle,
                    }}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

        </div>
      </div>
      <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
    </div>
  );
}
