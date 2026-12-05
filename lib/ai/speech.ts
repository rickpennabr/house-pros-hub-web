/**
 * ProBot's voice: turns a reply into a natural spoken voice note with Gemini text-to-speech
 * (free tier), saved as a WAV in the chat-attachments bucket. Server only.
 */
import type { SupabaseClient } from '@supabase/supabase-js';
import type { ChatAttachment } from '@/lib/types/chat';
import { probotVoice, tunedVoice, type ProbotVoice, type VoiceTune } from '@/lib/ai/voices';
import { createResampler, createTimeStretch } from '@/lib/ai/time-stretch';
import { geminiApiKey, geminiNativeUrl, speechModels } from '@/lib/probot/brain/models';
import { SPOKEN_REPLY_NAME } from '@/lib/chat/probot-usage';
const env = (key: string) => process.env[key]?.trim() || '';

/** Gemini returns raw 16-bit mono PCM at 24 kHz. */
const SAMPLE_RATE = 24000;

/**
 * Robot voice effect on 16-bit mono PCM. Keeps state between chunks so streamed audio has no clicks.
 * classic (Bolt): ring modulation (the metallic buzz) plus a short comb echo (the "tin can" ring).
 * smooth (ProBot's own voice): the words stay clear; a metallic ring and resonance, a steady machine hum that
 * follows the words, and a slow chorus make it a smooth robot without Bolt's buzz.
 */
export function createRobotizer(kind: 'classic' | 'smooth' = 'classic', mix = 1): (pcm: Buffer) => Buffer {
  const effect = kind === 'smooth' ? createSmoothRobotizer() : createClassicRobotizer();
  if (mix >= 1) return effect;
  // Part robot: the plain voice with some of the effect blended in. The effect plays quieter than the
  // voice (its soft limit), so it is lifted to about the same loudness before blending.
  const wetGain = kind === 'smooth' ? 1.6 : 1;
  return (pcm) => {
    const wet = effect(pcm);
    const out = Buffer.alloc(pcm.length);
    for (let i = 0; i + 1 < pcm.length; i += 2) {
      const blended = (1 - mix) * (pcm.readInt16LE(i) / 32768) + mix * wetGain * (wet.readInt16LE(i) / 32768);
      out.writeInt16LE(Math.round(Math.max(-1, Math.min(1, blended)) * 32767), i);
    }
    return out;
  };
}

function createSmoothRobotizer(): (pcm: Buffer) => Buffer {
  // A strong metallic ring (above Bolt's low buzz), a 3 ms resonance (the metal), a steady low hum
  // that rises and falls with the words (the vocoder sound: one machine pitch under the voice), and
  // a chorus that drifts between 5 and 8 ms (the synthetic smoothness).
  const RING_HZ = 110;
  const HUM_HZ = 92;
  const COMB = Math.round(SAMPLE_RATE * 0.003);
  const combHistory = new Float32Array(COMB);
  let combAt = 0;
  const CHORUS_SIZE = Math.round(SAMPLE_RATE * 0.01);
  const chorus = new Float32Array(CHORUS_SIZE);
  let chorusAt = 0;
  let envelope = 0;
  // Digital edge: each output sample is held for 3 (an 8 kHz machine voice, like an old speech chip).
  let held = 0;
  let n = 0;
  return (pcm) => {
    const out = Buffer.alloc(pcm.length);
    for (let i = 0; i + 1 < pcm.length; i += 2) {
      const dry = pcm.readInt16LE(i) / 32768;
      // Follows how loud the voice is: quick to rise, slower to fall, so the hum speaks with the words.
      const level = Math.abs(dry);
      envelope += (level > envelope ? 0.02 : 0.002) * (level - envelope);
      const phase = (2 * Math.PI * HUM_HZ * n) / SAMPLE_RATE;
      const hum = envelope * (Math.sin(phase) + 0.5 * Math.sin(2 * phase) + 0.33 * Math.sin(3 * phase) + 0.25 * Math.sin(4 * phase));
      const shimmer = dry + 0.45 * dry * Math.sin((2 * Math.PI * RING_HZ * n) / SAMPLE_RATE) + 0.9 * hum;
      const metal = shimmer + 0.45 * combHistory[combAt];
      combHistory[combAt] = metal;
      combAt = (combAt + 1) % COMB;
      chorus[chorusAt] = metal;
      const delay = SAMPLE_RATE * (0.0065 + 0.0015 * Math.sin((2 * Math.PI * 0.3 * n) / SAMPLE_RATE));
      const read = (chorusAt - delay + CHORUS_SIZE) % CHORUS_SIZE;
      const low = Math.floor(read);
      const frac = read - low;
      const swept = chorus[low] * (1 - frac) + chorus[(low + 1) % CHORUS_SIZE] * frac;
      chorusAt = (chorusAt + 1) % CHORUS_SIZE;
      n += 1;
      // A soft limit keeps peaks round instead of clipping.
      if (n % 3 === 0) held = Math.tanh((0.65 * metal + 0.35 * swept) * 0.5);
      const sample = held;
      out.writeInt16LE(Math.round(sample * 32767), i);
    }
    return out;
  };
}

