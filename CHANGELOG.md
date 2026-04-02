# Changelog

## 2026-04-02 — Preview generation on demand

- Replaced auto-generate checkbox with a "Generate All Previews" button in Settings
- Example text now uses local state and only commits to store on blur, preventing mid-type cache clears and spurious API calls
- Progress counter shown while generating (e.g. "3/31")
- Added "Clear Cache" button alongside the preview count
- Removed `preGenerate` from Settings; store bumped to v11

## 2026-04-02 — In-app audio playback

- Switched Play button and voice previews to play audio inside the app instead of opening the system player
- Uses fs plugin to read the file as bytes, creates a Blob URL, plays via a hidden `<audio>` element
- Added `fs:allow-read-file` capability scope for `$TEMP`, `$HOME`, and `/tmp`

## 2026-04-02 — Voice preview with caching

- Added preview button (speaker icon) to every voice card in the voice panel
- Previews are generated on demand using the example text from Settings, then cached to the app cache directory
- Cached previews show a brighter icon; clicking replays without hitting the API
- Added "Voice Preview" section to Settings: example text field and pre-generate toggle
- Pre-generate mode automatically generates previews for all voices in the background after load
- Changing example text clears the preview cache so stale clips are not replayed
- Store bumped to v10

## 2026-04-01 — Voice pagination fix, Play/folder buttons, API key hygiene

- Fixed voice list pagination: API uses `?offset=N` not `?page=N`; now fetches all 31 built-in voices (Paul, Oliver, Marie, Jane)
- Fixed Play button: `openPath` now works with correct capability scope (`$TEMP/**`, `$HOME/**`)
- Added folder icon button next to Play to open the output directory
- Deleted throwaway Python scripts (`voxtral_test.py`, `list_voices.py`, `delete_voice.py`) which contained hardcoded API key
- Added `*.py` and audio extensions to `.gitignore`
- Rewrote README to describe Voxtral Studio instead of Tauri template boilerplate

## 2026-04-01 — Play button fix + output directory button

- Fixed Play button: replaced broken `convertFileSrc`+`<audio>` approach with `openPath` from opener plugin (opens file in system default audio player)
- Added folder icon button next to Play to open the output directory in the system file manager
- Removed unused `audioRef` and hidden `<audio>` element from GeneratePage

## 2026-04-01 — Migrate to Mistral TTS API

- Replaced entire RunPod + vllm-omni backend with direct Mistral API (`voxtral-mini-tts-2603` at `api.mistral.ai/v1`)
- Voices are now server-side: `POST /audio/voices` uploads a reference clip (base64, max 60s), returns a persistent UUID used for all generation
- Speech generation calls `POST /audio/speech` and decodes the base64 `audio_data` response — no self-hosted server needed
- Removed `RunPodPage`, `lib/runpod.ts`, all Rust commands for RunPod GraphQL / Jupyter / SSH tunnel
- Added Rust commands: `mistral_speech`, `mistral_create_voice`, `mistral_test_connection`
- Store bumped to v9: dropped `serverUrl`, `runpodApiKey`, `jupyterToken`, `hfToken`, `quantization`, `maxModelLen`, `gpuId`, `cloudType`, `activePodId`, `podLogs`; added `mistralApiKey`; `CustomVoice` now stores `mistralVoiceId` instead of `filePath`
- App reduced to 3 tabs: Generate, Voices, Settings
- Built-in preset voice names (casual_male etc.) removed — all voices are user-uploaded clones
- VoicesPage upload flow: convert audio with ffmpeg → upload to Mistral → store voice UUID locally
- SettingsPage: Mistral API key field with show/hide toggle and live connection test button
- Status bar shows API key presence instead of server URL / pod ID
- Removed `tokio-tungstenite`, `futures-util`, `urlencoding` Cargo deps (no longer needed)

## [Unreleased]

### 2026-03-27 — Remove debug log line
- Removed `[debug] machine.publicIp | runtime.ports: ...` line that fired every tick

### 2026-03-27 — Fix SSH tunnel forward destination (localhost, not RunPod routing IP)
- `runtime.ports[].ip` (e.g. `100.65.28.195`) is RunPod's infrastructure routing IP — the address used to reach the container from outside RunPod's network. From inside the container (where the SSH session lives) that IP is not a local interface, so forwarding `-L 8888:100.65.28.195:8888` always got ECONNRESET.
- Port forward destination changed to `127.0.0.1`; Jupyter and vllm both bind `0.0.0.0`, so `127.0.0.1` is always correct from within the container.

