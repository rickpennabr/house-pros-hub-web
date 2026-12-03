/**
 * ProBot's voices: friendly names over Gemini's prebuilt TTS voices, picked by each person
 * (like Gemini Live or Grok). Safe for client and server.
 */

export interface ProbotVoice {
  id: string;
  name: string;
  /** One short line shown under the name in the picker. */
  description: string;
  gender: 'male' | 'female' | 'robot';
  /** Gemini prebuilt voice name. */
  gemini: string;
  /** How to say it (the style line sent before the words). */
  style: string;
  /** Run the audio through a robot effect: classic (Bolt's buzzy tin can) or smooth (a calm, polished robot). */
  robot?: 'classic' | 'smooth';
  /** How much of the robot effect to blend in (0.1 = 10%). Default all of it. */
  robotMix?: number;
  /** Raise when the voice changes, so the picker makes a new sample clip instead of the stored one. */
  sampleVersion?: number;
  /** Play the voice faster (1.1 = 10% faster) without raising its pitch. */
  speed?: number;
  /** Raise the pitch without changing the length (1.05 = about 5% higher). */
  pitch?: number;
  /** The device's own voice when the Hub voice is out (browser speech: rate and pitch, 1 = normal, pitch up to 2). */
  device?: { rate: number; pitch: number };
  /** This voice's own sample words in the picker, instead of the shared PROBOT_VOICE_SAMPLE. */
  sample?: Record<'en' | 'es' | 'pt', string>;
}

export const PROBOT_VOICES: ProbotVoice[] = [
  {
    id: 'probot',
    name: 'ProBot',
    description: "ProBot's own voice: a strong, smooth robot. The default.",
    gender: 'robot',
    // A firm male voice spoken like Leo (energy and a smile, a little quick), 10% faster, a touch
    // younger: pitch 5% higher and a bit playful.
    gemini: 'Orus',
    style: 'Say this like a confident man with energy and a big smile, a little playful and youthful, a little quick',
    speed: 1.1,
    pitch: 1.05,
    // Device voice stand-in: same pace, a younger, kid-like pitch.
    device: { rate: 1.1, pitch: 1.35 },
    // A touch of robot: 10% of the smooth effect blended into the plain voice.
    robot: 'smooth',
    robotMix: 0.1,
    sampleVersion: 15,
    sample: {
      en: "Hi, I'm ProBot. I'm here to help you manage your business.",
      es: 'Hola, soy ProBot. Estoy aquí para ayudarte a administrar tu negocio.',
      pt: 'Oi, eu sou o ProBot. Estou aqui para ajudar você a administrar o seu negócio.',
    },
  },
  {
    id: 'max',
    name: 'Max',
    description: 'Friendly and steady.',
    gender: 'male',
    gemini: 'Achird',
    style: 'Say this like a friendly, confident office manager on the phone, natural pace',
  },
  {
    id: 'sofia',
    name: 'Sofia',
    description: 'Warm and upbeat.',
    gender: 'female',
    gemini: 'Sulafat',
    style: 'Say this like a friendly, upbeat office manager on the phone, natural pace',
  },
  {
    id: 'jack',
    name: 'Jack',
    description: 'Deep and relaxed, like a foreman.',
    gender: 'male',
    gemini: 'Algenib',
    style: 'Say this like a relaxed, experienced job-site foreman, easygoing pace',
  },
  {
    id: 'luna',
    name: 'Luna',
    description: 'Light and calm.',
    gender: 'female',
    gemini: 'Aoede',
    style: 'Say this in a light, calm and kind way, natural pace',
  },
  {
    id: 'leo',
    name: 'Leo',
    description: 'Energetic and quick.',
    gender: 'male',
    gemini: 'Puck',
    style: 'Say this with energy and a smile, a little quick',
  },
  {
    id: 'nova',
    name: 'Nova',
    description: 'Clear and to the point.',
    gender: 'female',
    gemini: 'Kore',
    style: 'Say this clearly and confidently, straight to the point',
  },
  {
    id: 'bolt',
    name: 'Bolt',
    description: 'A real robot voice. Beep boop.',
    gender: 'robot',
    gemini: 'Fenrir',
    style: 'Say this like a cheerful robot: even pitch, precise and evenly spaced words, slightly slow',
    robot: 'classic',
  },
];

