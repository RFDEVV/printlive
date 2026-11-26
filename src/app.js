// PrintLive Native PC - Frontend Logic

// State
let isStreaming = false;
let streamSettings = {
    rtmpUrl: '',
    streamKey: '',
    resolution: '1280x720',
    fps: 30,
    videoBitrate: 2500,
    audioBitrate: 128,
    useHardwareEncoder: true,
    videoCodec: 'H.264',
    audioCodec: 'AAC',
    quality: 'medium',
    autoQuality: true,
    autoReconnect: true
};

// DOM Elements
const startStreamBtn = document.getElementById('startStreamBtn');
const streamSettingsModal = document.getElementById('streamSettingsModal');
const streamSettingsBtn = document.getElementById('streamSettingsBtn');

// Event Listeners
startStreamBtn.addEventListener('click', toggleStream);
streamSettingsBtn.addEventListener('click', () => openModal('streamSettingsModal'));

// Update slider values
document.getElementById('videoBitrate').addEventListener('input', (e) => {
    document.getElementById('videoBitrateValue').textContent = e.target.value;
});

document.getElementById('audioBitrate').addEventListener('input', (e) => {
    document.getElementById('audioBitrateValue').textContent = e.target.value;
});

// Functions
function toggleStream() {
    isStreaming = !isStreaming;
    
    if (isStreaming) {
        startStreamBtn.classList.add('streaming');
        startStreamBtn.innerHTML = '<span class="btn-icon">⏹</span> Stop Stream';
        document.getElementById('streamStatus').classList.add('live');
        document.getElementById('streamStatus').querySelector('span:last-child').textContent = 'LIVE';
        document.getElementById('connStatus').textContent = 'Connected';
        document.getElementById('connStatus').className = 'status-connected';
        
        // Simulate stats update
        startStatsUpdate();
    } else {
        startStreamBtn.classList.remove('streaming');
        startStreamBtn.innerHTML = '<span class="btn-icon">▶</span> Start Stream';
        document.getElementById('streamStatus').classList.remove('live');
        document.getElementById('streamStatus').querySelector('span:last-child').textContent = 'Not Streaming';
        document.getElementById('connStatus').textContent = 'Disconnected';
        document.getElementById('connStatus').className = 'status-disconnected';
        
        stopStatsUpdate();
    }
}

let statsInterval = null;

function startStatsUpdate() {
    statsInterval = setInterval(() => {
        const fps = Math.floor(Math.random() * 5) + 28;
        const bitrate = streamSettings.videoBitrate;
        const cpu = (Math.random() * 0.3 + 0.3).toFixed(2);
        const dropped = Math.floor(Math.random() * 3);
        
        document.getElementById('fpsValue').textContent = fps;
        document.getElementById('bitrateValue').textContent = bitrate;
        document.getElementById('cpuValue').textContent = Math.floor(cpu * 100);
        
        document.getElementById('statFps').textContent = fps;
        document.getElementById('statBitrate').textContent = bitrate + ' kbps';
        document.getElementById('statDropped').textContent = dropped;
        document.getElementById('statCpu').textContent = Math.floor(cpu * 100) + '%';
    }, 1000);
}

function stopStatsUpdate() {
    if (statsInterval) {
        clearInterval(statsInterval);
        statsInterval = null;
    }
}

function openModal(modalId) {
    document.getElementById(modalId).classList.add('active');
}

function closeModal(modalId) {
    document.getElementById(modalId).classList.remove('active');
}

function saveSettings() {
    streamSettings.rtmpUrl = document.getElementById('rtmpUrl').value;
    streamSettings.streamKey = document.getElementById('streamKey').value;
    streamSettings.resolution = document.getElementById('resolution').value;
    streamSettings.fps = parseInt(document.getElementById('fps').value);
    streamSettings.videoBitrate = parseInt(document.getElementById('videoBitrate').value);
    streamSettings.audioBitrate = parseInt(document.getElementById('audioBitrate').value);
    streamSettings.useHardwareEncoder = document.getElementById('useHardwareEncoder').checked;
    streamSettings.videoCodec = document.getElementById('videoCodec').value;
    streamSettings.audioCodec = document.getElementById('audioCodec').value;
    streamSettings.quality = document.getElementById('quality').value;
    streamSettings.autoQuality = document.getElementById('autoQuality').checked;
    streamSettings.autoReconnect = document.getElementById('autoReconnect').checked;
    
    console.log('Settings saved:', streamSettings);
    closeModal('streamSettingsModal');
    
    // Show success message
    alert('Settings saved successfully!');
}

function testConnection() {
    const rtmpUrl = document.getElementById('rtmpUrl').value;
    const streamKey = document.getElementById('streamKey').value;
    
    if (!rtmpUrl || !streamKey) {
        alert('Please enter RTMP URL and Stream Key');
        return;
    }
    
    // Simulate connection test
    alert('Testing connection to ' + rtmpUrl + '...');
    
    setTimeout(() => {
        alert('Connection test successful!');
    }, 2000);
}

// Load settings from localStorage
function loadSettings() {
    const saved = localStorage.getItem('printlive_settings');
    if (saved) {
        streamSettings = JSON.parse(saved);
        applySettings();
    }
}

function applySettings() {
    document.getElementById('rtmpUrl').value = streamSettings.rtmpUrl;
    document.getElementById('streamKey').value = streamSettings.streamKey;
    document.getElementById('resolution').value = streamSettings.resolution;
    document.getElementById('fps').value = streamSettings.fps;
    document.getElementById('videoBitrate').value = streamSettings.videoBitrate;
    document.getElementById('videoBitrateValue').textContent = streamSettings.videoBitrate;
    document.getElementById('audioBitrate').value = streamSettings.audioBitrate;
    document.getElementById('audioBitrateValue').textContent = streamSettings.audioBitrate;
    document.getElementById('useHardwareEncoder').checked = streamSettings.useHardwareEncoder;
    document.getElementById('videoCodec').value = streamSettings.videoCodec;
    document.getElementById('audioCodec').value = streamSettings.audioCodec;
    document.getElementById('quality').value = streamSettings.quality;
    document.getElementById('autoQuality').checked = streamSettings.autoQuality;
    document.getElementById('autoReconnect').checked = streamSettings.autoReconnect;
}

// Save settings to localStorage
function persistSettings() {
    localStorage.setItem('printlive_settings', JSON.stringify(streamSettings));
}

// Override saveSettings to also persist
const originalSaveSettings = saveSettings;
saveSettings = function() {
    originalSaveSettings();
    persistSettings();
};

// Initialize
loadSettings();

// Close modal on outside click
window.addEventListener('click', (e) => {
    if (e.target.classList.contains('modal')) {
        e.target.classList.remove('active');
    }
});

// Keyboard shortcuts
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        document.querySelectorAll('.modal.active').forEach(m => m.classList.remove('active'));
    }
});