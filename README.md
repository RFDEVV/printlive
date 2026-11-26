# PrintLive Flutter

Native Windows desktop application for TikTok LIVE streaming, built with Flutter.

## 🎯 Features

- 🎮 **Native Windows .exe** (Flutter-based)
- 🎨 **Modern Material 3 UI** with dark theme
- 📡 **RTMP Streaming** settings (OBS-like)
- ⚙️ **Full Settings** (bitrate, fps, resolution, codec)
- 🔄 **Auto Reconnect** on disconnect
- 📊 **Real-time Stats** (FPS, bitrate, CPU)
- 🎯 **Cross-platform** (Windows, macOS, Linux, Web, Mobile)

## 🚀 Build via GitHub Actions

1. Push to GitHub repository
2. GitHub Actions will automatically build Windows .exe
3. Download from Actions artifacts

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
- Flutter SDK 3.24.0+

## 🔧 Development

```bash
# Install Flutter
# https://docs.flutter.dev/get-started/install

# Get dependencies
flutter pub get

# Run in development
flutter run -d windows

# Build for production
flutter build windows --release
```

## 🆚 Tauri vs Flutter

| Feature | Tauri | Flutter |
|---------|-------|---------|
| Binary Size | 2-5 MB | 10-20 MB |
| Hardware Encoding | Direct (Rust) | Via plugins |
| RTMP Streaming | Direct (Rust) | Via plugins |
| UI Components | Web-based | Native widgets |
| Hot Reload | No | Yes |
| Cross-platform | Windows, macOS, Linux | Windows, macOS, Linux, Web, Mobile |
| Learning Curve | Rust + Web | Dart |

**Recommendation:** Tauri is better for streaming apps (smaller, direct hardware access). Flutter is better for rapid development and cross-platform.

## License

ISC License