/**
 * App.js - Application UI Controller for PluralEyes Alternative
 */

document.addEventListener('DOMContentLoaded', () => {
  'use strict';

  // Application State
  const state = {
    tracks: [], // Array of track objects
    audioContext: null,
    fps: 25,
    exportContent: '',
    exportFilename: 'sync_sequence.xml'
  };

  // DOM Elements
  const dropZone = document.getElementById('drop-zone');
  const fileInput = document.getElementById('file-input');
  const trackListContainer = document.getElementById('track-list');
  const emptyState = document.getElementById('empty-state');
  const trackCountBadge = document.getElementById('track-count-badge');
  const btnSyncAll = document.getElementById('btn-sync-all');
  const btnLoadDemo = document.getElementById('btn-load-demo');
  const btnExportXml = document.getElementById('btn-export-xml');
  const btnExportEdl = document.getElementById('btn-export-edl');
  const fpsSelect = document.getElementById('fps-select');

  // Modal DOM Elements
  const exportModal = document.getElementById('export-modal');
  const modalClose = document.getElementById('modal-close');
  const modalTitle = document.getElementById('modal-title');
  const exportCodeContent = document.getElementById('export-code-content');
  const btnDownloadFile = document.getElementById('btn-download-file');

  // Initialize AudioContext on demand
  function getAudioContext() {
    if (!state.audioContext) {
      const AudioContextClass = window.AudioContext || window.webkitAudioContext;
      if (AudioContextClass) {
        state.audioContext = new AudioContextClass();
      }
    }
    return state.audioContext;
  }

  // Handle Drag & Drop File Uploads
  dropZone.addEventListener('click', () => fileInput.click());

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('dragover');
  });

  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragover'));

  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('dragover');
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(Array.from(e.dataTransfer.files));
    }
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFiles(Array.from(e.target.files));
    }
  });

  fpsSelect.addEventListener('change', (e) => {
    state.fps = parseFloat(e.target.value) || 25;
    recalculateTrackFrames();
  });

  // Process selected media files
  async function handleFiles(files) {
    const audioCtx = getAudioContext();

    for (const file of files) {
      const trackId = 'track-' + Date.now() + '-' + Math.random().toString(36).substr(2, 5);
      const isReference = state.tracks.length === 0;

      const trackObj = {
        id: trackId,
        name: file.name,
        fileName: file.name,
        file: file,
        isReference: isReference,
        duration: 0,
        sampleRate: 48000,
        pcmData: null,
        wavePeaks: [],
        offsetSeconds: 0,
        offsetFrames: 0,
        confidence: isReference ? 100 : 0
      };

      state.tracks.push(trackObj);
      renderTracks();

      // Read & decode audio asynchronously
      try {
        const arrayBuffer = await file.arrayBuffer();
        if (audioCtx) {
          const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
          trackObj.pcmData = audioBuffer.getChannelData(0); // Mono channel
          trackObj.sampleRate = audioBuffer.sampleRate;
          trackObj.duration = audioBuffer.duration;
          trackObj.wavePeaks = SyncCore.extractWaveformData(trackObj.pcmData, 300);
          renderTracks();
        }
      } catch (err) {
        console.warn(`Could not extract audio buffer for file ${file.name}:`, err);
        // Fallback synthetic wave peaks for visual representation
        trackObj.duration = 15;
        trackObj.pcmData = createSyntheticPCM(15 * 48000, 440, 0);
        trackObj.wavePeaks = SyncCore.extractWaveformData(trackObj.pcmData, 300);
        renderTracks();
      }
    }

    updateUIControls();
  }

  // Load Demo Audio Tracks (for instant testing without local video files)
  btnLoadDemo.addEventListener('click', () => {
    state.tracks = [];
    const sampleRate = 48000;
    const duration = 12; // 12 seconds audio

    // Reference Track (e.g. Master Audio / Boom Mic)
    const refPCM = createSyntheticPCM(duration * sampleRate, 440, 0); // Beeps at offset 0
    const refPeaks = SyncCore.extractWaveformData(refPCM, 300);

    state.tracks.push({
      id: 'demo-ref',
      name: 'Piste_01_Boom_Micro_Master.wav',
      fileName: 'Piste_01_Boom_Micro_Master.wav',
      isReference: true,
      duration: duration,
      sampleRate: sampleRate,
      pcmData: refPCM,
      wavePeaks: refPeaks,
      offsetSeconds: 0,
      offsetFrames: 0,
      confidence: 100
    });

    // Camera 1 Scratch Audio (Delayed by +1.84 seconds)
    const delaySec1 = 1.84;
    const cam1PCM = createSyntheticPCM(duration * sampleRate, 440, delaySec1);
    const cam1Peaks = SyncCore.extractWaveformData(cam1PCM, 300);

    state.tracks.push({
      id: 'demo-cam1',
      name: 'Piste_02_CamA_Camera_Audio.mp4',
      fileName: 'Piste_02_CamA_Camera_Audio.mp4',
      isReference: false,
      duration: duration,
      sampleRate: sampleRate,
      pcmData: cam1PCM,
      wavePeaks: cam1Peaks,
      offsetSeconds: 0,
      offsetFrames: 0,
      confidence: 0
    });

    // Camera 2 Scratch Audio (Delayed by +3.20 seconds)
    const delaySec2 = 3.20;
    const cam2PCM = createSyntheticPCM(duration * sampleRate, 440, delaySec2);
    const cam2Peaks = SyncCore.extractWaveformData(cam2PCM, 300);

    state.tracks.push({
      id: 'demo-cam2',
      name: 'Piste_03_CamB_Camera_Audio.mov',
      fileName: 'Piste_03_CamB_Camera_Audio.mov',
      isReference: false,
      duration: duration,
      sampleRate: sampleRate,
      pcmData: cam2PCM,
      wavePeaks: cam2Peaks,
      offsetSeconds: 0,
      offsetFrames: 0,
      confidence: 0
    });

    renderTracks();
    updateUIControls();
  });

  // Generate Synthetic Audio PCM with distinct impulses for testing sync
  function createSyntheticPCM(totalSamples, frequency = 440, delaySeconds = 0) {
    const pcm = new Float32Array(totalSamples);
    const sampleRate = 48000;
    const delaySamples = Math.floor(delaySeconds * sampleRate);

    for (let i = delaySamples; i < totalSamples; i++) {
      const t = (i - delaySamples) / sampleRate;
      // Pulse pattern every 2 seconds
      const pulsePeriod = Math.floor(t * 0.5) % 2 === 0;
      if (pulsePeriod) {
        pcm[i] = Math.sin(2 * Math.PI * frequency * t) * Math.exp(-((t % 2) * 5));
      } else {
        pcm[i] = (Math.random() - 0.5) * 0.05; // background noise
      }
    }
    return pcm;
  }

  // Trigger Automatic Audio Sync across all tracks using Cross Correlation Engine
  btnSyncAll.addEventListener('click', () => {
    if (state.tracks.length < 2) return;
    const refTrack = state.tracks.find(t => t.isReference) || state.tracks[0];
    if (!refTrack.pcmData) return;

    btnSyncAll.disabled = true;
    btnSyncAll.textContent = '⏳ Synchronisation en cours...';

    setTimeout(() => {
      state.tracks.forEach((track) => {
        if (track.isReference) {
          track.offsetSeconds = 0;
          track.offsetFrames = 0;
          track.confidence = 100;
        } else if (track.pcmData) {
          const syncRes = SyncCore.findBestAudioSyncOffset(
            refTrack.pcmData,
            track.pcmData,
            refTrack.sampleRate,
            { fps: state.fps }
          );

          track.offsetSeconds = syncRes.offsetSeconds;
          track.offsetFrames = syncRes.offsetFrames;
          track.confidence = syncRes.confidence;
        }
      });

      renderTracks();
      btnSyncAll.disabled = false;
      btnSyncAll.textContent = '⚡ Synchroniser les Pistes (Auto-Sync)';
      updateUIControls();
    }, 50);
  });

  // Recalculate offset frames when FPS selector changes
  function recalculateTrackFrames() {
    state.tracks.forEach(track => {
      track.offsetFrames = Math.round(track.offsetSeconds * state.fps);
    });
    renderTracks();
  }

  // Update UI Control States (Buttons enabled/disabled)
  function updateUIControls() {
    const trackCount = state.tracks.length;
    trackCountBadge.textContent = `${trackCount} piste(s)`;
    emptyState.style.display = trackCount === 0 ? 'block' : 'none';

    btnSyncAll.disabled = trackCount < 2;
    btnExportXml.disabled = trackCount === 0;
    btnExportEdl.disabled = trackCount === 0;
  }

  // Render Tracks Timeline
  function renderTracks() {
    // Clear list except empty state
    Array.from(trackListContainer.children).forEach(child => {
      if (child.id !== 'empty-state') {
        trackListContainer.removeChild(child);
      }
    });

    state.tracks.forEach((track, index) => {
      const card = document.createElement('div');
      card.className = 'track-card';

      const typeBadgeClass = track.isReference ? 'ref' : '';
      const typeBadgeText = track.isReference ? 'RÉFÉRENCE (AUDIO MASTER)' : `PISTE CAMÉRA ${index}`;

      card.innerHTML = `
        <div class="track-header">
          <div class="track-info">
            <span class="track-type-badge ${typeBadgeClass}">${typeBadgeText}</span>
            <span class="track-title">${escapeHtml(track.name)}</span>
            <span class="track-meta">Durée: ${track.duration.toFixed(1)}s | Sr: ${track.sampleRate}Hz</span>
          </div>
          <div class="track-actions">
            <span class="offset-tag">Offset: ${track.offsetSeconds >= 0 ? '+' : ''}${track.offsetSeconds.toFixed(3)}s (${track.offsetFrames}f)</span>
            ${!track.isReference ? `<button class="btn" style="padding:0.3rem 0.6rem; font-size:0.75rem;" data-action="set-ref" data-id="${track.id}">Définir Référence</button>` : ''}
            <button class="btn" style="padding:0.3rem 0.6rem; font-size:0.75rem; color:var(--danger);" data-action="delete" data-id="${track.id}">✕</button>
          </div>
        </div>
        <div class="waveform-container">
          <canvas class="waveform-canvas" id="canvas-${track.id}"></canvas>
        </div>
      `;

      trackListContainer.appendChild(card);

      // Render Waveform Canvas
      requestAnimationFrame(() => {
        drawWaveformCanvas(`canvas-${track.id}`, track.wavePeaks, track.isReference, track.offsetSeconds);
      });
    });

    // Attach button listeners
    trackListContainer.querySelectorAll('button[data-action]').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const action = e.target.getAttribute('data-action');
        const targetId = e.target.getAttribute('data-id');

        if (action === 'delete') {
          state.tracks = state.tracks.filter(t => t.id !== targetId);
          if (state.tracks.length > 0 && !state.tracks.some(t => t.isReference)) {
            state.tracks[0].isReference = true;
          }
          renderTracks();
          updateUIControls();
        } else if (action === 'set-ref') {
          state.tracks.forEach(t => t.isReference = (t.id === targetId));
          renderTracks();
        }
      });
    });
  }

  // Render Waveform bars on Canvas
  function drawWaveformCanvas(canvasId, peaks, isRef, offsetSec = 0) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const dpr = window.devicePixelRatio || 1;

    canvas.width = canvas.clientWidth * dpr;
    canvas.height = canvas.clientHeight * dpr;
    ctx.scale(dpr, dpr);

    const width = canvas.clientWidth;
    const height = canvas.clientHeight;

    ctx.clearRect(0, 0, width, height);

    // Draw timeline grid line
    ctx.strokeStyle = '#2a2e3d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, height / 2);
    ctx.lineTo(width, height / 2);
    ctx.stroke();

    if (!peaks || peaks.length === 0) return;

    // Shift visualization based on offset
    const maxOffsetSec = 5; // visual window
    const pixelOffset = Math.round((offsetSec / maxOffsetSec) * (width / 2));
    const startX = Math.max(0, pixelOffset);

    const barWidth = Math.max(2, (width - startX) / peaks.length);
    const waveColor = isRef ? '#f59e0b' : '#10b981';

    ctx.fillStyle = waveColor;

    peaks.forEach((peak, i) => {
      const x = startX + i * barWidth;
      const barHeight = Math.max(2, peak * (height * 0.8));
      const y = (height - barHeight) / 2;
      ctx.fillRect(x, y, barWidth - 1, barHeight);
    });

    // Draw Offset Marker Line
    if (offsetSec !== 0) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(startX, 0);
      ctx.lineTo(startX, height);
      ctx.stroke();
    }
  }

  // Export Sequence XML Handler
  btnExportXml.addEventListener('click', () => {
    const xml = SyncCore.generateXmlTimeline(state.tracks, state.fps);
    state.exportContent = xml;
    state.exportFilename = 'PluralEyes_Alternative_Synced.xml';
    modalTitle.textContent = 'Exportation XML Premiere / Final Cut Pro';
    exportCodeContent.textContent = xml;
    exportModal.classList.add('active');
  });

  // Export EDL Handler
  btnExportEdl.addEventListener('click', () => {
    const edl = SyncCore.generateEdl(state.tracks, state.fps);
    state.exportContent = edl;
    state.exportFilename = 'PluralEyes_Alternative_Synced.edl';
    modalTitle.textContent = 'Exportation EDL (Edit Decision List)';
    exportCodeContent.textContent = edl;
    exportModal.classList.add('active');
  });

  // Download File Button Handler
  btnDownloadFile.addEventListener('click', () => {
    const blob = new Blob([state.exportContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = state.exportFilename;
    a.click();
    URL.revokeObjectURL(url);
  });

  // Modal Close Listeners
  modalClose.addEventListener('click', () => exportModal.classList.remove('active'));
  exportModal.addEventListener('click', (e) => {
    if (e.target === exportModal) exportModal.classList.remove('active');
  });

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
});
