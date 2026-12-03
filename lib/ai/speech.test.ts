import assert from 'node:assert/strict';
import { describe, it, test } from 'node:test';
import { createRobotizer, speakableText } from './speech';

describe('speakableText', () => {
  it('drops markdown and keeps a short answer whole', () => {
    assert.equal(speakableText('**Two** invoices are open. Denise is the oldest.'), 'Two invoices are open. Denise is the oldest.');
  });

  it('cuts a long reply on a sentence', () => {
    const long = `${'Waiting on payment. '.repeat(40)}And then a tail that should not be spoken.`;
    const spoken = speakableText(long, 80);
    assert.ok(spoken.endsWith('.'));
    assert.ok(spoken.length <= 80);
  });
});


/** One second of a loud 220 Hz tone, as 16-bit mono PCM at 24 kHz. */
function tone(): Buffer {
  const pcm = Buffer.alloc(24000 * 2);
  for (let i = 0; i < 24000; i += 1) pcm.writeInt16LE(Math.round(Math.sin((2 * Math.PI * 220 * i) / 24000) * 30000), i * 2);
  return pcm;
}

for (const kind of ['classic', 'smooth'] as const) {
  test(`${kind} robot: streamed pieces sound the same as the whole clip (no clicks)`, () => {
    const pcm = tone();
    const whole = createRobotizer(kind)(pcm);
    const fx = createRobotizer(kind);
    const pieces = Buffer.concat([fx(pcm.subarray(0, 7000)), fx(pcm.subarray(7000, 20002)), fx(pcm.subarray(20002))]);
    assert.equal(whole.length, pcm.length);
    assert.ok(whole.equals(pieces));
  });
}

test('smooth robot keeps the voice in it and never hits full scale', () => {
  const pcm = tone();
  const out = createRobotizer('smooth')(pcm);
  let peak = 0;
  let together = 0;
  let inEnergy = 0;
  let outEnergy = 0;
  for (let i = 0; i < pcm.length; i += 2) {
    const a = pcm.readInt16LE(i);
    const b = out.readInt16LE(i);
    peak = Math.max(peak, Math.abs(b));
    together += a * b;
    inEnergy += a * a;
    outEnergy += b * b;
  }
  assert.ok(peak < 32767);
  // Mostly robot (ring, hum, metal), but the original voice still comes through.
  assert.ok(together / Math.sqrt(inEnergy * outEnergy) > 0.15);
});
