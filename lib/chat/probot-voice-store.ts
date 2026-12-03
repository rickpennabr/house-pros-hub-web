'use client';

import { useSyncExternalStore } from 'react';
import { createClient } from '@/lib/supabase/client';
import { cleanVoiceTune, DEFAULT_PROBOT_VOICE, isProbotVoiceId, type VoiceTune } from '@/lib/ai/voices';

/**
 * The ProBot voice this person picked. Kept on the device (instant, works for guests) and on the
 * signed-in account (user_metadata.probot_voice), so it follows them to other devices.
 */
const KEY = 'hph_probot_voice';
const listeners = new Set<() => void>();
let current: string | null = null;

function read(): string {
  if (current) return current;
  try {
    const saved = window.localStorage.getItem(KEY);
    if (isProbotVoiceId(saved)) current = saved;
  } catch {
    // Private mode: keep the default.
  }
  return current ?? DEFAULT_PROBOT_VOICE;
}

function set(id: string) {
  current = id;
  try {
    window.localStorage.setItem(KEY, id);
  } catch {
    // Ignore: still used for this visit.
  }
  listeners.forEach((listener) => listener());
}

/** Load the account's voice once (another device may have changed it). */
let synced = false;
function syncFromAccount() {
  if (synced) return;
  synced = true;
  void createClient()
    .auth.getUser()
    .then(({ data }) => {
      const saved = data.user?.user_metadata?.probot_voice;
      if (isProbotVoiceId(saved) && saved !== read()) set(saved);
    })
    .catch(() => {});
}

export function setProbotVoice(id: string) {
  if (!isProbotVoiceId(id)) return;
  set(id);
  const supabase = createClient();
  void supabase.auth
    .getUser()
    .then(({ data }) => (data.user ? supabase.auth.updateUser({ data: { probot_voice: id } }) : null))
    .catch(() => {});
}

/** The picked voice id, for sending with a message. */
export function currentProbotVoice(): string {
  return typeof window === 'undefined' ? DEFAULT_PROBOT_VOICE : read();
}

export function useProbotVoice(): string {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      syncFromAccount();
      return () => {
        listeners.delete(listener);
      };
    },
    read,
    () => DEFAULT_PROBOT_VOICE
  );
}

/**
 * The person's own tuning per voice (speed, pitch, robot), set in the voice picker. Kept on the
 * device and on the account (user_metadata.probot_voice_tune) like the voice pick.
 */
const TUNE_KEY = 'hph_probot_voice_tune';
const tuneListeners = new Set<() => void>();
let tunes: Record<string, VoiceTune> | null = null;
const NO_TUNES: Record<string, VoiceTune> = {};

function cleanTunes(raw: unknown): Record<string, VoiceTune> {
  const out: Record<string, VoiceTune> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    const tune = cleanVoiceTune(value);
    if (isProbotVoiceId(id) && tune) out[id] = tune;
  }
  return out;
}

function readTunes(): Record<string, VoiceTune> {
  if (tunes) return tunes;
  try {
    tunes = cleanTunes(JSON.parse(window.localStorage.getItem(TUNE_KEY) || '{}'));
  } catch {
    tunes = {};
  }
  return tunes;
}

function writeTunes(next: Record<string, VoiceTune>) {
  tunes = next;
  try {
    window.localStorage.setItem(TUNE_KEY, JSON.stringify(next));
  } catch {
    // Ignore: still used for this visit.
  }
  tuneListeners.forEach((listener) => listener());
}

let tunesSynced = false;
function syncTunesFromAccount() {
  if (tunesSynced) return;
  tunesSynced = true;
  void createClient()
    .auth.getUser()
    .then(({ data }) => {
      const saved = data.user?.user_metadata?.probot_voice_tune;
      if (saved && typeof saved === 'object') writeTunes({ ...readTunes(), ...cleanTunes(saved) });
    })
    .catch(() => {});
}

/** Save (or with null, reset) the tuning of one voice. */
export function setProbotVoiceTune(id: string, tune: VoiceTune | null) {
  if (!isProbotVoiceId(id)) return;
  const next = { ...readTunes() };
  const clean = tune ? cleanVoiceTune(tune) : null;
  if (clean) next[id] = clean;
  else delete next[id];
  writeTunes(next);
  const supabase = createClient();
  void supabase.auth
    .getUser()
    .then(({ data }) => (data.user ? supabase.auth.updateUser({ data: { probot_voice_tune: next } }) : null))
    .catch(() => {});
}

/** The saved tuning of a voice, for sending with a message; null = as it comes. */
export function currentProbotVoiceTune(id: string): VoiceTune | null {
  return typeof window === 'undefined' ? null : readTunes()[id] ?? null;
}

export function useProbotVoiceTunes(): Record<string, VoiceTune> {
  return useSyncExternalStore(
    (listener) => {
      tuneListeners.add(listener);
      syncTunesFromAccount();
      return () => {
        tuneListeners.delete(listener);
      };
    },
    readTunes,
    () => NO_TUNES
  );
}