function createClassicRobotizer(): (pcm: Buffer) => Buffer {
  const RING_HZ = 52;
  const DELAY = Math.round(SAMPLE_RATE * 0.0045);
  const history = new Float32Array(DELAY);
  let at = 0;
  let n = 0;
  return (pcm) => {
    const out = Buffer.alloc(pcm.length);
    for (let i = 0; i + 1 < pcm.length; i += 2) {
      const dry = pcm.readInt16LE(i) / 32768;
      const ring = dry * Math.sin((2 * Math.PI * RING_HZ * n) / SAMPLE_RATE);
      const wet = 0.45 * dry + 0.75 * ring;
      const comb = wet + 0.45 * history[at];
      history[at] = comb;
      at = (at + 1) % DELAY;
      n += 1;
      const sample = Math.max(-1, Math.min(1, comb * 0.9));
      out.writeInt16LE(Math.round(sample * 32767), i);
    }
    return out;
  };
}

/**
 * The voice's audio chain: its robot effect, then its speed and pitch. Speed changes the length
 * only; a higher pitch stretches the audio longer by the same amount and then plays it that much
 * faster, so only the pitch moves. push() takes even-length PCM pieces; flush() returns the end.
 */
function voiceEffects(voice: ProbotVoice): { push: (pcm: Buffer) => Buffer; flush: () => Buffer } {
  const robot = voice.robot ? createRobotizer(voice.robot, voice.robotMix ?? 1) : null;
  const speed = voice.speed ?? 1;
  const pitch = voice.pitch ?? 1;
  const stretch = speed / pitch !== 1 ? createTimeStretch(speed / pitch) : null;
  const resample = pitch !== 1 ? createResampler(pitch) : null;
  const tune = (pcm: Buffer) => (resample ? resample.push(pcm) : pcm);
  return {
    push: (pcm) => {
      const shaped = robot ? robot(pcm) : pcm;
      return tune(stretch ? stretch.push(shaped) : shaped);
    },
    flush: () => (stretch ? tune(stretch.flush()) : Buffer.alloc(0)),
  };
}

/**
 * The voice for this request: the person's pick (with their saved speed, pitch and robot amount),
 * else PROBOT_TTS_VOICE (a plain Gemini voice name), else ProBot's own voice.
 */
function resolveVoice(voiceId?: string | null, tune?: VoiceTune | null): ProbotVoice {
  if (voiceId) return tunedVoice(probotVoice(voiceId), tune);
  const forced = env('PROBOT_TTS_VOICE');
  const base = probotVoice(null);
  // A forced Gemini voice is spoken plainly, like Max, not through ProBot's robot effect.
  return forced ? { ...probotVoice('max'), gemini: forced } : base;
}

/** Plain words to say: no markdown marks, links or emoji. Cut on a sentence so speech stays short. */
export function speakableText(raw: string, max = 420): string {
  const clean = raw
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_#`>~]/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\p{Extended_Pictographic}/gu, '')
    .replace(/\s+\n/g, '\n')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const stop = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf('?'), cut.lastIndexOf('!'));
  return (stop > 40 ? cut.slice(0, stop + 1) : cut).trim();
}

/** 16-bit mono 24 kHz PCM as a WAV file. */
export function wav(pcm: Buffer): Buffer {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.length, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(SAMPLE_RATE, 24);
  header.writeUInt32LE(SAMPLE_RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

const STYLE: Record<string, string> = {
  en: 'Say this like a friendly, upbeat office manager on the phone, natural pace',
  es: 'Dilo como una asistente de oficina amable y alegre al teléfono, ritmo natural',
  pt: 'Diga isso como uma assistente de escritório simpática e animada ao telefone, ritmo natural',
};

interface SpeechPart {
  inlineData?: { data?: string };
  inline_data?: { data?: string };
}

function pcmFromResponse(data: { candidates?: { content?: { parts?: SpeechPart[] } }[] }): Buffer | null {
  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const chunks = parts
    .map((part) => part.inlineData?.data || part.inline_data?.data || '')
    .filter(Boolean);
  if (chunks.length === 0) return null;
  return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk, 'base64')));
}

