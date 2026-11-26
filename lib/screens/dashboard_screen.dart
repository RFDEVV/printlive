import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../providers/stream_provider.dart';

class DashboardScreen extends StatelessWidget {
  const DashboardScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('PrintLive Flutter'),
        actions: [
          IconButton(
            icon: const Icon(Icons.settings),
            onPressed: () => Navigator.pushNamed(context, '/stream-settings'),
          ),
        ],
      ),
      body: Row(
        children: [
          // Left Panel
          SizedBox(
            width: 250,
            child: Column(
              children: [
                _buildPanelSection('Scenes', [
                  _buildSceneItem('Main Scene', true),
                  _buildSceneItem('Gameplay', false),
                  _buildSceneItem('Intermission', false),
                ]),
                _buildPanelSection('Sources', [
                  _buildSourceItem('🎮', '3D Stage'),
                  _buildSourceItem('📷', 'Camera'),
                  _buildSourceItem('🖼️', 'Image Overlay'),
                  _buildSourceItem('📝', 'Text'),
                ]),
              ],
            ),
          ),
          // Center Panel
          Expanded(
            child: Column(
              children: [
                _buildPreviewHeader(context),
                Expanded(child: _buildPreviewArea(context)),
                _buildControlsBar(context),
              ],
            ),
          ),
          // Right Panel
          SizedBox(
            width: 250,
            child: Column(
              children: [
                _buildAudioMixer(context),
                _buildStreamStats(context),
                _buildConnectionStatus(context),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildPanelSection(String title, List<Widget> children) {
    return Padding(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(title, style: const TextStyle(fontWeight: FontWeight.bold, color: Colors.red)),
          const SizedBox(height: 8),
          ...children,
        ],
      ),
    );
  }

  Widget _buildSceneItem(String name, bool active) {
    return Container(
      margin: const EdgeInsets.only(bottom: 4),
      padding: const EdgeInsets.all(8),
      decoration: BoxDecoration(
        color: active ? Colors.red : Colors.grey[800],
        borderRadius: BorderRadius.circular(6),
      ),
      child: Text(name, style: TextStyle(color: active ? Colors.white : Colors.grey[300])),
    );
  }

  Widget _buildSourceItem(String icon, String name) {
    return Container(
      margin: const EdgeInsets.only(bottom: 4),
      padding: const EdgeInsets.all(8),
      decoration: BoxDecoration(
        color: Colors.grey[800],
        borderRadius: BorderRadius.circular(6),
      ),
      child: Row(
        children: [
          Text(icon),
          const SizedBox(width: 8),
          Text(name),
        ],
      ),
    );
  }

  Widget _buildPreviewHeader(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(12),
      color: Colors.grey[900],
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          const Text('Preview', style: TextStyle(fontWeight: FontWeight.bold)),
          Row(
            children: [
              TextButton(
                onPressed: () => Navigator.pushNamed(context, '/stream-settings'),
                child: const Text('Stream Settings'),
              ),
              TextButton(
                onPressed: () {},
                child: const Text('Audio'),
              ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildPreviewArea(BuildContext context) {
    final stream = context.watch<StreamProvider>();
    return Container(
      margin: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: Colors.black,
        borderRadius: BorderRadius.circular(8),
      ),
      child: Stack(
        children: [
          Center(
            child: Text(
              '3D Preview',
              style: TextStyle(color: Colors.grey[600]),
            ),
          ),
          Positioned(
            top: 12,
            right: 12,
            child: Container(
              padding: const EdgeInsets.all(8),
              decoration: BoxDecoration(
                color: Colors.black54,
                borderRadius: BorderRadius.circular(4),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text('FPS: ${stream.currentFps}', style: const TextStyle(color: Colors.green, fontSize: 12)),
                  Text('Bitrate: ${stream.currentBitrate}kbps', style: const TextStyle(fontSize: 12)),
                  Text('CPU: ${(stream.cpuUsage * 100).toInt()}%', style: const TextStyle(fontSize: 12)),
                ],
              ),
            ),
          ),
          if (stream.isStreaming)
            Positioned(
              top: 12,
              left: 12,
              child: Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: Colors.red,
                  borderRadius: BorderRadius.circular(4),
                ),
                child: const Row(
                  children: [
                    Icon(Icons.circle, size: 8, color: Colors.white),
                    SizedBox(width: 4),
                    Text('LIVE', style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.bold)),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildControlsBar(BuildContext context) {
    final stream = context.watch<StreamProvider>();
    return Container(
      padding: const EdgeInsets.all(12),
      color: Colors.grey[900],
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceEvenly,
        children: [
          ElevatedButton.icon(
            onPressed: () => stream.toggleStream(),
            icon: Icon(stream.isStreaming ? Icons.stop : Icons.play_arrow),
            label: Text(stream.isStreaming ? 'Stop Stream' : 'Start Stream'),
            style: ElevatedButton.styleFrom(
              backgroundColor: stream.isStreaming ? Colors.red : Colors.green,
            ),
          ),
          ElevatedButton.icon(
            onPressed: () {},
            icon: const Icon(Icons.videocam),
            label: const Text('Record'),
          ),
          ElevatedButton.icon(
            onPressed: () {},
            icon: const Icon(Icons.volume_up),
            label: const Text('Audio'),
          ),
        ],
      ),
    );
  }

  Widget _buildAudioMixer(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Audio Mixer', style: TextStyle(fontWeight: FontWeight.bold, color: Colors.red)),
          const SizedBox(height: 8),
          _buildVolumeSlider('Microphone', 0.8),
          _buildVolumeSlider('System Audio', 0.6),
          _buildVolumeSlider('Background Music', 0.5),
        ],
      ),
    );
  }

  Widget _buildVolumeSlider(String label, double value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(label, style: const TextStyle(fontSize: 12)),
              Text('${(value * 100).toInt()}%', style: const TextStyle(fontSize: 12)),
            ],
          ),
          Slider(
            value: value,
            onChanged: (v) {},
            activeColor: Colors.red,
          ),
        ],
      ),
    );
  }

  Widget _buildStreamStats(BuildContext context) {
    final stream = context.watch<StreamProvider>();
    return Padding(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Stream Stats', style: TextStyle(fontWeight: FontWeight.bold, color: Colors.red)),
          const SizedBox(height: 8),
          _buildStatRow('FPS', '${stream.currentFps}'),
          _buildStatRow('Bitrate', '${stream.currentBitrate} kbps'),
          _buildStatRow('Dropped', '${stream.droppedFrames}'),
          _buildStatRow('CPU', '${(stream.cpuUsage * 100).toInt()}%'),
        ],
      ),
    );
  }

  Widget _buildStatRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 4),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label, style: const TextStyle(fontSize: 12, color: Colors.grey)),
          Text(value, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.bold)),
        ],
      ),
    );
  }

  Widget _buildConnectionStatus(BuildContext context) {
    final stream = context.watch<StreamProvider>();
    return Padding(
      padding: const EdgeInsets.all(12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text('Connection', style: TextStyle(fontWeight: FontWeight.bold, color: Colors.red)),
          const SizedBox(height: 8),
          _buildStatRow('Status', stream.isStreaming ? 'Connected' : 'Disconnected'),
          _buildStatRow('Server', 'Not configured'),
          _buildStatRow('Protocol', 'RTMP'),
        ],
      ),
    );
  }
}