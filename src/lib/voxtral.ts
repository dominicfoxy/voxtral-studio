import { invoke } from "@tauri-apps/api/core";
import type { Format } from "../store";

export interface SpeechParams {
  apiKey: string;
  input: string;
  voiceId: string;  // Mistral voice UUID
  format: Format;
  outputPath: string;
}

// Generate speech via the Mistral TTS API.
// Returns the path of the saved audio file.
export async function mistralSpeech(params: SpeechParams): Promise<string> {
  return invoke<string>("mistral_speech", {
    apiKey: params.apiKey,
    input: params.input,
    voiceId: params.voiceId,
    format: params.format,
    outputPath: params.outputPath,
  });
}

// Upload a WAV file to Mistral and create a server-side cloned voice.
// Returns the Mistral voice UUID.
export async function mistralCreateVoice(
  apiKey: string,
  name: string,
  audioPath: string,
): Promise<string> {
  return invoke<string>("mistral_create_voice", { apiKey, name, audioPath });
}

// Fetch all voices (built-in + custom) from the Mistral API.
// Returns a flat array; caller filters by userId to split built-in vs custom.
// Deduplicates by ID — the API returns the same voices on every page.
export async function mistralListVoices(apiKey: string): Promise<import("../store").MistralVoice[]> {
  const raw = await invoke<any[]>("mistral_list_voices", { apiKey });
  const seen = new Set<string>();
  const result: import("../store").MistralVoice[] = [];
  for (const v of raw) {
    if (seen.has(v.id)) continue;
    seen.add(v.id);
    result.push({
      id: v.id,
      name: v.name,
      slug: v.slug ?? null,
      userId: v.user_id ?? null,
      tags: v.tags ?? null,
      languages: v.languages ?? [],
    });
  }
  return result;
}

// Test the API key by hitting the voices list endpoint.
export async function mistralTestConnection(apiKey: string): Promise<void> {
  return invoke<void>("mistral_test_connection", { apiKey });
}
