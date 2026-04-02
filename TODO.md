# TODO

## Active

- [ ] **Test custom voice creation** — verify the full upload flow works end-to-end with the current API
- [ ] **Discord / strict-validator compatibility** — API returns 24kHz mono; Discord rejects these files as "empty" even though VLC plays them fine. ffmpeg resample to 48kHz stereo after generation didn't fix it — needs more investigation (check if it's sample rate, channel count, container, or something else entirely like missing metadata).
- [ ] **Delete voice from Mistral on remove** — the delete button only removes from local store; should also call `DELETE /audio/voices/{id}` to clean up the server-side voice
- [ ] **Generation history** — log of last N generations (text snippet, voice used, output path, timestamp); survives across sessions
- [ ] **Character/word count on textarea** — billed per character, useful to see at a glance

## Generate tab

- [ ] Batch mode — generate multiple lines from a textarea, one file per line, saved to output dir
- [ ] Waveform or progress indicator during generation (the Rust command blocks for the full TTS duration)
- [ ] Speed/pitch controls — check if the API supports them

## Voices tab

- [ ] **Voice retention warnings** — voices expire after 30 days; show an expiry warning on cards close to expiry, surface a Re-upload button to refresh the voice ID
- [ ] **Voice list sync** — on launch, reconcile local store with server-side voices (detect deleted/expired ones)
- [ ] Re-upload button for expired/deleted voices — re-runs the upload flow and updates `mistralVoiceId`

## Infrastructure

- [ ] Auto-update check against GitHub releases

## Done

- [x] **Voice preview** — speaker icon on each voice card; generates on demand using example text, cached to app cache dir; Generate All Previews button in Settings with progress counter
- [x] **In-app audio playback** — Play and preview buttons use fs plugin + Blob URL; no system player window
- [x] **Play button** — fixed via `openPath` then switched to in-app playback
- [x] **Open output folder button** — folder icon next to Play opens the output directory
- [x] **Voice pagination** — fixed offset-based pagination (`?offset=N`); now fetches all 31 built-in voices (Paul, Oliver, Marie, Jane)
- [x] **README** — rewritten to reflect Mistral API scope
- [x] **API key hygiene** — deleted throwaway Python scripts with hardcoded key; added `*.py` and audio extensions to `.gitignore`
- [x] **Switch to Mistral API** — replaced RunPod + vllm-omni with direct Mistral TTS API (`voxtral-mini-tts-2603`)
- [x] **Voice creation via API** — `POST /audio/voices` uploads reference audio, returns a persistent voice UUID
- [x] **Simplified Rust backend** — removed RunPod GraphQL, Jupyter, SSH tunnel commands
- [x] **Store migrations** — v9 through v11; dropped all RunPod-era settings
- [x] **3-tab app** — Generate / Voices / Settings
