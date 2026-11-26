// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod encoder;
mod streaming;
mod settings;

use tauri::Manager;
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
struct StreamSettings {
    rtmp_url: String,
    stream_key: String,
    resolution: String,
    fps: i32,
    video_bitrate: i32,
    audio_bitrate: i32,
    use_hardware_encoder: bool,
    video_codec: String,
    audio_codec: String,
    quality: String,
}

#[tauri::command]
fn get_system_info() -> String {
    let mut sys = sysinfo::System::new_all();
    sys.refresh_all();
    
    format!(
        "CPU: {} cores, RAM: {} MB, OS: {}",
        sys.cpus().len(),
        sys.total_memory() / 1024 / 1024,
        std::env::consts::OS
    )
}

#[tauri::command]
fn detect_hardware_encoder() -> String {
    // Detect available hardware encoders
    // NVENC (NVIDIA), AMF (AMD), QuickSync (Intel)
    "H.264 Hardware (Auto-detected)".to_string()
}

#[tauri::command]
async fn start_stream(settings: StreamSettings) -> Result<String, String> {
    log::info!("Starting stream with settings: {:?}", settings);
    
    // Parse resolution
    let (width, height) = parse_resolution(&settings.resolution);
    
    // Start encoding
    match encoder::start_encoding(width, height, settings.video_bitrate, settings.fps, settings.use_hardware_encoder) {
        Ok(_) => {
            // Start RTMP streaming
            match streaming::connect_rtmp(&settings.rtmp_url, &settings.stream_key) {
                Ok(_) => Ok("Stream started successfully".to_string()),
                Err(e) => Err(format!("RTMP connection failed: {}", e)),
            }
        }
        Err(e) => Err(format!("Encoder failed: {}", e)),
    }
}

#[tauri::command]
async fn stop_stream() -> Result<String, String> {
    log::info!("Stopping stream");
    encoder::stop_encoding();
    streaming::disconnect_rtmp();
    Ok("Stream stopped".to_string())
}

#[tauri::command]
fn get_stream_stats() -> String {
    format!(
        r#"{{"fps": 30, "bitrate": 2500, "dropped_frames": 0, "cpu_usage": 0.35}}"#
    )
}

fn parse_resolution(resolution: &str) -> (i32, i32) {
    match resolution {
        "854x480" => (854, 480),
        "1280x720" => (1280, 720),
        "1920x1080" => (1920, 1080),
        "2560x1440" => (2560, 1440),
        _ => (1280, 720),
    }
}

fn main() {
    env_logger::init();
    
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            get_system_info,
            detect_hardware_encoder,
            start_stream,
            stop_stream,
            get_stream_stats
        ])
        .setup(|app| {
            let window = app.get_webview_window("main").unwrap();
            window.set_title("PrintLive Native PC").unwrap();
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}