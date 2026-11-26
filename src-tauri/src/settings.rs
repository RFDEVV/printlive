use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct AppSettings {
    pub rtmp_url: String,
    pub stream_key: String,
    pub resolution: String,
    pub fps: i32,
    pub video_bitrate: i32,
    pub audio_bitrate: i32,
    pub use_hardware_encoder: bool,
    pub video_codec: String,
    pub audio_codec: String,
    pub quality: String,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            rtmp_url: String::new(),
            stream_key: String::new(),
            resolution: "1280x720".to_string(),
            fps: 30,
            video_bitrate: 2500,
            audio_bitrate: 128,
            use_hardware_encoder: true,
            video_codec: "H.264".to_string(),
            audio_codec: "AAC".to_string(),
            quality: "medium".to_string(),
        }
    }
}

pub fn load_settings() -> AppSettings {
    let path = get_settings_path();
    if path.exists() {
        if let Ok(content) = fs::read_to_string(&path) {
            if let Ok(settings) = serde_json::from_str(&content) {
                return settings;
            }
        }
    }
    AppSettings::default()
}

pub fn save_settings(settings: &AppSettings) -> Result<(), String> {
    let path = get_settings_path();
    let content = serde_json::to_string_pretty(settings)
        .map_err(|e| e.to_string())?;
    fs::write(&path, content).map_err(|e| e.to_string())?;
    Ok(())
}

fn get_settings_path() -> PathBuf {
    let mut path = std::env::current_dir().unwrap_or_default();
    path.push("printlive_settings.json");
    path
}