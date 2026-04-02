import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Trash2, FolderOpen, Mic2 } from "lucide-react";
import { useStore, type CustomVoice } from "../store";
import { mistralCreateVoice } from "../lib/voxtral";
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

function formatDuration(sec: number): string {
  return sec < 60 ? `${sec.toFixed(1)}s` : `${Math.floor(sec / 60)}m ${Math.round(sec % 60)}s`;
}

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

type AddStatus = "idle" | "converting" | "uploading" | "error";

export default function VoicesPage() {
  const { settings, setSettings, customVoices, addCustomVoice, removeCustomVoice } = useStore();

  const [sourcePath, setSourcePath] = useState("");
  const [name, setName] = useState("");
  const [transcript, setTranscript] = useState("");
  const [status, setStatus] = useState<AddStatus>("idle");
  const [errorMsg, setErrorMsg] = useState("");

  const pickFile = async () => {
    const path = await invoke<string | null>("pick_file");
    if (path) setSourcePath(path);
  };

  const addVoice = async () => {
    if (!sourcePath || !name.trim()) return;
    if (!settings.mistralApiKey) {
      setStatus("error");
      setErrorMsg("Mistral API key is not set — add it in Settings.");
      return;
    }

    setStatus("converting");
    setErrorMsg("");

    try {
      const id = `cv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;

      // Step 1: Convert to 24kHz mono WAV
      const [wavPath, durationSec] = await invoke<[string, number]>("convert_audio_for_voxtral", {
        sourcePath,
        voiceId: id,
      });

      if (durationSec < 1 || durationSec > 60) {
        setStatus("error");
        setErrorMsg(`Audio duration is ${formatDuration(durationSec)} — must be between 1 and 60 seconds.`);
        return;
      }

      // Step 2: Upload to Mistral and get a server-side voice ID
      setStatus("uploading");
      const mistralVoiceId = await mistralCreateVoice(settings.mistralApiKey, name.trim(), wavPath);

      const voice: CustomVoice = {
        id,
        name: name.trim(),
        mistralVoiceId,
        transcript: transcript.trim(),
        durationSec,
        createdAt: Date.now(),
      };
      addCustomVoice(voice);
      setSettings({ voice: mistralVoiceId }); // auto-select the new voice

      // Reset form
      setSourcePath("");
      setName("");
      setTranscript("");
      setStatus("idle");
    } catch (e) {
      setStatus("error");
      setErrorMsg(String(e));
    }
  };

  const canAdd = !!sourcePath && !!name.trim() && status !== "converting" && status !== "uploading";

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%" }}>
      <PageHeader title="Voices" subtitle="custom voice library" />

      <div style={{ flex: 1, overflowY: "auto", padding: "28px" }}>
        <div style={{ maxWidth: "680px" }}>

          {/* Voice list */}
          {customVoices.length === 0 ? (
            <div style={{
              padding: "32px",
              textAlign: "center",
              background: "var(--bg-2)",
              border: "1px solid var(--border)",
              borderRadius: "8px",
              marginBottom: "32px",
            }}>
              <Mic2 size={28} color="var(--text-muted)" strokeWidth={1.5} style={{ marginBottom: "10px" }} />
              <div style={{ fontFamily: "var(--font-display)", fontSize: "13px", color: "var(--text-muted)", fontWeight: 600 }}>
                No custom voices yet
              </div>
              <div style={{ fontFamily: "var(--font-body)", fontStyle: "italic", fontSize: "13px", color: "var(--text-muted)", marginTop: "4px" }}>
                Add a voice below — any audio clip between 1 and 60 seconds works.
              </div>
            </div>
          ) : (
            <div style={{ marginBottom: "32px", display: "flex", flexDirection: "column", gap: "8px" }}>
              {customVoices.map((v) => (
                <VoiceCard key={v.id} voice={v} onDelete={() => removeCustomVoice(v.id)} />
              ))}
            </div>
          )}

          {/* Section header */}
          <div style={{
            fontFamily: "var(--font-display)", fontSize: "14px", fontWeight: 700,
            color: "var(--text-primary)", marginBottom: "16px",
            paddingBottom: "8px", borderBottom: "1px solid var(--border)",
          }}>
            Add Voice
          </div>

          {/* File picker */}
          <div style={field}>
            <div style={label}>Audio File</div>
            <div style={{ fontFamily: "var(--font-body)", fontStyle: "italic", fontSize: "14px", color: "var(--text-secondary)", marginBottom: "6px" }}>
              Pick a clip of the voice you want to clone. wav, mp3, flac, m4a, and most other formats work. Max 60 seconds.
            </div>
            <div style={{ display: "flex", gap: "6px" }}>
              <input
                readOnly
                value={sourcePath}
                placeholder="No file selected"
                style={{ flex: 1, fontFamily: "var(--font-mono)", fontSize: "12px", cursor: "default" }}
              />
              <button className="btn-ghost" onClick={pickFile} style={{ flexShrink: 0, padding: "0 10px", display: "flex", alignItems: "center", gap: "5px" }}>
                <FolderOpen size={13} />
                Browse
              </button>
            </div>
          </div>

          {/* Name */}
          <div style={field}>
            <div style={label}>Name</div>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. My Voice"
              style={{ width: "100%", fontFamily: "var(--font-mono)", fontSize: "12px" }}
            />
          </div>

          {/* Notes */}
          <div style={field}>
            <div style={label}>Notes <span style={{ fontWeight: 400, textTransform: "none", letterSpacing: 0 }}>(optional)</span></div>
            <div style={{ fontFamily: "var(--font-body)", fontStyle: "italic", fontSize: "14px", color: "var(--text-secondary)", marginBottom: "6px" }}>
              Personal notes about this voice — what was said in the clip, style, etc.
            </div>
            <textarea
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="e.g. calm reading voice, recorded 2026-03-27"
              rows={2}
              style={{ width: "100%", fontFamily: "var(--font-mono)", fontSize: "12px", resize: "vertical" }}
            />
          </div>

          {/* Status / error */}
          {(status === "error" || status === "converting" || status === "uploading") && (
            <div style={{
              fontFamily: "var(--font-mono)",
              fontSize: "11px",
              padding: "8px 10px",
              borderRadius: "4px",
              marginBottom: "16px",
              background: status === "error" ? "var(--red-dim)" : "var(--bg-2)",
              border: `1px solid ${status === "error" ? "var(--red)" : "var(--border)"}`,
              color: status === "error" ? "var(--red-bright)" : "var(--text-muted)",
            }}>
              {status === "converting" && "Converting audio…"}
              {status === "uploading" && "Uploading to Mistral…"}
              {status === "error" && errorMsg}
            </div>
          )}

          {/* Add button */}
          <button
            className="btn-primary"
            onClick={addVoice}
            disabled={!canAdd}
            style={{ padding: "8px 20px" }}
          >
            {status === "converting" ? "Converting…" : status === "uploading" ? "Uploading…" : "Add Voice"}
          </button>

        </div>
      </div>
    </div>
  );
}

function VoiceCard({ voice, onDelete }: { voice: CustomVoice; onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false);

  return (
    <div style={{
      background: "var(--bg-2)",
      border: "1px solid var(--border)",
      borderRadius: "6px",
      padding: "12px 14px",
      display: "flex",
      alignItems: "center",
      gap: "12px",
    }}>
      <Mic2 size={14} color="var(--accent-dim)" strokeWidth={1.5} style={{ flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{
          fontFamily: "var(--font-display)", fontSize: "13px", fontWeight: 700,
          color: "var(--text-primary)", marginBottom: "2px",
        }}>
          {voice.name}
        </div>
        <div style={{ fontFamily: "var(--font-mono)", fontSize: "10px", color: "var(--text-muted)", display: "flex", gap: "12px" }}>
          <span>{formatDuration(voice.durationSec)}</span>
          <span>{formatDate(voice.createdAt)}</span>
          <span style={{ color: "var(--text-muted)", opacity: 0.6 }} title={voice.mistralVoiceId}>
            {voice.mistralVoiceId.slice(0, 8)}…
          </span>
          {voice.transcript && (
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "220px" }}>
              {voice.transcript}
            </span>
          )}
        </div>
      </div>
      {confirming ? (
        <div style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
          <button
            className="btn-danger"
            onClick={() => { onDelete(); setConfirming(false); }}
            style={{ padding: "4px 10px", fontSize: "11px" }}
          >
            Delete
          </button>
          <button
            className="btn-ghost"
            onClick={() => setConfirming(false)}
            style={{ padding: "4px 10px", fontSize: "11px" }}
          >
            Cancel
          </button>
        </div>
      ) : (
        <button
          className="btn-ghost"
          onClick={() => setConfirming(true)}
          style={{ padding: "5px 8px", flexShrink: 0 }}
          title="Delete voice"
        >
          <Trash2 size={13} color="var(--red-bright)" />
        </button>
      )}
    </div>
  );
}