### 2026-03-27 — Fix SSH tunnel "lost" false positive on forward failure
- Root cause: when SSH tunnel is up but Jupyter hasn't started yet, the SSH channel open fails (ECONNRESET/channel error), not ECONNREFUSED; we were treating both as "SSH dead"
- `jupyter_is_ready` now walks the full reqwest error source chain so ECONNREFUSED ("os error 111") is distinguishable from channel failures in the error string
- Frontend only resets the SSH tunnel state on confirmed ECONNREFUSED; all other failures (forward fail, HTTP errors) leave the tunnel intact and retry in place

### 2026-03-27 — Fix SSH tunnel try_wait false positive; extend poll timeout
- Fixed bug in `start_ssh_tunnel` poll loop: `and_then(|c| c.try_wait().ok())` collapsed `Ok(None)` (still running) and `Ok(Some(status))` (exited) into the same `Option`, making the function incorrectly report "SSH exited early (None)" on the very first iteration when SSH was alive and still authenticating
- Poll loop restructured with explicit `match` on `Option<Result<Option<ExitStatus>>>` — only returns error if process actually exited with a status
- Poll timeout extended from 20s (40 × 500ms) to 30s (60 × 500ms) — `ConnectTimeout=15` means SSH can spend 15s on the TCP handshake alone before reaching auth
- Frontend: if SSH tunnel is active but gets a TCP-level connection failure (`connection failed` prefix), resets SSH state and falls back to proxy URL — prevents looping forever against a dead tunnel

### 2026-03-27 — Fix SSH tunnel IPv6 connection failure
- Jupyter/vllm URLs now use `http://127.0.0.1:888x` (explicit IPv4) instead of `http://localhost:888x` when routing through the SSH tunnel
- Root cause: SSH `-L` binds to `127.0.0.1` (IPv4 loopback) only; `localhost` resolves to `::1` first on Linux, causing connection refused even though the tunnel was correctly established

