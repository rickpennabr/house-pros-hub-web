'use client';

import { deviceVoiceFor } from '@/lib/ai/voices';
import { currentProbotVoice, currentProbotVoiceTune } from '@/lib/chat/probot-voice-store';

/**
 * ProBot's answer in the device's own voice (browser speech), for when the Hub voice (Gemini) is
 * not available. Works around browser quirks: Chrome drops speak() right after cancel(), and it
 * goes quiet on one long utterance (about 15 seconds), so the text is said a sentence or two at a time.
 */

const MAX_CHUNK = 200;

/** The words worth saying: no links, no markdown marks, no bullet dashes. */
export function speakableAnswer(body: string): string {
  return body
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_#>`]/g, '')
    .replace(/^\s*[-•]\s+/gm, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Sentences joined into pieces of up to MAX_CHUNK characters (a longer sentence is cut at a comma or space). */
export function speechChunks(text: string): string[] {
  const sentences = text.match(/[^.!?]+[.!?]*\s*/g) ?? [text];
  const chunks: string[] = [];
  let current = '';
  const pushLong = (piece: string) => {
    let rest = piece.trim();
    while (rest.length > MAX_CHUNK) {
      const cut = Math.max(rest.lastIndexOf(', ', MAX_CHUNK), rest.lastIndexOf(' ', MAX_CHUNK));
      const at = cut > 40 ? cut + 1 : MAX_CHUNK;
      chunks.push(rest.slice(0, at).trim());
      rest = rest.slice(at).trim();
    }
    return rest;
  };
  for (const sentence of sentences) {
    if ((current + sentence).length <= MAX_CHUNK) {
      current += sentence;
      continue;
    }
    if (current.trim()) chunks.push(current.trim());
    current = `${pushLong(sentence)} `;
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.filter(Boolean);
}

function langFor(locale: string): string {
  return locale === 'es' ? 'es-US' : locale === 'pt' ? 'pt-BR' : 'en-US';
}

/** A device voice for the language: the browser's default for it, else any voice of that language. */
function voiceFor(lang: string): SpeechSynthesisVoice | undefined {
  const voices = window.speechSynthesis.getVoices();
  const base = lang.slice(0, 2);
  const same = voices.filter((voice) => voice.lang.replace('_', '-').toLowerCase().startsWith(base));
  return same.find((voice) => voice.lang === lang && voice.default) ?? same.find((voice) => voice.lang === lang) ?? same[0];
}

export function canSpeakOnDevice(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
}

let session = 0;

/** Stop anything the device is saying. */
export function stopDeviceSpeech() {
  session += 1;
  if (canSpeakOnDevice()) window.speechSynthesis.cancel();
}

/**
 * Say ProBot's answer in the device's voice, with the picked ProBot voice's pace and pitch.
 * False when the device cannot speak or there is nothing to say. onEnd runs when it finishes or stops.
 */
export function speakOnDevice(body: string, locale: string, onEnd?: () => void): boolean {
  if (!canSpeakOnDevice()) return false;
  const chunks = speechChunks(speakableAnswer(body));
  if (chunks.length === 0) return false;
  stopDeviceSpeech();
  const mine = session;
  const lang = langFor(locale);
  const id = currentProbotVoice();
  const device = deviceVoiceFor(id, currentProbotVoiceTune(id));
  let index = 0;
  const next = () => {
    if (mine !== session) return onEnd?.();
    if (index >= chunks.length) return onEnd?.();
    const utterance = new SpeechSynthesisUtterance(chunks[index]);
    index += 1;
    utterance.lang = lang;
    const voice = voiceFor(lang);
    if (voice) utterance.voice = voice;
    utterance.rate = device.rate;
    utterance.pitch = device.pitch;
    utterance.onend = next;
    utterance.onerror = (event) => {
      // "interrupted"/"canceled": stopped on purpose; anything else, try the next piece.
      if (event.error === 'interrupted' || event.error === 'canceled') return onEnd?.();
      next();
    };
    window.speechSynthesis.speak(utterance);
    // Chrome can leave the queue paused after a cancel; nudge it.
    if (window.speechSynthesis.paused) window.speechSynthesis.resume();
  };
  // Chrome drops a speak() that comes right after cancel(): start a moment later.
  window.setTimeout(next, 80);
  return true;
}
