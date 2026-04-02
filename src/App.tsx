import { useEffect, useState } from "react";
import { Mic, AudioLines, Settings, ChevronRight } from "lucide-react";
import { useStore } from "./store";
import { BUILT_IN_THEMES, applyTheme, resetTheme } from "./lib/themes";
import { mistralListVoices } from "./lib/voxtral";
import GeneratePage from "./pages/GeneratePage";
import VoicesPage from "./pages/VoicesPage";
import SettingsPage from "./pages/SettingsPage";

type Tab = "generate" | "voices" | "settings";

const NAV_ITEMS: { id: Tab; icon: React.ElementType; label: string; sub: string }[] = [
  { id: "generate", icon: Mic,        label: "Generate", sub: "text to speech" },
  { id: "voices",   icon: AudioLines, label: "Voices",   sub: "custom voice library" },
  { id: "settings", icon: Settings,   label: "Settings", sub: "api key & display" },
];

export default function App() {
  const [tab, setTab] = useState<Tab>("generate");
  const { settings, lastAudioPath, setBuiltInVoices, setUserApiVoices } = useStore();

  useEffect(() => {
    const t = BUILT_IN_THEMES.find((x) => x.id === settings.theme);
    if (t) { resetTheme(); applyTheme(t.vars); }
  }, [settings.theme]);

  useEffect(() => {
    document.documentElement.style.zoom = String(settings.uiScale);
  }, [settings.uiScale]);

  // Fetch all voices from Mistral whenever the API key changes (or on first load).
  useEffect(() => {
    if (!settings.mistralApiKey) { setBuiltInVoices([]); setUserApiVoices([]); return; }
    mistralListVoices(settings.mistralApiKey).then((all) => {
      setBuiltInVoices(all.filter((v) => v.userId === null));
      setUserApiVoices(all.filter((v) => v.userId !== null));
    }).catch(() => {});
  }, [settings.mistralApiKey]);

  return (
    <div style={{ display: "flex", height: "100vh", background: "var(--bg-0)", color: "var(--text-primary)" }}>

      {/* Sidebar */}
      <aside style={{
        width: "var(--sidebar-width)",
        flexShrink: 0,
        display: "flex",
        flexDirection: "column",
        background: "var(--bg-1)",
        borderRight: "1px solid var(--border)",
      }}>
        {/* Logo */}
        <div style={{ padding: "20px 16px 16px", borderBottom: "1px solid var(--border)" }}>
          <div style={{
            fontFamily: "var(--font-display)",
            fontSize: "18px",
            fontWeight: 800,
            color: "var(--accent-bright)",
            letterSpacing: "-0.02em",
            lineHeight: 1.2,
          }}>
            Voxtral<br />Studio
          </div>
          <div style={{
            fontFamily: "var(--font-mono)",
            fontSize: "10px",
            color: "var(--text-muted)",
            marginTop: "3px",
            letterSpacing: "0.08em",
          }}>
            TTS · MISTRAL API
          </div>
        </div>

        {/* Nav */}
        <nav style={{ flex: 1, padding: "10px 10px 0" }}>
          {NAV_ITEMS.map(({ id, icon: Icon, label, sub }) => {
            const active = tab === id;
            const isSettings = id === "settings";

            // Settings nav item: hardcoded blue escape hatch — always findable regardless of theme.
            const escapeHatchStyle = isSettings ? {
              background: active ? "rgba(29, 78, 216, 0.20)" : "rgba(29, 78, 216, 0.06)",
              borderLeft: active ? "2px solid #3b82f6" : "2px solid rgba(59, 130, 246, 0.3)",
            } : {
              background: active ? "var(--bg-3)" : "transparent",
              borderLeft: active ? "2px solid var(--accent)" : "2px solid transparent",
            };

            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "10px",
                  width: "100%",
                  padding: "8px 10px",
                  marginBottom: "2px",
                  borderRadius: "6px",
                  textAlign: "left",
                  border: "none",
                  cursor: "pointer",
                  transition: "all 0.12s",
                  ...escapeHatchStyle,
                }}
              >
                <Icon
                  size={15}
                  color={isSettings
                    ? (active ? "#3b82f6" : "rgba(59, 130, 246, 0.55)")
                    : (active ? "var(--accent-bright)" : "var(--text-muted)")
                  }
                  strokeWidth={active ? 2.5 : 1.5}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "5px" }}>
                    <div style={{
                      fontFamily: "var(--font-display)",
                      fontSize: "13px",
                      fontWeight: active ? 700 : 500,
                      color: isSettings
                        ? (active ? "#3b82f6" : "rgba(59, 130, 246, 0.55)")
                        : (active ? "var(--accent-bright)" : "var(--text-secondary)"),
                      letterSpacing: "0.01em",
                    }}>
                      {label}
                    </div>
                    {id === "voices" && (
                      <span style={{
                        fontFamily: "var(--font-mono)",
                        fontSize: "8px",
                        fontWeight: 700,
                        letterSpacing: "0.06em",
                        textTransform: "uppercase",
                        background: "var(--red-dim)",
                        color: "var(--red-bright)",
                        border: "1px solid var(--red)",
                        borderRadius: "3px",
                        padding: "1px 4px",
                      }}>
                        untested
                      </span>
                    )}
                  </div>
                  <div style={{
                    fontFamily: "var(--font-mono)",
                    fontSize: "10px",
                    color: "var(--text-muted)",
                    letterSpacing: "0.04em",
                  }}>
                    {sub}
                  </div>
                </div>
                {active && (
                  <ChevronRight
                    size={11}
                    color={isSettings ? "#3b82f6" : "var(--accent-dim)"}
                  />
                )}
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Content + Status bar */}
      <main style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column" }}>
        <div style={{ flex: 1, overflow: "hidden", display: "flex", flexDirection: "column" }}>
          {tab === "generate" && <GeneratePage />}
          {tab === "voices"   && <VoicesPage />}
          {tab === "settings" && <SettingsPage />}
        </div>

        {/* Status bar */}
        <div style={{
          height: "22px",
          flexShrink: 0,
          background: "var(--bg-1)",
          borderTop: "1px solid var(--border)",
          display: "flex",
          alignItems: "center",
          padding: "0 14px",
          gap: "16px",
          fontFamily: "var(--font-mono)",
          fontSize: "9px",
          color: "var(--text-muted)",
          letterSpacing: "0.04em",
        }}>
          <span style={{ color: settings.mistralApiKey ? "var(--green)" : "var(--text-muted)" }}>
            {settings.mistralApiKey ? "● api key set" : "○ no api key"}
          </span>
          {lastAudioPath && (
            <span style={{ marginLeft: "auto", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "400px" }}>
              {lastAudioPath}
            </span>
          )}
        </div>
      </main>
    </div>
  );
}
