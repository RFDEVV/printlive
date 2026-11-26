import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

class StreamProvider extends ChangeNotifier {
  // Stream settings
  String rtmpUrl = '';
  String streamKey = '';
  String resolution = '1280x720';
  int fps = 30;
  int videoBitrate = 2500;
  int audioBitrate = 128;
  bool useHardwareEncoder = true;
  String videoCodec = 'H.264';
  String audioCodec = 'AAC';
  String quality = 'medium';
  bool autoQuality = true;
  bool autoReconnect = true;

  // Stream state
  bool isStreaming = false;
  int currentFps = 0;
  int currentBitrate = 0;
  int droppedFrames = 0;
  double cpuUsage = 0.0;

  StreamProvider() {
    _loadSettings();
  }

  Future<void> _loadSettings() async {
    final prefs = await SharedPreferences.getInstance();
    rtmpUrl = prefs.getString('rtmp_url') ?? '';
    streamKey = prefs.getString('stream_key') ?? '';
    resolution = prefs.getString('resolution') ?? '1280x720';
    fps = prefs.getInt('fps') ?? 30;
    videoBitrate = prefs.getInt('video_bitrate') ?? 2500;
    audioBitrate = prefs.getInt('audio_bitrate') ?? 128;
    useHardwareEncoder = prefs.getBool('use_hardware_encoder') ?? true;
    videoCodec = prefs.getString('video_codec') ?? 'H.264';
    audioCodec = prefs.getString('audio_codec') ?? 'AAC';
    quality = prefs.getString('quality') ?? 'medium';
    autoQuality = prefs.getBool('auto_quality') ?? true;
    autoReconnect = prefs.getBool('auto_reconnect') ?? true;
    notifyListeners();
  }

  Future<void> saveSettings() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('rtmp_url', rtmpUrl);
    await prefs.setString('stream_key', streamKey);
    await prefs.setString('resolution', resolution);
    await prefs.setInt('fps', fps);
    await prefs.setInt('video_bitrate', videoBitrate);
    await prefs.setInt('audio_bitrate', audioBitrate);
    await prefs.setBool('use_hardware_encoder', useHardwareEncoder);
    await prefs.setString('video_codec', videoCodec);
    await prefs.setString('audio_codec', audioCodec);
    await prefs.setString('quality', quality);
    await prefs.setBool('auto_quality', autoQuality);
    await prefs.setBool('auto_reconnect', autoReconnect);
    notifyListeners();
  }

  void toggleStream() {
    isStreaming = !isStreaming;
    if (isStreaming) {
      _startStatsUpdate();
    } else {
      _stopStatsUpdate();
    }
    notifyListeners();
  }

  void _startStatsUpdate() {
    // Simulate stats update
    Future.doWhile(() async {
      if (!isStreaming) return false;
      await Future.delayed(const Duration(seconds: 1));
      currentFps = 28 + (DateTime.now().millisecond % 5);
      currentBitrate = videoBitrate;
      cpuUsage = 0.3 + (DateTime.now().millisecond % 30) / 100.0;
      droppedFrames = DateTime.now().millisecond % 3;
      notifyListeners();
      return isStreaming;
    });
  }

  void _stopStatsUpdate() {
    currentFps = 0;
    currentBitrate = 0;
    cpuUsage = 0.0;
    droppedFrames = 0;
    notifyListeners();
  }

  void updateSetting(String key, dynamic value) {
    switch (key) {
      case 'rtmpUrl':
        rtmpUrl = value;
        break;
      case 'streamKey':
        streamKey = value;
        break;
      case 'resolution':
        resolution = value;
        break;
      case 'fps':
        fps = value;
        break;
      case 'videoBitrate':
        videoBitrate = value;
        break;
      case 'audioBitrate':
        audioBitrate = value;
        break;
      case 'useHardwareEncoder':
        useHardwareEncoder = value;
        break;
      case 'videoCodec':
        videoCodec = value;
        break;
      case 'audioCodec':
        audioCodec = value;
        break;
      case 'quality':
        quality = value;
        break;
      case 'autoQuality':
        autoQuality = value;
        break;
      case 'autoReconnect':
        autoReconnect = value;
        break;
    }
    notifyListeners();
  }
}