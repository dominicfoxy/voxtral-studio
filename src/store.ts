import { create } from "zustand";
import { persist } from "zustand/middleware";

export type Format = "wav" | "mp3" | "flac" | "opus";

export interface CustomVoice {
  id: string;             // local ID (cv_timestamp_random)
  name: string;
  mistralVoiceId: string; // UUID from Mistral API — used for generation
  transcript: string;     // user notes, not sent to server
  durationSec: number;
  createdAt: number;
}

// Shape returned by GET /audio/voices.
// user_id: null  → Mistral built-in preset
// user_id: set   → user-uploaded custom voice
export interface MistralVoice {
  id: string;
  name: string;
  slug: string | null;
  userId: string | null;
  tags: string[] | null;
  languages: string[];
}

export interface Settings {
  mistralApiKey: string;
  voice: string;     // Mistral voice UUID (built-in or custom), or "" if none selected
  format: Format;
  outputDir: string;
  autoSave: boolean;
  theme: string;
  uiScale: number;
}

interface State {
  settings: Settings;
  lastAudioPath: string | null;
  customVoices: CustomVoice[];
  builtInVoices: MistralVoice[]; // userId === null, fetched from API, not persisted
  userApiVoices: MistralVoice[]; // userId !== null, fetched from API, not persisted
  setSettings: (patch: Partial<Settings>) => void;
  setLastAudioPath: (path: string | null) => void;
  addCustomVoice: (voice: CustomVoice) => void;
  removeCustomVoice: (id: string) => void;
  setBuiltInVoices: (voices: MistralVoice[]) => void;
  setUserApiVoices: (voices: MistralVoice[]) => void;
}

export const useStore = create<State>()(
  persist(
    (set) => ({
      settings: {
        mistralApiKey: "",
        voice: "",
        format: "wav",
        outputDir: "",
        autoSave: false,
        theme: "default",
        uiScale: 1.0,
      },
      lastAudioPath: null,
      customVoices: [],
      builtInVoices: [],
      userApiVoices: [],
      setSettings: (patch) =>
        set((s) => ({ settings: { ...s.settings, ...patch } })),
      setLastAudioPath: (path) => set({ lastAudioPath: path }),
      addCustomVoice: (voice) =>
        set((s) => ({ customVoices: [...s.customVoices, voice] })),
      removeCustomVoice: (id) =>
        set((s) => ({ customVoices: s.customVoices.filter((v) => v.id !== id) })),
      setBuiltInVoices: (voices) => set({ builtInVoices: voices }),
      setUserApiVoices: (voices) => set({ userApiVoices: voices }),
    }),
    {
      name: "voxtral-studio-state",
      version: 9,
      // builtInVoices is re-fetched on load — don't persist it
      partialize: ({ builtInVoices, setBuiltInVoices, userApiVoices, setUserApiVoices, ...rest }: State) => rest,
      migrate(persisted: any, fromVersion: number) {
        const s = persisted as State;
        if (fromVersion < 9) {
          s.settings = {
            mistralApiKey: "",
            voice: "",
            format: (s.settings as any).format ?? "wav",
            outputDir: (s.settings as any).outputDir ?? "",
            autoSave: (s.settings as any).autoSave ?? false,
            theme: (s.settings as any).theme ?? "default",
            uiScale: (s.settings as any).uiScale ?? 1.0,
          };
          s.customVoices = [];
        }
        return s;
      },
    }
  )
);
