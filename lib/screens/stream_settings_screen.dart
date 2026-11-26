import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../providers/stream_provider.dart';

class StreamSettingsScreen extends StatefulWidget {
  const StreamSettingsScreen({super.key});

  @override
  State<StreamSettingsScreen> createState() => _StreamSettingsScreenState();
}

class _StreamSettingsScreenState extends State<StreamSettingsScreen> {
  late TextEditingController _rtmpUrlController;
  late TextEditingController _streamKeyController;

  @override
  void initState() {
    super.initState();
    final stream = context.read<StreamProvider>();
    _rtmpUrlController = TextEditingController(text: stream.rtmpUrl);
    _streamKeyController = TextEditingController(text: stream.streamKey);
  }

  @override
  void dispose() {
    _rtmpUrlController.dispose();
    _streamKeyController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final stream = context.watch<StreamProvider>();

    return Scaffold(
      appBar: AppBar(
        title: const Text('Stream Settings (OBS-like)'),
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            _buildSection('RTMP Connection', [
              _buildTextField('RTMP URL', _rtmpUrlController, 'rtmp://live.twitch.tv/app/'),
              _buildTextField('Stream Key', _streamKeyController, 'live_xxxxxxxx', obscure: true),
            ]),
            _buildSection('Video Settings', [
              _buildDropdown('Resolution', stream.resolution, ['854x480', '1280x720', '1920x1080', '2560x1440'],
                  (v) => stream.updateSetting('resolution', v)),
              _buildDropdown('Frame Rate (FPS)', stream.fps.toString(), ['30', '60'],
                  (v) => stream.updateSetting('fps', int.parse(v))),
              _buildSlider('Video Bitrate', stream.videoBitrate.toDouble(), 500, 6000,
                  (v) => stream.updateSetting('videoBitrate', v.toInt())),
              _buildDropdown('Video Codec', stream.videoCodec, ['H.264', 'H.265/HEVC'],
                  (v) => stream.updateSetting('videoCodec', v)),
            ]),
            _buildSection('Audio Settings', [
              _buildSlider('Audio Bitrate', stream.audioBitrate.toDouble(), 64, 320,
                  (v) => stream.updateSetting('audioBitrate', v.toInt())),
              _buildDropdown('Audio Codec', stream.audioCodec, ['AAC', 'MP3'],
                  (v) => stream.updateSetting('audioCodec', v)),
            ]),
            _buildSection('Encoder Settings', [
              _buildSwitch('Use Hardware Encoder', stream.useHardwareEncoder,
                  (v) => stream.updateSetting('useHardwareEncoder', v)),
              _buildDropdown('Quality Preset', stream.quality, ['low', 'medium', 'high'],
                  (v) => stream.updateSetting('quality', v)),
              _buildSwitch('Auto Quality Adjustment', stream.autoQuality,
                  (v) => stream.updateSetting('autoQuality', v)),
              _buildSwitch('Auto Reconnect', stream.autoReconnect,
                  (v) => stream.updateSetting('autoReconnect', v)),
            ]),
            const SizedBox(height: 24),
            Row(
              children: [
                Expanded(
                  child: ElevatedButton.icon(
                    onPressed: () async {
                      stream.rtmpUrl = _rtmpUrlController.text;
                      stream.streamKey = _streamKeyController.text;
                      await stream.saveSettings();
                      if (context.mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('Settings saved!')),
                        );
                      }
                    },
                    icon: const Icon(Icons.save),
                    label: const Text('Save Settings'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: OutlinedButton.icon(
                    onPressed: () {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(content: Text('Testing connection...')),
                      );
                    },
                    icon: const Icon(Icons.wifi),
                    label: const Text('Test Connection'),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 16),
            // Stream Info Card
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Stream Information', style: TextStyle(fontWeight: FontWeight.bold)),
                    const SizedBox(height: 8),
                    _buildInfoRow('Resolution', stream.resolution),
                    _buildInfoRow('Frame Rate', '${stream.fps} fps'),
                    _buildInfoRow('Video Bitrate', '${stream.videoBitrate} kbps'),
                    _buildInfoRow('Audio Bitrate', '${stream.audioBitrate} kbps'),
                    _buildInfoRow('Encoder', stream.useHardwareEncoder ? 'Hardware' : 'Software'),
                    _buildInfoRow('Video Codec', stream.videoCodec),
                    _buildInfoRow('Audio Codec', stream.audioCodec),
                    _buildInfoRow('Quality', stream.quality),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _buildSection(String title, List<Widget> children) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.symmetric(vertical: 8),
          child: Text(title, style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.red, fontSize: 16)),
        ),
        ...children,
        const SizedBox(height: 8),
      ],
    );
  }

  Widget _buildTextField(String label, TextEditingController controller, String hint, {bool obscure = false}) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextField(
        controller: controller,
        obscureText: obscure,
        decoration: InputDecoration(
          labelText: label,
          hintText: hint,
          border: const OutlineInputBorder(),
        ),
      ),
    );
  }

  Widget _buildDropdown(String label, String value, List<String> options, Function(String) onChanged) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: DropdownButtonFormField<String>(
        value: value,
        decoration: InputDecoration(
          labelText: label,
          border: const OutlineInputBorder(),
        ),
        items: options.map((o) => DropdownMenuItem(value: o, child: Text(o))).toList(),
        onChanged: (v) => onChanged(v!),
      ),
    );
  }

  Widget _buildSlider(String label, double value, double min, double max, Function(double) onChanged) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text('$label: ${value.toInt()}'),
          Slider(
            value: value,
            min: min,
            max: max,
            onChanged: onChanged,
            activeColor: Colors.red,
          ),
        ],
      ),
    );
  }

  Widget _buildSwitch(String label, bool value, Function(bool) onChanged) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: SwitchListTile(
        title: Text(label),
        value: value,
        onChanged: onChanged,
        activeColor: Colors.red,
      ),
    );
  }

  Widget _buildInfoRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: const TextStyle(color: Colors.grey)),
          Text(value, style: const TextStyle(fontWeight: FontWeight.bold)),
        ],
      ),
    );
  }
}