const assert = require('assert');
const SyncCore = require('../sync-core.js');

console.log('Running PluralEyes Alternative Sync Core Tests...\n');

// 1. Test waveform data extraction
{
  const pcm = new Float32Array([0.1, -0.5, 0.8, -0.2, 0.4, 0.0]);
  const peaks = SyncCore.extractWaveformData(pcm, 3);
  assert.strictEqual(peaks.length, 3);
  assert(Math.abs(peaks[0] - 0.5) < 1e-5, `Expected 0.5, got ${peaks[0]}`);
  assert(Math.abs(peaks[1] - 0.8) < 1e-5, `Expected 0.8, got ${peaks[1]}`);
  assert(Math.abs(peaks[2] - 0.4) < 1e-5, `Expected 0.4, got ${peaks[2]}`);
  console.log('✓ extractWaveformData test passed');
}

// 2. Test signal normalization
{
  const pcm = new Float32Array([1, 2, 3, 4, 5]);
  const norm = SyncCore.normalizeSignal(pcm);
  assert.strictEqual(norm.length, 5);
  let sum = 0;
  for (let i = 0; i < norm.length; i++) sum += norm[i];
  assert(Math.abs(sum) < 1e-5, 'Mean of normalized signal should be ~0');
  console.log('✓ normalizeSignal test passed');
}

// 3. Test PCM downsampling
{
  const pcm = new Float32Array(48000); // 1 second @ 48kHz
  for (let i = 0; i < pcm.length; i++) pcm[i] = Math.sin(i);
  const ds = SyncCore.downsamplePCM(pcm, 48000, 2000);
  assert.strictEqual(ds.length, 2000);
  console.log('✓ downsamplePCM test passed');
}

// 4. Test Cross-Correlation Audio Offset Calculation
{
  const sampleRate = 48000;
  const durationSec = 5;
  const refPCM = new Float32Array(durationSec * sampleRate);
  const targetPCM = new Float32Array(durationSec * sampleRate);

  // Add sharp impulse spike at t = 2.0s in reference track
  const refSpikeIndex = 2.0 * sampleRate;
  for (let i = 0; i < 50; i++) refPCM[refSpikeIndex + i] = 1.0;

  // Add same spike at t = 3.5s in target track (Delayed by +1.5s)
  const knownDelaySec = 1.5;
  const targetSpikeIndex = (2.0 + knownDelaySec) * sampleRate;
  for (let i = 0; i < 50; i++) targetPCM[targetSpikeIndex + i] = 1.0;

  const result = SyncCore.findBestAudioSyncOffset(refPCM, targetPCM, sampleRate, { fps: 25 });

  assert(Math.abs(result.offsetSeconds - knownDelaySec) < 0.05, `Detected offset ${result.offsetSeconds}s should equal expected delay ${knownDelaySec}s`);
  assert.strictEqual(result.offsetFrames, Math.round(knownDelaySec * 25));
  console.log(`✓ Audio sync offset detection test passed (Detected: ${result.offsetSeconds}s)`);
}

// 5. Test XML sequence timeline generation
{
  const tracks = [
    { name: 'Ref Track', fileName: 'ref.wav', duration: 10, offsetFrames: 0 },
    { name: 'Cam 1', fileName: 'cam1.mp4', duration: 10, offsetFrames: 50 }
  ];
  const xml = SyncCore.generateXmlTimeline(tracks, 25);
  assert(xml.includes('<xmeml version="5">'));
  assert(xml.includes('<name>Ref Track</name>'));
  assert(xml.includes('<start>50</start>'));
  console.log('✓ generateXmlTimeline test passed');
}

// 6. Test EDL generation
{
  const tracks = [
    { name: 'Cam A', duration: 10, offsetSeconds: 2.0 }
  ];
  const edl = SyncCore.generateEdl(tracks, 25);
  assert(edl.includes('TITLE: PLURALEYES_ALTERNATIVE_SYNC'));
  assert(edl.includes('00:00:02:00'));
  console.log('✓ generateEdl test passed');
}

console.log('\nAll Sync Core tests passed successfully!');