export const DEFAULT_PROBOT_VOICE = 'probot';

export function probotVoice(id: string | null | undefined): ProbotVoice {
  return PROBOT_VOICES.find((voice) => voice.id === id) ?? PROBOT_VOICES.find((voice) => voice.id === DEFAULT_PROBOT_VOICE)!;
}

/** How the device's own voice should say this voice's words when the Hub voice is out. */
export function deviceVoiceFor(id: string | null | undefined, tune?: VoiceTune | null): { rate: number; pitch: number } {
  const voice = tunedVoice(probotVoice(id), tune);
  return voice.device ?? { rate: voice.speed ?? 1, pitch: voice.pitch ?? 1 };
}

export function isProbotVoiceId(id: unknown): id is string {
  return typeof id === 'string' && PROBOT_VOICES.some((voice) => voice.id === id);
}

export const PROBOT_VOICE_SAMPLE: Record<string, string> = {
  en: "Hi, I'm {name}. I'll keep an eye on your jobs, invoices and schedule. What can I help with?",
  es: 'Hola, soy {name}. Cuido tus trabajos, facturas y agenda. ¿En qué te ayudo?',
  pt: 'Oi, eu sou {name}. Cuido dos seus serviços, faturas e agenda. Como posso ajudar?',
};

/** A person's own fine tuning of a voice: speed, pitch and how much robot. Saved with their voice pick. */
export interface VoiceTune {
  /** 1 = normal pace, 1.1 = 10% faster. */
  speed: number;
  /** 1 = the voice's own pitch, 1.05 = about 5% higher. */
  pitch: number;
  /** 0 = no robot effect, 1 = all of it. */
  robot: number;
}

export const VOICE_TUNE_LIMITS: Record<keyof VoiceTune, { min: number; max: number; step: number }> = {
  speed: { min: 0.8, max: 1.3, step: 0.05 },
  pitch: { min: 0.85, max: 1.25, step: 0.01 },
  robot: { min: 0, max: 1, step: 0.05 },
};

/** Voices that show the tune button in the picker. */
export const TUNABLE_VOICES = ['probot'];

/** The voice as it comes out of the box. */
export function defaultVoiceTune(id: string | null | undefined): VoiceTune {
  const voice = probotVoice(id);
  return { speed: voice.speed ?? 1, pitch: voice.pitch ?? 1, robot: voice.robot ? voice.robotMix ?? 1 : 0 };
}

/** A tuning from outside (request, storage) inside the limits, or null when it is not one. */
export function cleanVoiceTune(raw: unknown): VoiceTune | null {
  if (!raw || typeof raw !== 'object') return null;
  const row = raw as Record<string, unknown>;
  const out = {} as VoiceTune;
  for (const key of ['speed', 'pitch', 'robot'] as const) {
    const value = row[key];
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    const { min, max } = VOICE_TUNE_LIMITS[key];
    out[key] = Math.round(Math.min(max, Math.max(min, value)) * 100) / 100;
  }
  return out;
}

/** The voice with a person's tuning applied (only voices that can be tuned; others stay as they are). */
export function tunedVoice(voice: ProbotVoice, tune?: VoiceTune | null): ProbotVoice {
  if (!tune || !TUNABLE_VOICES.includes(voice.id)) return voice;
  const baseDevicePitch = voice.device?.pitch ?? voice.pitch ?? 1;
  return {
    ...voice,
    speed: tune.speed,
    pitch: tune.pitch,
    robot: tune.robot > 0 ? voice.robot ?? 'smooth' : undefined,
    robotMix: tune.robot,
    // The device stand-in follows the same changes.
    device: {
      rate: tune.speed,
      pitch: Math.min(2, Math.max(0.5, baseDevicePitch * (tune.pitch / (voice.pitch ?? 1)))),
    },
  };
}