function speechBody(words: string, locale: string | undefined, voice: ProbotVoice) {
  // The voice's own style in English; Spanish and Portuguese keep their style line unless it is the robot.
  const style = !locale || locale === 'en' || voice.robot ? voice.style : STYLE[locale] ?? voice.style;
  return {
    contents: [{ role: 'user', parts: [{ text: `${style}:\n${words}` }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice.gemini } } },
    },
  };
}

/** A model that answered 429 or timed out is skipped for a while, per server instance. */
const LIMIT_COOLDOWN_MS = 10 * 60_000;
const limitedUntil = new Map<string, number>();

/** Speech models live in lib/probot/brain/models.ts. Models that just failed are left out. */
const ttsModels = () => speechModels().filter((model) => (limitedUntil.get(model) ?? 0) <= Date.now());

function noteCooldown(model: string) {
  limitedUntil.set(model, Date.now() + LIMIT_COOLDOWN_MS);
}

function noteFailure(model: string, status: number) {
  if (status === 429 || status === 408 || status >= 500) noteCooldown(model);
}

/**
 * Stream 16-bit PCM as Gemini produces it. Returns the full clip, or null when streaming is unavailable.
 * `onChunk` receives even-length pieces so playback can start before the clip is finished.
 */
async function streamSpeechPcm(text: string, locale: string | undefined, rawOnChunk: (pcm: Buffer) => void, voice: ProbotVoice): Promise<Buffer | null> {
  const key = geminiApiKey();
  const words = speakableText(text);
  if (!key || !words) return null;
  for (const model of ttsModels()) {
    // Fresh effect state per try, so a failed model leaves no echo behind.
    const fx = voiceEffects(voice);
    const onChunk = rawOnChunk;
    try {
      const response = await fetch(
        geminiNativeUrl(model, 'streamGenerateContent?alt=sse'),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify(speechBody(words, locale, voice)),
          signal: AbortSignal.timeout(20000),
        }
      );
      if (!response.ok || !response.body) {
        noteFailure(model, response.status);
        console.error('streamSpeech', model, response.status, (await response.text()).slice(0, 200));
        continue;
      }
      const contentType = response.headers.get('content-type') ?? '';
      if (!contentType.includes('text/event-stream')) {
        const data = (await response.json()) as { candidates?: { content?: { parts?: SpeechPart[] } }[] } | { candidates?: { content?: { parts?: SpeechPart[] } }[] }[];
        const list = Array.isArray(data) ? data : [data];
        const parts: Buffer[] = [];
        let pending = Buffer.alloc(0);
        for (const item of list) {
          const pcm = pcmFromResponse(item);
          if (!pcm?.length) continue;
          const joined = pending.length ? Buffer.concat([pending, pcm]) : pcm;
          const even = joined.length - (joined.length % 2);
          pending = Buffer.from(joined.subarray(even));
          if (even < 2) continue;
          const chunk = fx.push(Buffer.from(joined.subarray(0, even)));
          if (!chunk.length) continue;
          parts.push(chunk);
          onChunk(chunk);
        }
        const last = fx.flush();
        if (parts.length > 0 && last.length) {
          parts.push(last);
          onChunk(last);
        }
        if (parts.length > 0) return Buffer.concat(parts);
        continue;
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      const parts: Buffer[] = [];
      let pending = Buffer.alloc(0);
      const take = (raw: Buffer) => {
        if (raw.length === 0) return;
        const joined = pending.length ? Buffer.concat([pending, raw]) : raw;
        const even = joined.length - (joined.length % 2);
        pending = Buffer.from(joined.subarray(even));
        if (even < 2) return;
        const chunk = fx.push(Buffer.from(joined.subarray(0, even)));
        if (!chunk.length) return;
        parts.push(chunk);
        onChunk(chunk);
      };
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const payload = trimmed.slice(5).trim();
          if (!payload || payload === '[DONE]') continue;
          try {
            const pcm = pcmFromResponse(JSON.parse(payload) as { candidates?: { content?: { parts?: SpeechPart[] } }[] });
            if (pcm) take(pcm);
          } catch {
            // A split SSE line is finished on the next read.
          }
        }
      }
      const last = fx.flush();
      if (parts.length > 0 && last.length) {
        parts.push(last);
        onChunk(last);
      }
      if (parts.length > 0) return Buffer.concat(parts);
    } catch (error) {
      noteCooldown(model);
      console.error('streamSpeech', model, error instanceof Error ? error.message : error);
    }
  }
  return null;
}

