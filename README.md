# Voxtral Studio

A desktop app for Mistral's Voxtral text-to-speech API. Clone voices from audio samples and generate speech — no server to run.

Built with Tauri 2 + React + TypeScript.

## Features

- **Voice cloning** — upload a WAV/MP3/FLAC reference clip (≤60s) to create a persistent cloned voice via the Mistral API
- **Text-to-speech** — generate speech in WAV, MP3, FLAC, or Opus format
- **Built-in voices** — browse and use Mistral's preset voices (Paul, Oliver, Marie, Jane — various emotions and accents)
- **Auto-save** — optionally save output to a chosen directory with timestamped filenames; otherwise saves to `/tmp`
- **Playback** — open generated audio in your system audio player, or browse the output folder directly

## Requirements

- A [Mistral API key](https://console.mistral.ai/) with access to the Voxtral TTS model (`voxtral-mini-tts-2603`)
- `ffmpeg` installed and on `$PATH` (used for audio conversion before upload)

## Setup

1. Clone the repo
2. Install JS dependencies: `npm install`
3. Run in dev mode: `npm run tauri dev`
4. Enter your Mistral API key in **Settings**

## Building

```
npm run tauri build
```

## Usage

### Generate tab
Select a voice from the left panel, type your text, choose an output format, and click **Generate** (or Ctrl+Enter). Use the **Play** button to open the result in your system audio player, or the folder icon to open the output directory.

### Voices tab
Upload an audio sample to clone a new voice. The clip is converted to the required format (24kHz mono WAV), uploaded to Mistral, and the resulting voice UUID is stored locally. Uploaded voices persist on Mistral's servers for 30 days.

### Settings tab
- **Mistral API key** — required for all features; stored locally, never sent anywhere except `api.mistral.ai`
- **Output directory** — where generated files are saved when auto-save is on
- **UI scale** — zoom the interface up or down
- **Theme** — built-in colour themes

## License

PolyForm Noncommercial License 1.0.0 — see [LICENSE](LICENSE).
