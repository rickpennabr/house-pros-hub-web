'use client';

/**
 * Shrinks a billboard video in the browser before it is uploaded. A 15 second 4K drone or phone clip
 * (~180MB) comes out as a sharp 1080p MP4 of about 15MB: H.264 at 8 Mbps, no sound (billboards play
 * muted), cut to the first 30 seconds. Uses WebCodecs through mediabunny, so it runs on the phone's or
 * computer's own video hardware and is much faster than real time.
 *
 * When the browser cannot do this (no WebCodecs or no H.264 encoder), it returns null and the caller
 * uploads the original file if it is small enough.
 */

export const BILLBOARD_VIDEO_MAX_SECONDS = 30;
/** Largest video stored after shrinking (also the bucket limit). */
export const BILLBOARD_VIDEO_MAX_MB = 50;
/** Largest raw clip the pro can pick; it is shrunk before upload. */
export const BILLBOARD_RAW_VIDEO_MAX_MB = 2048;
/** Longest side of the shrunk video: 1920 keeps 1080p landscape and 1080x1920 portrait. */
const MAX_LONG_SIDE = 1920;
const VIDEO_BITRATE = 8_000_000;

export type ShrinkResult =
  | { ok: true; file: File; trimmed: boolean }
  | { ok: false; reason: 'unsupported' | 'failed' };

/** Even sizes only: H.264 encoders refuse odd widths and heights. */
function even(value: number): number {
  return Math.max(2, Math.round(value / 2) * 2);
}

export async function shrinkBillboardVideo(file: File, onProgress?: (percent: number) => void): Promise<ShrinkResult> {
  if (typeof window === 'undefined' || typeof window.VideoEncoder === 'undefined' || typeof window.VideoDecoder === 'undefined') {
    return { ok: false, reason: 'unsupported' };
  }
  try {
    const { ALL_FORMATS, BlobSource, BufferTarget, Conversion, Input, Mp4OutputFormat, Output, canEncodeVideo } =
      await import('mediabunny');

    const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
    const track = await input.getPrimaryVideoTrack();
    if (!track) return { ok: false, reason: 'failed' };

    const width = track.displayWidth;
    const height = track.displayHeight;
    const scale = Math.min(1, MAX_LONG_SIDE / Math.max(width, height));
    const outWidth = even(width * scale);
    const outHeight = even(height * scale);
    if (!(await canEncodeVideo('avc', { width: outWidth, height: outHeight, bitrate: VIDEO_BITRATE }))) {
      return { ok: false, reason: 'unsupported' };
    }

    const duration = await input.computeDuration();
    const trimmed = duration > BILLBOARD_VIDEO_MAX_SECONDS + 0.05;

    const output = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
    const conversion = await Conversion.init({
      input,
      output,
      video: {
        ...(width >= height ? { width: outWidth } : { height: outHeight }),
        codec: 'avc',
        bitrate: VIDEO_BITRATE,
        forceTranscode: true,
      },
      audio: { discard: true },
      trim: trimmed ? { start: 0, end: BILLBOARD_VIDEO_MAX_SECONDS } : undefined,
    });
    if (!conversion.isValid) return { ok: false, reason: 'unsupported' };
    conversion.onProgress = (progress) => onProgress?.(Math.round(progress * 100));
    await conversion.execute();

    const buffer = output.target.buffer;
    if (!buffer) return { ok: false, reason: 'failed' };
    const name = `${file.name.replace(/\.[^.]+$/, '') || 'video'}.mp4`;
    return { ok: true, file: new File([buffer], name, { type: 'video/mp4' }), trimmed };
  } catch (error) {
    console.warn('Billboard video shrink failed', error);
    return { ok: false, reason: 'failed' };
  }
}
