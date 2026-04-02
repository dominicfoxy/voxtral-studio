use std::fs;
use std::path::Path;
use base64::{Engine as _, engine::general_purpose};
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

const MISTRAL_BASE_URL: &str = "https://api.mistral.ai/v1";
const MISTRAL_MODEL: &str = "voxtral-mini-tts-2603";

// ── Mistral TTS ───────────────────────────────────────────────────────────────
// All HTTP to the Mistral API goes through Rust — Tauri webview blocks fetch()
// to external origins in some configurations, and this keeps the API key
// out of the webview entirely.

#[tauri::command]
async fn mistral_speech(
    api_key: String,
    input: String,
    voice_id: String,
    format: String,
    output_path: String,
) -> Result<String, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(120))
        .build()
        .map_err(|e| e.to_string())?;

    let body = serde_json::json!({
        "model": MISTRAL_MODEL,
        "input": input,
        "voice": voice_id,
        "response_format": format,
    });

    let res = client
        .post(format!("{}/audio/speech", MISTRAL_BASE_URL))
        .header("Authorization", format!("Bearer {}", api_key))
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Request failed: {}", e))?;

    if !res.status().is_success() {
        let status = res.status();
        let text = res.text().await.unwrap_or_default();
        return Err(format!("Mistral error {}: {}", status, text));
    }

    let json: serde_json::Value = res
        .json()
        .await
        .map_err(|e| format!("Failed to parse response: {}", e))?;

    let audio_b64 = json["audio_data"]
        .as_str()
        .ok_or("Response missing audio_data field")?;

    let bytes = general_purpose::STANDARD
        .decode(audio_b64)
        .map_err(|e| format!("Failed to decode audio: {}", e))?;

    if let Some(parent) = Path::new(&output_path).parent() {
        fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }

    fs::write(&output_path, &bytes).map_err(|e| format!("Failed to save audio: {}", e))?;

    Ok(output_path)
}

// ── Mistral voice creation ────────────────────────────────────────────────────
// Uploads a WAV file as base64 to create a server-side cloned voice.
// Returns the Mistral voice UUID for use in speech generation.

#[tauri::command]
async fn mistral_create_voice(
    api_key: String,
    name: String,
    audio_path: String,
) -> Result<String, String> {
    let audio_bytes = fs::read(&audio_path)
        .map_err(|e| format!("Failed to read audio file: {}", e))?;
    let audio_b64 = general_purpose::STANDARD.encode(&audio_bytes);

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(60))
        .build()
        .map_err(|e| e.to_string())?;

    let body = serde_json::json!({
        "name": name,
        "sample_audio": audio_b64,
    });

    let res = client
        .post(format!("{}/audio/voices", MISTRAL_BASE_URL))
        .header("Authorization", format!("Bearer {}", api_key))
        .json(&body)
        .send()
        .await
        .map_err(|e| format!("Request failed: {}", e))?;

    if !res.status().is_success() {
        let status = res.status();
        let text = res.text().await.unwrap_or_default();
        return Err(format!("Mistral error {}: {}", status, text));
    }

    let json: serde_json::Value = res
        .json()
        .await
        .map_err(|e| format!("Failed to parse response: {}", e))?;

    let voice_id = json["id"]
        .as_str()
        .ok_or("Response missing id field")?
        .to_string();

    Ok(voice_id)
}

// ── Mistral voice list ────────────────────────────────────────────────────────
// Fetches all pages of voices and returns them as a flat JSON array.
// Built-in voices have user_id: null; custom voices have user_id set.

#[tauri::command]
async fn mistral_list_voices(api_key: String) -> Result<serde_json::Value, String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;

    let mut all_items: Vec<serde_json::Value> = Vec::new();
    let page_size = 10u64;
    let mut offset = 0u64;

    loop {
        let res = client
            .get(format!("{}/audio/voices?offset={}", MISTRAL_BASE_URL, offset))
            .header("Authorization", format!("Bearer {}", api_key))
            .send()
            .await
            .map_err(|e| format!("Request failed: {}", e))?;

        if !res.status().is_success() {
            let status = res.status();
            let text = res.text().await.unwrap_or_default();
            return Err(format!("Mistral error {}: {}", status, text));
        }

        let json: serde_json::Value = res
            .json()
            .await
            .map_err(|e| format!("Failed to parse response: {}", e))?;

        let items = match json["items"].as_array() {
            Some(arr) => arr.clone(),
            None => break,
        };
        let fetched = items.len() as u64;
        all_items.extend(items);

        let total = json["total"].as_u64().unwrap_or(0);
        offset += page_size;
        if fetched < page_size || offset >= total {
            break;
        }
    }

    Ok(serde_json::Value::Array(all_items))
}

