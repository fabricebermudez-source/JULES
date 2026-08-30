/**
 * SyncCore - Audio Synchronization & Waveform Engine
 * PluralEyes Alternative core logic for cross-correlation audio alignment.
 */

(function (exports) {
  'use strict';

  /**
   * Calculates downsampled peak data for visual waveform rendering.
   * @param {Float32Array|Array<number>} pcmData - Raw mono PCM audio channel data
   * @param {number} targetPoints - Number of peaks/bars to generate for visual display
   * @returns {Array<number>} Array of normalized peak values [0..1]
   */
  function extractWaveformData(pcmData, targetPoints = 200) {
    if (!pcmData || pcmData.length === 0) return new Array(targetPoints).fill(0);
    const blockSize = Math.floor(pcmData.length / targetPoints) || 1;
    const peaks = new Float32Array(targetPoints);

    for (let i = 0; i < targetPoints; i++) {
      const start = i * blockSize;
      let max = 0;
      for (let j = 0; j < blockSize && start + j < pcmData.length; j++) {
        const val = Math.abs(pcmData[start + j]);
        if (val > max) max = val;
      }
      peaks[i] = max;
    }
    return Array.from(peaks);
  }

  /**
   * Normalizes a PCM float array to zero mean and unit variance.
   * Helps improve cross-correlation robustness against volume differences.
   */
  function normalizeSignal(signal) {
    const len = signal.length;
    if (len === 0) return new Float32Array(0);

    let sum = 0;
    for (let i = 0; i < len; i++) sum += signal[i];
    const mean = sum / len;

    let varianceSum = 0;
    const normalized = new Float32Array(len);
    for (let i = 0; i < len; i++) {
      const diff = signal[i] - mean;
      normalized[i] = diff;
      varianceSum += diff * diff;
    }

    const stdDev = Math.sqrt(varianceSum) || 1e-6;
    for (let i = 0; i < len; i++) {
      normalized[i] /= stdDev;
    }

    return normalized;
  }

  /**
   * Downsamples PCM audio data to a target lower sample rate (e.g. 1000Hz - 4000Hz)
   * to accelerate cross-correlation calculations dramatically.
   */
  function downsamplePCM(pcmData, originalSampleRate, targetSampleRate = 2000) {
    if (originalSampleRate <= targetSampleRate) return pcmData;
    const ratio = originalSampleRate / targetSampleRate;
    const newLength = Math.floor(pcmData.length / ratio);
    const result = new Float32Array(newLength);

    for (let i = 0; i < newLength; i++) {
      const srcIndex = Math.floor(i * ratio);
      result[i] = pcmData[srcIndex];
    }
    return result;
  }

  /**
   * Computes Cross-Correlation between reference signal A and target signal B.
   * Signal A is fixed, Signal B is shifted by lag index in search range [-maxLag, maxLag].
   *
   * @param {Float32Array} sigA - Normalized reference audio signal
   * @param {Float32Array} sigB - Normalized secondary track audio signal
   * @param {number} maxLagSamples - Maximum lag index in samples
   * @param {number} stepSamples - Search step size for coarse-to-fine optimization
   * @returns {{bestLag: number, maxScore: number}}
   */
  function calculateCrossCorrelation(sigA, sigB, maxLagSamples, stepSamples = 1) {
    const lenA = sigA.length;
    const lenB = sigB.length;
    if (lenA === 0 || lenB === 0) return { bestLag: 0, maxScore: 0 };

    let bestLag = 0;
    let maxCorrelation = -Infinity;

    // Search range: shift of sigB relative to sigA
    const minLag = -Math.min(maxLagSamples, lenB - 1);
    const maxLag = Math.min(maxLagSamples, lenA - 1);

    for (let lag = minLag; lag <= maxLag; lag += stepSamples) {
      let sum = 0;
      let count = 0;

      const aStart = Math.max(0, lag);
      const bStart = Math.max(0, -lag);
      const overlapLen = Math.min(lenA - aStart, lenB - bStart);

      if (overlapLen <= 0) continue;

      for (let i = 0; i < overlapLen; i += 2) {
        sum += sigA[aStart + i] * sigB[bStart + i];
        count++;
      }

      const score = count > 0 ? sum / count : 0;
      if (score > maxCorrelation) {
        maxCorrelation = score;
        bestLag = lag;
      }
    }

    return { bestLag, maxScore: maxCorrelation };
  }

  /**
   * Main audio alignment solver using coarse-to-fine cross correlation.
   *
   * @param {Float32Array} refPCM - Reference audio track PCM samples
   * @param {Float32Array} trackPCM - Secondary audio track PCM samples
   * @param {number} originalSampleRate - Original audio sample rate (e.g. 44100 / 48000)
   * @param {Object} [options] - Options (fps, maxSearchWindowSeconds)
   * @returns {{ offsetSeconds: number, offsetFrames: number, confidence: number }}
   */
  function findBestAudioSyncOffset(refPCM, trackPCM, originalSampleRate = 48000, options = {}) {
    const fps = options.fps || 25;
    const maxSearchSec = options.maxSearchWindowSeconds || 300; // Search window up to 5 minutes

    // 1. Downsample for fast coarse calculation (2000 Hz target rate)
    const dsRate = 2000;
    const dsRef = normalizeSignal(downsamplePCM(refPCM, originalSampleRate, dsRate));
    const dsTrack = normalizeSignal(downsamplePCM(trackPCM, originalSampleRate, dsRate));

    const maxLagDs = Math.floor(maxSearchSec * dsRate);

    // Coarse search (step 4 samples ~ 2ms accuracy)
    const coarseRes = calculateCrossCorrelation(dsRef, dsTrack, maxLagDs, 4);

    // Fine search around coarse peak (+- 20 samples ~ 10ms)
    const fineMinLag = Math.max(-maxLagDs, coarseRes.bestLag - 20);
    const fineMaxLag = Math.min(maxLagDs, coarseRes.bestLag + 20);

    let bestDsLag = coarseRes.bestLag;
    let bestScore = coarseRes.maxScore;

    for (let lag = fineMinLag; lag <= fineMaxLag; lag++) {
      let sum = 0;
      let count = 0;
      const aStart = Math.max(0, lag);
      const bStart = Math.max(0, -lag);
      const overlapLen = Math.min(dsRef.length - aStart, dsTrack.length - bStart);

      if (overlapLen <= 0) continue;

      for (let i = 0; i < overlapLen; i++) {
        sum += dsRef[aStart + i] * dsTrack[bStart + i];
        count++;
      }

      const score = count > 0 ? sum / count : 0;
      if (score > bestScore) {
        bestScore = score;
        bestDsLag = lag;
      }
    }

    // Convert downsampled lag back to original sample rate & seconds
    // Note: If track B event occurs LATER than ref track A event, bestDsLag is negative.
    // So the timeline offset for track B relative to track A is -bestDsLag / dsRate.
    const offsetSeconds = -bestDsLag / dsRate;
    const offsetFrames = Math.round(offsetSeconds * fps);
    const confidence = Math.min(100, Math.max(0, Math.round(bestScore * 100)));

    return {
      offsetSeconds: parseFloat(offsetSeconds.toFixed(4)),
      offsetFrames,
      confidence
    };
  }

  /**
   * Generates Premiere Pro / Final Cut Pro XML sequence structure for synced tracks.
   */
  function generateXmlTimeline(tracks, fps = 25) {
    let xml = `<?xml version="1.0" encoding="UTF-8"?>\n`;
    xml += `<!DOCTYPE xmeml>\n`;
    xml += `<xmeml version="5">\n`;
    xml += `  <sequence id="sequence-1">\n`;
    xml += `    <name>PluralEyes_Alternative_Synced_Sequence</name>\n`;
    xml += `    <rate><timebase>${Math.round(fps)}</timebase><ntsc>FALSE</ntsc></rate>\n`;
    xml += `    <media>\n`;
    xml += `      <audio>\n`;

    tracks.forEach((track, index) => {
      const startFrame = Math.max(0, track.offsetFrames || 0);
      const durationFrames = Math.round((track.duration || 10) * fps);
      xml += `        <track>\n`;
      xml += `          <clipitem id="clip-${index + 1}">\n`;
      xml += `            <name>${track.name || 'Audio Track ' + (index + 1)}</name>\n`;
      xml += `            <start>${startFrame}</start>\n`;
      xml += `            <end>${startFrame + durationFrames}</end>\n`;
      xml += `            <in>0</in>\n`;
      xml += `            <out>${durationFrames}</out>\n`;
      xml += `            <file id="file-${index + 1}">\n`;
      xml += `              <name>${track.name || 'Track_' + (index + 1)}</name>\n`;
      xml += `              <pathurl>${track.fileName || 'file:///' + track.name}</pathurl>\n`;
      xml += `            </file>\n`;
      xml += `          </clipitem>\n`;
      xml += `        </track>\n`;
    });

    xml += `      </audio>\n`;
    xml += `    </media>\n`;
    xml += `  </sequence>\n`;
    xml += `</xmeml>\n`;

    return xml;
  }

  /**
   * Generates EDL (Edit Decision List) string format.
   */
  function generateEdl(tracks, fps = 25) {
    function formatTimecode(seconds) {
      const absSec = Math.max(0, seconds);
      const hrs = Math.floor(absSec / 3600);
      const mins = Math.floor((absSec % 3600) / 60);
      const secs = Math.floor(absSec % 60);
      const frames = Math.floor((absSec % 1) * fps);
      const pad = (n) => String(n).padStart(2, '0');
      return `${pad(hrs)}:${pad(mins)}:${pad(secs)}:${pad(frames)}`;
    }

    let edl = `TITLE: PLURALEYES_ALTERNATIVE_SYNC\nFCM: NON-DROP FRAME\n\n`;

    tracks.forEach((track, idx) => {
      const eventNum = String(idx + 1).padStart(3, '0');
      const startSec = Math.max(0, track.offsetSeconds || 0);
      const duration = track.duration || 10;
      const endSec = startSec + duration;

      const srcIn = formatTimecode(0);
      const srcOut = formatTimecode(duration);
      const recIn = formatTimecode(startSec);
      const recOut = formatTimecode(endSec);

      edl += `${eventNum}  AX       AA/V  C        ${srcIn} ${srcOut} ${recIn} ${recOut}\n`;
      edl += `* FROM CLIP: ${track.name || 'TRACK_' + (idx + 1)}\n\n`;
    });

    return edl;
  }

  // Export functions to module or window context
  exports.extractWaveformData = extractWaveformData;
  exports.normalizeSignal = normalizeSignal;
  exports.downsamplePCM = downsamplePCM;
  exports.calculateCrossCorrelation = calculateCrossCorrelation;
  exports.findBestAudioSyncOffset = findBestAudioSyncOffset;
  exports.generateXmlTimeline = generateXmlTimeline;
  exports.generateEdl = generateEdl;

})(typeof exports !== 'undefined' ? exports : (window.SyncCore = {}));
