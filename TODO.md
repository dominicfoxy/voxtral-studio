# TODO

## Active

- [ ] **Discord / strict-validator compatibility** — API returns 24kHz mono; Discord rejects these files as "empty" even though VLC plays them fine. ffmpeg resample to 48kHz stereo after generation didn't fix it — needs more investigation (check if it's sample rate, channel count, container, or something else entirely like missing metadata).

- [ ] **Voice retention** — Mistral voices expire after 30 days (`retention_notice: 30`). Show an expiry warning on voice cards when they're close to expiring, and surface a "Re-upload" button to refresh the voice ID.
- [ ] **Voice list sync** — On app launch, optionally call `GET /audio/voices` and reconcile local store with server-side voices (detect deleted/expired ones).
- [ ] **Log verbosity audit** — nothing to do now (no more polling loop), but revisit if any periodic requests are added.

## Generate tab

- [ ] Batch mode — generate multiple lines from a textarea, one file per line, saved to output dir
- [ ] Waveform or progress indicator during generation (the Rust command blocks for the full TTS duration)
- [ ] Voice preview — short sample clip per voice so the user can audition without generating a full TTS

## Voices tab

- [ ] Show voice expiry date in voice cards (calculate from `createdAt + 30 days`)
- [ ] Re-upload button for expired/deleted voices — re-runs the upload flow and updates `mistralVoiceId`

## Settings tab

- [x] Mistral API key field with show/hide + Test button
- [x] Remove all RunPod / vllm / HuggingFace fields

## Infrastructure

- [ ] Auto-update check against GitHub releases

## Done

- [x] **Play button** — fixed: now uses `openPath` from opener plugin; added scope permissions for `$TEMP` and `$HOME`
- [x] **Open output folder button** — folder icon next to Play opens the output directory in the system file manager
- [x] **Voice pagination** — fixed offset-based pagination (`?offset=N`); now fetches all 31 built-in voices (Paul, Oliver, Marie, Jane)
- [x] **README** — rewritten to reflect Mistral API scope; removed Tauri template boilerplate
- [x] **API key hygiene** — deleted throwaway Python scripts with hardcoded key; added `*.py` and audio file extensions to `.gitignore`
- [x] **Switch to Mistral API** — replaced RunPod + vllm-omni with direct Mistral TTS API (`voxtral-mini-tts-2603`)
- [x] **Voice creation via API** — `POST /audio/voices` uploads reference audio, returns a persistent voice UUID
- [x] **Simplified Rust backend** — removed RunPod GraphQL, Jupyter, SSH tunnel commands; added `mistral_speech`, `mistral_create_voice`, `mistral_test_connection`
- [x] **Store v9 migration** — dropped all RunPod-era settings; new `mistralApiKey` field; `CustomVoice` now stores `mistralVoiceId`
- [x] **3-tab app** — removed RunPod tab; Generate / Voices / Settings
- [x] **Custom voices only** — built-in preset names (casual_male etc.) removed; all voices are user-uploaded clones
- [x] **Live GPU list and prices** (RunPod era, now removed)
- [x] **SSH tunnel for direct pod connection** (RunPod era, now removed)
- [x] **Token-based Jupyter auth** (RunPod era, now removed)
- [x] **Voices tab & custom voice library**
- [x] **Startup script with visible logging** (RunPod era, now removed)
