/**
 * Speeds speech up (or slows it down) without changing its pitch: WSOLA time stretching on 16-bit
 * mono PCM. Each output frame takes the input frame near its ideal spot that best lines up with
 * the previous one, so the voice stays smooth instead of phasey. Keeps state between chunks, so
 * streamed audio gives exactly the same result as the whole clip; call flush() at the end.
 */

const FRAME = 960; // 40 ms at 24 kHz
const HOP_OUT = FRAME / 2;
const SEARCH = 160; // how far (samples) to look around the ideal spot
const MATCH = 240; // samples compared when lining frames up

export interface TimeStretch {
  push(pcm: Buffer): Buffer;
  flush(): Buffer;
}

/** rate 1.1 = 10% faster. */
export function createTimeStretch(rate: number): TimeStretch {
  const hopIn = Math.round(HOP_OUT * rate);
  const window = new Float32Array(FRAME);
  for (let i = 0; i < FRAME; i += 1) window[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FRAME);

  let input = new Float32Array(FRAME * 8);
  let inputLength = 0;
  /** Absolute sample index of input[0]. */
  let inputStart = 0;
  let tail = new Float32Array(HOP_OUT);
  let frame = 0;
  let previous: number | null = null;

  const at = (absolute: number) => input[absolute - inputStart];

  const append = (pcm: Buffer) => {
    const count = Math.floor(pcm.length / 2);
    if (inputLength + count > input.length) {
      const grown = new Float32Array(Math.max(input.length * 2, inputLength + count));
      grown.set(input.subarray(0, inputLength));
      input = grown;
    }
    for (let i = 0; i < count; i += 1) input[inputLength + i] = pcm.readInt16LE(i * 2) / 32768;
    inputLength += count;
  };

  /** The input position for the next frame, or null when more input is needed. */
  const nextPosition = (): number | null => {
    const end = inputStart + inputLength;
    const target = frame * hopIn;
    if (previous === null) return target + FRAME <= end ? target : null;
    const natural = previous + HOP_OUT;
    const low = Math.max(inputStart, target - SEARCH);
    const high = target + SEARCH;
    if (high + FRAME > end || natural + MATCH > end) return null;
    let best = target;
    let bestScore = -Infinity;
    for (let pos = low; pos <= high; pos += 2) {
      let score = 0;
      for (let i = 0; i < MATCH; i += 2) score += at(pos + i) * at(natural + i);
      if (score > bestScore) {
        bestScore = score;
        best = pos;
      }
    }
    return best;
  };

  const drop = () => {
    // Everything before the earliest sample the next frame can use is done.
    const keepFrom = Math.min(frame * hopIn - SEARCH, previous === null ? Infinity : previous + HOP_OUT);
    const cut = Math.max(0, Math.floor(keepFrom) - inputStart);
    if (cut <= 0) return;
    input.copyWithin(0, cut, inputLength);
    inputLength -= cut;
    inputStart += cut;
  };

  const toPcm = (samples: Float32Array) => {
    const out = Buffer.alloc(samples.length * 2);
    for (let i = 0; i < samples.length; i += 1) {
      out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), i * 2);
    }
    return out;
  };

  return {
    push(pcm) {
      append(pcm);
      const made: Float32Array[] = [];
      for (let pos = nextPosition(); pos !== null; pos = nextPosition()) {
        const ready = new Float32Array(HOP_OUT);
        const nextTail = new Float32Array(HOP_OUT);
        for (let i = 0; i < HOP_OUT; i += 1) {
          ready[i] = tail[i] + at(pos + i) * window[i];
          nextTail[i] = at(pos + HOP_OUT + i) * window[HOP_OUT + i];
        }
        made.push(ready);
        tail = nextTail;
        previous = pos;
        frame += 1;
        drop();
      }
      const total = new Float32Array(made.length * HOP_OUT);
      made.forEach((part, index) => total.set(part, index * HOP_OUT));
      return toPcm(total);
    },
    flush() {
      const out = toPcm(tail);
      tail = new Float32Array(HOP_OUT);
      return out;
    },
  };
}

/**
 * Plays PCM faster by `ratio` (1.05 = 5% faster and 5% higher), by linear interpolation. Paired
 * with a time stretch of the opposite amount it raises the pitch and keeps the length. Keeps state
 * between chunks, so streamed audio matches the whole clip.
 */
export function createResampler(ratio: number): TimeStretch {
  let previous = 0;
  /** Where the next output sample falls, measured from `previous` (0 = on it, 1 = the next input sample). */
  let position = 0;
  let started = false;
  return {
    push(pcm) {
      const count = Math.floor(pcm.length / 2);
      const samples: number[] = [];
      for (let i = 0; i < count; i += 1) {
        const current = pcm.readInt16LE(i * 2);
        if (!started) {
          started = true;
          previous = current;
          continue;
        }
        while (position < 1) {
          samples.push(previous + (current - previous) * position);
          position += ratio;
        }
        position -= 1;
        previous = current;
      }
      const out = Buffer.alloc(samples.length * 2);
      samples.forEach((value, index) => out.writeInt16LE(Math.round(Math.max(-32768, Math.min(32767, value))), index * 2));
      return out;
    },
    flush() {
      return Buffer.alloc(0);
    },
  };
}