### 2026-03-27 — Fix SSH refs leaking across pod launches
- `sshAttemptedRef` and `sshReadyRef` are now reset at the top of the polling `useEffect`, preventing a second pod launch from immediately using `localhost:8888` with the previous (dead) tunnel
- `stopSshTunnel()` is also called at the top of the effect to kill any lingering tunnel before starting fresh
- Fix TypeScript error: `SpeechParams.voice` type loosened from `Voice` union to `string` (matches the store's `settings.voice: string` used since custom voices were added)

### 2026-03-27 — SSH tunnel for direct pod connection
- On app mount, generates an Ed25519 keypair in app data dir (`runpod_id_ed25519`) if not present; private key set to 0600 permissions and never logged or returned
- Public key injected as `PUBLIC_KEY` env var at pod creation — RunPod images write this to `~/.ssh/authorized_keys` automatically
- Once SSH port appears in `runtime.ports` with a public IP, opens a tunnel forwarding ports 8888 and 8000 to localhost — all Jupyter/vllm traffic then goes over SSH, bypassing the HTTP proxy entirely
- Dedicated `runpod_known_hosts` file in app data dir; `StrictHostKeyChecking=accept-new` (rejects changed host keys); no agent forwarding; `-N` only (no remote command execution)
- Fallback: if `start_ssh_tunnel` fails, logs the reason and continues with the proxy URL
- `stop_ssh_tunnel` called on pod terminate, reset, and app close (`kill_on_drop` ensures cleanup even on crash)

### 2026-03-27 — Timestamps on log lines
- All app-generated log events now prefixed with `HH:MM:SS` — makes it easy to see how long each stage took
- Raw vllm.log content lines are left as-is (server already includes timestamps in its output)

### 2026-03-27 — Simplify Jupyter readiness check to match lora-studio
- `jupyter_is_ready` reverted to proven lora-studio approach: `GET /login`, accept `status < 500`
- Previous version (`GET /api/terminals`, require 200 + JSON body) was overly strict and diverged from the working implementation without clear benefit

### 2026-03-27 — Persist GPU and cloud type selection
- `gpuId` and `cloudType` moved from local component state to Zustand settings — survive tab switches and app restarts
- Store bumped to version 8 with migration (defaults: RTX 3090, COMMUNITY)

### 2026-03-27 — Fix Jupyter proxy 502 on secure cloud pods
- Port type is now chosen at launch based on cloud type: SECURE → `8888/tcp,8000/tcp,22/tcp` (direct IP, no proxy); COMMUNITY/ALL → `8888/http,8000/http,22/tcp` (proxy, only option for community cloud)
- RunPod HTTP ports always route through the proxy even on secure cloud, causing 502s during proxy warmup; TCP ports give a direct public IP:port on secure cloud, eliminating the delay
- `podJupyterUrl` / `podVllmUrl` already preferred direct IP when `isIpPublic` is true in `runtime.ports` — TCP ports now populate that correctly on secure cloud

### 2026-03-27 — Revert base image to devel variant
- `runtime` variant does not exist on Docker Hub for this tag — reverted to `runpod/pytorch:2.4.0-py3.11-cuda12.4.1-devel-ubuntu22.04`

### 2026-03-27 — Persist log across tab switches
- Pod log moved from local component state to Zustand store (`podLogs`) — survives navigating away and back
- `podLogs` is excluded from persistence (not saved to disk) so it resets on app restart

### 2026-03-27 — Diagnostic Jupyter readiness check
- `jupyter_is_ready` Rust command now returns `Result<(), String>` instead of `bool` — every failure path (connection error, timeout, non-200 HTTP, unexpected response body) surfaces a specific reason string instead of silently returning false
- Frontend logs the reason on every failed check: `Jupyter not ready (HTTP 503) → https://...` instead of the opaque "Jupyter starting…" loop
- Timeout increased from 8s to 10s

### 2026-03-27 — Validate API keys before pod launch
- RunPod API key is verified via a `myself { id }` query before any pod is created
- HuggingFace token (if set) is verified against the configured model's HF API endpoint — distinguishes invalid token (401) from missing model access/ungated license (403)
- Both failures surface a clear error message and abort launch before any money is spent

### 2026-03-27 — Remove log suppression for debugging
- Removed `-q` from both pip install commands — full output now goes to vllm.log so install errors are visible
- Log fetch 404 (log file not yet created) now logs a message instead of silently retrying

### 2026-03-27 — HuggingFace token support
- Added `hfToken` field to Settings (Server Launch section, password input) — passed as `HF_TOKEN` env var on pod creation; required for gated model download
- Warning shown above Launch button when token is not set
- Store bumped to version 6 with migration

### 2026-03-27 — "View Pods" button and Jupyter token in Settings
- RunPod page now has a "View Pods" button in the header that opens `runpod.io/console/pods` in the browser via `@tauri-apps/plugin-opener`
- Jupyter token moved from hardcoded `"voxtral"` to `settings.jupyterToken` (editable in Settings → Server Launch); token is also applied to the pod's `JUPYTER_TOKEN` env var at launch time
- Store bumped to version 5 with migration

### 2026-03-27 — Voices tab (custom voice library)
- New **Voices** page (sidebar between Generate and RunPod) — list, add, and delete custom voices
- Adding a voice: file picker (any audio format) → ffmpeg converts to 24kHz mono PCM WAV → stored in app data dir; duration validated to 1–30 seconds
- Voice cards show name, duration, creation date, and optional notes; inline delete confirmation
- **Generate page**: voice selector now has "Built-in" and "Custom" optgroups; selecting a custom voice calls the custom TTS path (`ref_audio` data URI) instead of the preset voice path
- API research confirmed: Voxtral uses `ref_audio: "data:audio/wav;base64,..."` (data URI), not `task_type`/`ref_text` (those are Qwen3-TTS-only fields)
- New Rust commands: `pick_file` (audio filter), `convert_audio_for_voxtral` (ffmpeg + ffprobe), `voxtral_speech_custom`
- Store bumped to version 4; migration adds `customVoices: []`; `voice` field loosened from union type to `string` to accommodate custom voice IDs

### 2026-03-27 — Quick wins: base image, nav failsafe, launch settings
- Base image switched from `devel` to `runtime` variant (`runpod/pytorch:2.4.0-py3.11-cuda12.4.1-runtime-ubuntu22.04`) — smaller image, faster pod start, sufficient for pip-installed vllm wheels
- Settings nav item escape hatch is now always visible regardless of theme: inactive state uses a dim blue bg (`rgba(29,78,216,0.06)`) + border (`rgba(59,130,246,0.3)`) instead of transparent/theme vars
- Added **Quantization** field to Settings (none / fp8 / awq) — passed as `--quantization` flag to `vllm serve` at launch
- Added **Max Model Length** field to Settings — passed as `--max-model-len` flag; leave blank for model default
- Store bumped to version 3 with migration for new fields

### 2026-03-27 — Fix Jupyter URL never found on community cloud pods
- `podJupyterUrl` and `podVllmUrl` no longer require the port to appear in `runtime.ports` — for community cloud pods that list is empty while the proxy initializes, so the URL was never returned and the app looped on "waiting for Jupyter port" forever
- Both functions now construct the proxy URL (`{podId}-{port}.proxy.runpod.net`) as soon as `runtime` is present; `jupyterIsReady()` is the actual gate, not the ports list
- Secure cloud pods with a public IP still use the direct address

### 2026-03-27 — Fix RunPod 404 loop and improve connection logging
- `jupyter_is_ready` now verifies the response body is valid JSON (starts with `[` or `{`), not just status 200 — prevents RunPod's proxy "loading" page from fooling the ready check and causing spurious terminal 404s
- Log poll no longer shows `[log fetch error] read failed (404)` every 3s — 404 on any log path is now a silent retry (file just doesn't exist yet); only non-404 errors are surfaced
- Terminal API retry loop is now bounded: after 6 consecutive 404s on terminal create the error is surfaced explicitly and polling stops instead of looping forever
- `terminalRetryRef` added to track consecutive terminal failures; reset on launch/reconnect/terminate
- Launch logs pod ID and cost immediately after creation (no longer clears to empty `[]`)
- All connection phase events (pod ID, Jupyter URL, vllm URL) now appear in the log terminal with full URLs
- Startup script no longer replaces the connection log — appends to it so the full trace is visible
- `resetToIdle` and `terminate` also reset `terminalRetryRef`

### 2026-03-26 — Fix RunPod tab locking on stale pod ID
- Polling tick now clears activePodId and resets to idle when getPod returns "not found" (stale persisted ID from a previous session) instead of looping silently forever with the settings panel locked out
- Tick also resets to idle on EXITED/TERMINATED pod status (pod terminated externally)

### 2026-03-26 — Switch Jupyter auth to token-based (eliminates XSRF)
- Pod template now sets `JUPYTER_TOKEN=voxtral` instead of `JUPYTER_PASSWORD` — when `JUPYTER_PASSWORD` is set, RunPod starts Jupyter with `--NotebookApp.token=''` which re-enables mandatory XSRF; `JUPYTER_TOKEN` keeps the token active and XSRF disabled
- All Rust Jupyter helpers replaced with `Authorization: token <token>` header auth; WebSocket URL includes `?token=<token>` query param — no cookie/XSRF dance needed at all (Jupyter Server 2.x skips XSRF when `token_authenticated` is true)
- Deleted `jupyter_client_login` (~80 lines of cookie/XSRF extraction) from Rust backend
- `jupyter_run_command` now returns collected terminal output (`Result<String>`) so startup errors are visible in the log terminal
- Startup script bash syntax error fixed: `nohup ... & && echo DONE` → `(nohup ... &) && echo DONE` (subshell returns exit 0, allowing `&&` chain)
- Log terminal now appends new lines only (tracks `lastLogLinesRef`) instead of replacing entire array on each poll — prevents error messages being wiped
- Phase transition events (pod starting, Jupyter starting, etc.) now appear in the log terminal via `logEvent()` helper with dedup
- Terminal API 404 on new pods now retries (resets `startupFiredRef`) instead of failing permanently
- Log file path corrected: notebook root is `/` on RunPod's PyTorch image so `/workspace/vllm.log` → API path `workspace/vllm.log`

### 2026-03-26 — Fix log terminal
- Log fetch errors now display in the log terminal instead of being swallowed by `catch {}`; the error text will show exactly what's failing (auth, 404, wrong path, etc.)
- Jupyter session cached in Tauri managed state (Mutex) so `jupyter_read_file` reuses the login cookie across polls instead of doing 2 HTTP round trips (GET + POST /login) on every 3-second fetch; re-authenticates automatically on 401/403

### 2026-03-26 — Fix premature "ready" state
- podVllmUrl/podJupyterUrl now require the port to be present in runtime.ports before returning a URL — previously the proxy URL was returned unconditionally once runtime existed, causing the vllm health check to fire before port 8000 was registered
- check_vllm_ready now requires 2xx (is_success) instead of any non-5xx — RunPod's proxy returns 404 for unregistered ports, which was falsely passing the old check and jumping straight to "ready"

### 2026-03-26 — Fix community cloud pod detection
- podJupyterUrl/podVllmUrl now fall back to RunPod's HTTP reverse proxy URL (https://{id}-{port}.proxy.runpod.net) when no direct public IP is found — community cloud pods don't get isIpPublic: true so the old code always returned null, leaving the app stuck on "waiting for Jupyter port"
- Pod "running" check now requires runtime to be present, not just desiredStatus === "RUNNING" (desiredStatus is set immediately on pod creation before the pod actually boots)

### 2026-03-26 — Fix startup script logging
- All pip install output and vllm serve stderr now redirect to vllm.log so the app log terminal shows installation errors; previously pip failures produced no visible output (vllm.log was never created) leaving the app stuck on "Waiting for output…"

### 2026-03-26 — Fix RunPod polling stall
- Restored Jupyter-first tick order: vllm check (8s timeout) was being called before Jupyter, causing every tick to block 8s even during pod startup; now vllm is only checked after Jupyter confirms up
- Null-safety fix in getPod: RunPod can return null for a pod still provisioning; now throws a proper error instead of a silent TypeError swallowed by the tick's catch

### 2026-03-26 — Style guide compliance pass
- Added `--red-bright` and `--blue-dim` CSS vars to index.css, themes DEFAULT_VARS, and all per-theme overrides
- `.btn-danger` and Terminate button now use `var(--red-bright)` instead of hardcoded `#d47070`
- Sidebar width switched from hardcoded `200px` to `var(--sidebar-width)` (220px)
- Active nav item label/icon now uses `var(--accent-bright)` per guide (was `var(--text-primary)`)
- Settings nav item gets hardcoded blue escape hatch (background, border, text, icon, chevron all hardcoded `#3b82f6`)
- Added persistent 22px status bar at bottom of main area (server URL, active pod ID, last audio path)
- GeneratePage padding corrected to 28px; textarea font override removed (now inherits `var(--font-mono)` from global)
- SettingsPage padding corrected to 28px; theme switcher replaced from `<select>` to button group (Colorblind Friendly button gets hardcoded blue escape hatch)
- index.html title fixed from Tauri boilerplate to "Voxtral Studio"

### 2026-03-26 — RunPod improvements
- Live GPU list: fetch all RunPod GPU types with ≥16GB VRAM on page load; show green/grey availability dots; sort available GPUs first; fallback to static list if no API key
- Default cloud type changed from SECURE to COMMUNITY; added ALL option
- Pod status card now shows uptime (runtime.uptimeInSeconds formatted as Xm/Xh Xm)
- "Detected Running Pods" section: on mount, scans for running voxtral-* pods via listPods and offers a Link button to reconnect without re-launching
- Reconnect fix: tick now checks vllm first before deciding to run startup script — prevents double-install when app restarts mid-session

### 2026-03-26 — RunPod tab redesign
- Replaced single-column layout with two-column layout: left config panel + right log terminal
- Added pipeline step bar (Create pod → Starting → Installing → Ready) matching lora-studio style
- GPU picker is now clickable cards instead of a `<select>` dropdown; shows live $/hr when API key is present
- Pod status card in right panel header: pulsing status dot, truncated pod ID, cost/hr, spinner, Terminate button
- Log terminal header: Terminal icon, "Auto-scroll" toggle, "Copy" button
- Ready banner and "Go to Generate" button live in left panel

### 2026-03-26 — Initial release
- Tauri 2 desktop app for Voxtral-4B-TTS-2603 inference
- **Generate tab**: textarea, voice selector (20 voices), format toggle (wav/mp3/flac/opus), Generate + Play buttons, Ctrl+Enter shortcut
- **RunPod tab**: API key, server URL (auto-populated from active pod), GPU picker, cloud type, Launch/Terminate pod, automated vllm-omni startup via Jupyter WebSocket, vllm.log polling, "Server is ready" marker
- **Settings tab**: model name, output directory + auto-save, theme selector
- All HTTP to localhost routed through Rust (Tauri webview restriction)
- Rust commands: `voxtral_speech`, `check_vllm_ready`, `runpod_graphql`, `pick_directory`, `jupyter_is_ready`, `jupyter_upload_file`, `jupyter_run_command`, `jupyter_read_file`
- Zustand store with persist (version 2): settings, `activePodId`, `lastAudioPath`
- CSS variable theme system (dark amber default) from lora-studio; fixed native `<select>` appearance
- `podVllmUrl()` / `podJupyterUrl()` helpers extract public ports from RunPod pod runtime
- Startup script installs vllm 0.18.0 + vllm-omni from GitHub, launches server on port 8000
- Server URL auto-clears to `http://localhost:8000` on pod terminate; "Override URL" checkbox escape hatch
