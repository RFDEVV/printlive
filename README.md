# PrintLive Native PC

Native Windows desktop application for TikTok LIVE streaming with OBS-quality features.

## 🎯 Features

- 🎮 **Native Windows .exe** (Tauri-based, not Electron)
- 📹 **Hardware Video Encoding** (NVENC/AMF/QuickSync via Rust)
- 📡 **RTMP Streaming** to any server
- 🎙️ **Audio Recording** with noise suppression
- 🎨 **Modern UI** with OBS-like dashboard
- ⚙️ **Full Settings** (bitrate, fps, resolution, codec)
- 🔄 **Auto Reconnect** on disconnect
- 📊 **Real-time Stats** (FPS, bitrate, CPU)
- 🎯 **3D Preview** with WebGL rendering

## 🚀 Build via GitHub Actions

1. Push to GitHub repository
2. GitHub Actions will automatically build Windows .exe
3. Download from Actions artifacts

## 🏗️ Technology Stack

| Layer | Technology |
|-------|-----------|
| **Frontend** | HTML/CSS/JS (WebGL for 3D) |
| **Backend** | Rust (Tauri v2) |
| **Encoding** | FFmpeg (hardware + software) |
| **Streaming** | RTMP client |
| **UI** | Modern dark theme (OBS-like) |

## 📋 Settings

| Setting | Options | Default |
|---------|---------|---------|
| Resolution | 480p, 720p, 1080p, 1440p | 720p |
| FPS | 30, 60 | 30 |
| Video Bitrate | 500-6000 kbps | 2500 kbps |
| Audio Bitrate | 64-320 kbps | 128 kbps |
| Encoder | Hardware/Software | Hardware |
| Video Codec | H.264, H.265 | H.264 |
| Quality | Low, Medium, High | Medium |

## 📱 Requirements

- Windows 10/11
- WebView2 (pre-installed on Windows 10/11)
- GPU with hardware encoding support (optional)

## 🔧 Development

```bash
# Install Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# Install Tauri CLI
cargo install tauri-cli

# Run in development
cargo tauri dev

# Build for production
cargo tauri build
```

## License

ISC License