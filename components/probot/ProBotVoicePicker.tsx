'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useLocale } from 'next-intl';
import { Bot, Check, Loader2, Pause, Play, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import Modal from '@/components/ui/Modal';
import { defaultVoiceTune, deviceVoiceFor, PROBOT_VOICE_SAMPLE, PROBOT_VOICES, TUNABLE_VOICES, VOICE_TUNE_LIMITS, type VoiceTune } from '@/lib/ai/voices';
import { FREE_VOICES } from '@/lib/billing/probot-tiers';
import { setProbotVoice, setProbotVoiceTune, useProbotVoice, useProbotVoiceTunes } from '@/lib/chat/probot-voice-store';

/** Pick ProBot's voice (Gemini / Grok style): named voices, a play button for a sample, tap to choose. */
export function ProBotVoicePicker({ isOpen, onClose }: { isOpen: boolean; onClose: () => void }) {
  const locale = useLocale();
  const selected = useProbotVoice();
  const [playing, setPlaying] = useState<string | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The preview is playing in the device's voice (the Hub voice is out for today). */
  const [notice, setNotice] = useState<string | null>(null);
  const audio = useRef<HTMLAudioElement | null>(null);
  /** Each play gets a number; an answer for an older play is ignored. */
  const playRequest = useRef(0);
  const tunes = useProbotVoiceTunes();
  /** The voice whose tune panel is open, and the settings being tried (saved only on Save). */
  const [tuning, setTuning] = useState<string | null>(null);
  const [draft, setDraft] = useState<VoiceTune | null>(null);
  const [savedNote, setSavedNote] = useState(false);
  /** Words typed in the tune panel for ProBot to say (empty = the sample line). */
  const [sayText, setSayText] = useState('');
  /** On the Free plan only ProBot, Max and Sofia can be picked; the rest can be heard and show "Pro". */
  const [freePlan, setFreePlan] = useState(true);
  useEffect(() => {
    if (!isOpen) return;
    let live = true;
    fetch('/api/billing/plans', { credentials: 'include' })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { current?: { plan?: string } | null } | null) => {
        if (live) setFreePlan(!data?.current?.plan || data.current.plan === 'free');
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [isOpen]);

  const stop = () => {
    playRequest.current += 1;
    audio.current?.pause();
    audio.current = null;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    setPlaying(null);
    setLoading(null);
  };

  /** Play a voice's sample: with the settings being tried, else the person's saved ones, else as it comes. */
  const play = (id: string, tryTune?: VoiceTune, words?: string) => {
    if (playing === id || loading === id) return stop();
    const tune = tryTune ?? tunes[id] ?? null;
    stop();
    setError(null);
    setNotice(null);
    setLoading(id);
    // The version is in the address so a changed voice is not served from the browser cache.
    const version = PROBOT_VOICES.find((voice) => voice.id === id)?.sampleVersion ?? 1;
    const tuned = tune ? `&speed=${tune.speed}&pitch=${tune.pitch}&robot=${tune.robot}` : '';
    const said = words?.trim() ? `&text=${encodeURIComponent(words.trim().slice(0, 160))}` : '';
    const url = `/api/probot/voice-sample?voice=${id}&locale=${locale}&v=${version}${tuned}${said}`;
    const request = ++playRequest.current;
    const deviceFallback = (why: string) => {
      if (previewWithDevice(id, tune, words)) setNotice(`${why} This preview uses your device's voice: only Speed and Pitch work on it, and some devices ignore Pitch.`);
      else setError(why);
    };
    // Fetched first (not straight into <audio>) so the server's reason can be read when there is no clip.
    void fetch(url, { credentials: 'include' })
      .then(async (response) => {
        if (request !== playRequest.current) return;
        if (!response.ok) {
          const data = (await response.json().catch(() => ({}))) as { error?: string; message?: string };
          setLoading(null);
          deviceFallback(
            data.error === 'sign_in'
              ? 'Sign in to hear ProBot say your own words.'
              : "ProBot's voice has reached today's free limit and comes back tomorrow."
          );
          return;
        }
        const standIn = response.headers.get('X-Probot-Sample') === 'stand-in';
        const blobUrl = URL.createObjectURL(await response.blob());
        if (request !== playRequest.current) return URL.revokeObjectURL(blobUrl);
        if (standIn) {
          setNotice("ProBot's voice can't record new words today (free daily limit), so this plays the sample line with your settings. Your own words work once the limit resets.");
        }
        const clip = new Audio(blobUrl);
        audio.current = clip;
        clip.onplaying = () => {
          setLoading(null);
          setPlaying(id);
        };
        clip.onended = () => {
          setPlaying((now) => (now === id ? null : now));
          URL.revokeObjectURL(blobUrl);
        };
        clip.onerror = () => {
          setLoading(null);
          setPlaying(null);
          URL.revokeObjectURL(blobUrl);
        };
        void clip.play().catch(() => setLoading(null));
      })
      .catch(() => {
        if (request !== playRequest.current) return;
        setLoading(null);
        deviceFallback("ProBot's voice could not be reached.");
      });
  };

  /** The sample line in the device's own voice (when the Hub voice cannot make one). False when there is none. */
  const previewWithDevice = (id: string, tune: VoiceTune | null, words?: string): boolean => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
    const voice = PROBOT_VOICES.find((item) => item.id === id);
    if (!voice) return false;
    const lang = locale === 'es' || locale === 'pt' ? locale : 'en';
    const utterance = new SpeechSynthesisUtterance(words?.trim() || voice.sample?.[lang] || PROBOT_VOICE_SAMPLE[lang].replace('{name}', voice.name));
    utterance.lang = lang === 'en' ? 'en-US' : lang === 'es' ? 'es-ES' : 'pt-BR';
    const device = deviceVoiceFor(id, tune);
    utterance.rate = device.rate;
    utterance.pitch = device.pitch;
    utterance.onstart = () => setPlaying(id);
    utterance.onend = () => setPlaying((now) => (now === id ? null : now));
    utterance.onerror = () => setPlaying((now) => (now === id ? null : now));
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    return true;
  };

  const openTune = (id: string) => {
    if (tuning === id) {
      setTuning(null);
      return;
    }
    setTuning(id);
    setDraft(tunes[id] ?? defaultVoiceTune(id));
    setSavedNote(false);
  };

  const saveTune = (id: string) => {
    if (!draft) return;
    setProbotVoiceTune(id, draft);
    setSavedNote(true);
  };

  const resetTune = (id: string) => {
    setDraft(defaultVoiceTune(id));
    setProbotVoiceTune(id, null);
    setSavedNote(false);
  };

  const choose = (id: string) => {
    if (id !== selected) play(id);
    setProbotVoice(id);
  };

  const close = () => {
    stop();
    onClose();
  };

  return (
    <Modal isOpen={isOpen} onClose={close} title="ProBot's voice" showHeader>
      <div className="space-y-2 p-1">
        <p className="text-sm text-gray-600">Pick how ProBot sounds when it answers your voice notes. Tap play to hear it.</p>
        <ul className="space-y-2">
          {PROBOT_VOICES.map((voice) => {
            const active = voice.id === selected;
            const locked = freePlan && !FREE_VOICES.includes(voice.id);
            return (
              <li key={voice.id}>
                <div className={`flex items-center gap-3 rounded-lg border-2 px-3 py-2 ${active ? 'border-black bg-gray-50' : 'border-gray-200'}`}>
                  <button
                    type="button"
                    onClick={() => play(voice.id)}
                    aria-label={`${playing === voice.id ? 'Stop' : 'Play'} ${voice.name}`}
                    className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 border-black bg-white hover:bg-gray-100"
                  >
                    {loading === voice.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : playing === voice.id ? (
                      <Pause className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => (locked ? play(voice.id) : choose(voice.id))}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                    aria-pressed={active}
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold text-black">
                      {voice.name}
                      {voice.robot ? <Bot className="h-4 w-4 text-red-600" aria-hidden /> : null}
                      <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] font-normal text-gray-600">
                        {voice.gender === 'robot' ? 'Robot' : voice.gender === 'male' ? 'Male' : 'Female'}
                      </span>
                      {locked ? <span className="rounded-md bg-black px-1.5 py-0.5 text-[11px] font-semibold text-white">Pro</span> : null}
                    </span>
                    <span className="block text-xs text-gray-500">{voice.description}</span>
                  </button>
                  {active ? <Check className="h-5 w-5 shrink-0 text-red-600" aria-label="Selected" /> : null}
                  {TUNABLE_VOICES.includes(voice.id) ? (
                    <button
                      type="button"
                      onClick={() => openTune(voice.id)}
                      aria-expanded={tuning === voice.id}
                      aria-label={tuning === voice.id ? `Close fine-tune for ${voice.name}` : `Fine-tune ${voice.name}`}
                      className={`flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg border-2 border-black ${tuning === voice.id ? 'bg-black text-white' : 'bg-white hover:bg-gray-100'}`}
                    >
                      {tuning === voice.id ? <X className="h-4 w-4" /> : <SlidersHorizontal className="h-4 w-4" />}
                    </button>
                  ) : null}
                </div>
                {tuning === voice.id && draft ? (
                  <div className="mt-1 space-y-3 rounded-lg border-2 border-black bg-white p-3">
                    <p className="text-xs text-gray-600">Fine-tune {voice.name}: move the sliders, tap Play to hear it, then Save.</p>
                    <label className="block">
                      <span className="flex items-center justify-between text-xs font-semibold text-black">
                        What should {voice.name} say?
                        <span className="font-normal text-gray-500">{sayText.length}/160</span>
                      </span>
                      <textarea
                        value={sayText}
                        onChange={(event) => setSayText(event.target.value.slice(0, 160))}
                        rows={2}
                        placeholder="Type a sentence to hear, or leave empty for the sample."
                        className="mt-1 w-full resize-none rounded-lg border-2 border-black px-3 py-2 text-sm"
                      />
                    </label>
                    {([
                      { key: 'speed', label: 'Speed', show: (value: number) => `${Math.round(value * 100)}%`, low: 'Slower', high: 'Faster' },
                      { key: 'pitch', label: 'Pitch', show: (value: number) => `${value >= 1 ? '+' : ''}${Math.round((value - 1) * 100)}%`, low: 'Deeper', high: 'Younger' },
                      { key: 'robot', label: 'Robot', show: (value: number) => `${Math.round(value * 100)}%`, low: 'Human', high: 'Robot' },
                    ] as const).map((row) => {
                      const limits = VOICE_TUNE_LIMITS[row.key];
                      return (
                        <label key={row.key} className="block">
                          <span className="flex items-center justify-between text-xs font-semibold text-black">
                            {row.label}
                            <span className="font-normal text-gray-600">{row.show(draft[row.key])}</span>
                          </span>
                          <input
                            type="range"
                            min={limits.min}
                            max={limits.max}
                            step={limits.step}
                            value={draft[row.key]}
                            onChange={(event) => {
                              setDraft({ ...draft, [row.key]: Number(event.target.value) });
                              setSavedNote(false);
                            }}
                            className="mt-1 w-full cursor-pointer accent-black"
                          />
                          <span className="flex justify-between text-[11px] text-gray-500">
                            <span>{row.low}</span>
                            <span>{row.high}</span>
                          </span>
                        </label>
                      );
                    })}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => play(voice.id, draft, sayText)}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border-2 border-black bg-white px-3 text-xs font-semibold hover:bg-gray-100"
                      >
                        {loading === voice.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : playing === voice.id ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                        {playing === voice.id ? 'Stop' : 'Play'}
                      </button>
                      <button
                        type="button"
                        onClick={() => resetTune(voice.id)}
                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border-2 border-black bg-white px-3 text-xs font-semibold hover:bg-gray-100"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => saveTune(voice.id)}
                        className="ml-auto inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-black px-4 text-xs font-semibold text-white hover:bg-gray-800"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Save
                      </button>
                    </div>
                    {savedNote ? <p className="text-xs text-green-700">Saved. ProBot answers your voice notes with this sound.</p> : null}
                    {notice ? (
                      <p className="rounded-lg border-2 border-amber-400 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status">
                        {notice}
                      </p>
                    ) : null}
                    {error ? (
                      <p className="text-xs text-red-600" role="alert">
                        {error}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
        {freePlan ? (
          <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
            {"Free includes ProBot's own robot voice, Max and Sofia. Pro unlocks every voice, including Bolt."}{' '}
            <Link href={`/${locale}/subscription`} className="font-semibold text-black underline" onClick={close}>
              See plans
            </Link>
          </p>
        ) : null}
        {notice && !tuning ? (
          <p className="rounded-lg border-2 border-amber-400 bg-amber-50 px-3 py-2 text-xs text-amber-900" role="status">
            {notice}
          </p>
        ) : null}
        {error && !tuning ? (
          <p className="text-xs text-red-600" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}
