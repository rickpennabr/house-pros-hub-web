import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createResampler, createTimeStretch } from './time-stretch';

/** Two seconds of a 220 Hz tone, as 16-bit mono PCM at 24 kHz. */
function tone(seconds = 2): Buffer {
  const count = 24000 * seconds;
  const pcm = Buffer.alloc(count * 2);
  for (let i = 0; i < count; i += 1) pcm.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 220 * i) / 24000) * 20000), i * 2);
  return pcm;
}

function crossings(pcm: Buffer, from: number, to: number): number {
  let count = 0;
  for (let i = from + 1; i < to; i += 1) {
    if (pcm.readInt16LE((i - 1) * 2) < 0 !== pcm.readInt16LE(i * 2) < 0) count += 1;
  }
  return count;
}

test('10% faster: about 10% shorter, same pitch', () => {
  const stretch = createTimeStretch(1.1);
  const out = Buffer.concat([stretch.push(tone()), stretch.flush()]);
  const inSamples = 48000;
  const outSamples = out.length / 2;
  assert.ok(Math.abs(outSamples - inSamples / 1.1) < 1200, `got ${outSamples}`);
  // Pitch: zero crossings per second stay at 2 x 220 (check the steady middle).
  const perSecond = (crossings(out, 4800, outSamples - 4800) / (outSamples - 9600)) * 24000;
  assert.ok(Math.abs(perSecond - 440) < 10, `got ${perSecond}`);
});

test('streamed pieces give the same audio as the whole clip', () => {
  const pcm = tone();
  const whole = createTimeStretch(1.1);
  const a = Buffer.concat([whole.push(pcm), whole.flush()]);
  const pieces = createTimeStretch(1.1);
  const b = Buffer.concat([pieces.push(pcm.subarray(0, 7001 * 2)), pieces.push(pcm.subarray(7001 * 2, 30000 * 2)), pieces.push(pcm.subarray(30000 * 2)), pieces.flush()]);
  assert.ok(a.equals(b));
});

test('pitch up 5% with the same length: stretch 5% longer, then play 5% faster', () => {
  const stretch = createTimeStretch(1 / 1.05);
  const resample = createResampler(1.05);
  const pcm = tone();
  const stretched = Buffer.concat([stretch.push(pcm), stretch.flush()]);
  const out = Buffer.concat([resample.push(stretched.subarray(0, 20001 * 2)), resample.push(stretched.subarray(20001 * 2)), resample.flush()]);
  const outSamples = out.length / 2;
  assert.ok(Math.abs(outSamples - 48000) < 1200, `got ${outSamples}`);
  const perSecond = (crossings(out, 4800, outSamples - 4800) / (outSamples - 9600)) * 24000;
  assert.ok(Math.abs(perSecond - 440 * 1.05) < 10, `got ${perSecond}`);
});