/** The reply as WAV audio, or null when TTS is not set up or fails. */
export async function synthesizeSpeech(text: string, locale?: string, voiceId?: string | null, tune?: VoiceTune | null): Promise<Buffer | null> {
  const voice = resolveVoice(voiceId, tune);
  const pcm = await synthesizeRawPcm(text, locale, voice);
  return pcm ? applyVoice(pcm, voice) : null;
}

/** Raw speech from Gemini for this voice (its words and style, no effects), or null. */
export async function synthesizeVoicePcm(text: string, locale: string | undefined, voiceId: string): Promise<Buffer | null> {
  return synthesizeRawPcm(text, locale, probotVoice(voiceId));
}

/** Raw speech, then the voice's effects with this tuning, as WAV (previews reuse one raw clip). */
export function tunedVoiceWav(rawPcm: Buffer, voiceId: string, tune?: VoiceTune | null): Buffer {
  return applyVoice(rawPcm, tunedVoice(probotVoice(voiceId), tune));
}

function applyVoice(pcm: Buffer, voice: ProbotVoice): Buffer {
  const even = pcm.subarray(0, pcm.length - (pcm.length % 2));
  const fx = voiceEffects(voice);
  return wav(Buffer.concat([fx.push(Buffer.from(even)), fx.flush()]));
}

async function synthesizeRawPcm(text: string, locale: string | undefined, voice: ProbotVoice): Promise<Buffer | null> {
  const key = geminiApiKey();
  const words = speakableText(text);
  if (!key || !words) return null;
  for (const model of ttsModels()) {
    try {
      const response = await fetch(
        geminiNativeUrl(model),
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify(speechBody(words, locale, voice)),
          signal: AbortSignal.timeout(20000),
        }
      );
      if (!response.ok) {
        noteFailure(model, response.status);
        console.error('synthesizeSpeech', model, response.status, (await response.text()).slice(0, 200));
        continue;
      }
      const pcm = pcmFromResponse((await response.json()) as { candidates?: { content?: { parts?: SpeechPart[] } }[] });
      if (pcm?.length) return pcm;
    } catch (error) {
      noteCooldown(model);
      console.error('synthesizeSpeech', model, error instanceof Error ? error.message : error);
    }
  }
  return null;
}

/**
 * Speak the reply and save it as a voice note on ProBot's message.
 * When `onPcm` is set, 16-bit 24 kHz chunks are handed over as they arrive so playback
 * can start before the WAV is stored. Returns the saved attachment, or null.
 */
export async function attachSpokenReply(
  supabase: SupabaseClient,
  message: { id: string; conversationId: string; body: string },
  locale?: string,
  onPcm?: (base64: string) => void,
  voiceId?: string | null,
  tune?: VoiceTune | null
): Promise<ChatAttachment | null> {
  const voice = resolveVoice(voiceId, tune);
  const started = Date.now();
  let audio: Buffer | null = null;
  let loggedFirst = false;
  const pcm = await streamSpeechPcm(message.body, locale, (chunk) => {
    if (!loggedFirst) {
      loggedFirst = true;
      console.info(`[probot-voice] first-audio ${Date.now() - started}ms`);
    }
    onPcm?.(chunk.toString('base64'));
  }, voice);
  if (pcm?.length) audio = wav(pcm);
  // Streaming already tried every model. A timeout or 429 puts them on cooldown, so this
  // fallback returns immediately instead of waiting out another 20s per model.
  if (!audio && ttsModels().length > 0) {
    audio = await synthesizeSpeech(message.body, locale, voiceId, tune);
    if (audio && onPcm && audio.length > 44) onPcm(audio.subarray(44).toString('base64'));
  }
  if (!audio) return null;
  console.info(`[probot-voice] tts ${Date.now() - started}ms`);
  const path = `${message.conversationId}/voice-note-probot-${Date.now()}.wav`;
  const upload = await supabase.storage.from('chat-attachments').upload(path, audio, { contentType: 'audio/wav' });
  if (upload.error) {
    console.error('attachSpokenReply upload', upload.error.message);
    return null;
  }
  const { data: { publicUrl } } = supabase.storage.from('chat-attachments').getPublicUrl(upload.data.path);
  const attachment: ChatAttachment = { url: publicUrl, name: SPOKEN_REPLY_NAME, contentType: 'audio/wav' };
  const saved = await supabase.from('probot_messages').update({ attachments: [attachment] }).eq('id', message.id);
  if (saved.error) {
    console.error('attachSpokenReply save', saved.error.message);
    return null;
  }
  return attachment;
}