// ── Mistral connection test ───────────────────────────────────────────────────
// Lists voices to validate the API key. Returns () on success, error string on failure.

#[tauri::command]
async fn mistral_test_connection(api_key: String) -> Result<(), String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| e.to_string())?;

    let res = client
        .get(format!("{}/audio/voices", MISTRAL_BASE_URL))
        .header("Authorization", format!("Bearer {}", api_key))
        .send()
        .await
        .map_err(|e| format!("Request failed: {}", e))?;

    if res.status().is_success() {
        Ok(())
    } else {
        let status = res.status();
        let text = res.text().await.unwrap_or_default();
        Err(format!("{}: {}", status, text))
    }
}

// ── File pickers ──────────────────────────────────────────────────────────────

#[tauri::command]
async fn pick_directory(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel::<Option<String>>();
    app.dialog().file().pick_folder(move |folder| {
        let _ = tx.send(folder.map(|p| p.to_string()));
    });
    rx.await.map_err(|e: tokio::sync::oneshot::error::RecvError| e.to_string())
}

#[tauri::command]
async fn pick_file(app: tauri::AppHandle) -> Result<Option<String>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel::<Option<String>>();
    app.dialog()
        .file()
        .add_filter("Audio", &["wav", "mp3", "flac", "m4a", "ogg", "aac", "opus", "webm"])
        .pick_file(move |path| {
            let _ = tx.send(path.map(|p| p.to_string()));
        });
    rx.await.map_err(|e| e.to_string())
}

// ── Audio conversion ──────────────────────────────────────────────────────────
// Converts any audio file to 24kHz mono 16-bit PCM WAV (Mistral reference audio
// format) and returns (output_path, duration_seconds).

#[tauri::command]
async fn convert_audio_for_voxtral(
    app: tauri::AppHandle,
    source_path: String,
    voice_id: String,
) -> Result<(String, f64), String> {
    let voices_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| e.to_string())?
        .join("voices");
    fs::create_dir_all(&voices_dir)
        .map_err(|e| format!("Failed to create voices directory: {}", e))?;

    let out_path = voices_dir.join(format!("{}.wav", voice_id));
    let out_str = out_path.to_str().ok_or("Invalid output path")?.to_string();

    let ffmpeg_result = tokio::process::Command::new("ffmpeg")
        .args(["-i", &source_path, "-ar", "24000", "-ac", "1", "-c:a", "pcm_s16le", &out_str, "-y"])
        .output()
        .await
        .map_err(|e| {
            if e.kind() == std::io::ErrorKind::NotFound {
                "ffmpeg not found — please install ffmpeg and try again".to_string()
            } else {
                format!("ffmpeg error: {}", e)
            }
        })?;

    if !ffmpeg_result.status.success() {
        let stderr = String::from_utf8_lossy(&ffmpeg_result.stderr);
        return Err(format!("ffmpeg conversion failed: {}", stderr.trim()));
    }

    let probe_result = tokio::process::Command::new("ffprobe")
        .args([
            "-v", "error",
            "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
            &out_str,
        ])
        .output()
        .await
        .map_err(|e| format!("ffprobe error: {}", e))?;

    let duration: f64 = String::from_utf8_lossy(&probe_result.stdout)
        .trim()
        .parse()
        .unwrap_or(0.0);

    Ok((out_str, duration))
}

// ── App entry ─────────────────────────────────────────────────────────────────

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .invoke_handler(tauri::generate_handler![
            mistral_speech,
            mistral_create_voice,
            mistral_list_voices,
            mistral_test_connection,
            pick_directory,
            pick_file,
            convert_audio_for_voxtral,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
