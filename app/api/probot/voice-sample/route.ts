import { NextRequest, NextResponse } from 'next/server';
import { createHash } from 'crypto';
import { createClient, createServiceRoleClient } from '@/lib/supabase/server';
import { checkRateLimit } from '@/lib/middleware/rateLimit';
import { synthesizeVoicePcm, tunedVoiceWav, wav } from '@/lib/ai/speech';
import { cleanVoiceTune, isProbotVoiceId, probotVoice, PROBOT_VOICE_SAMPLE } from '@/lib/ai/voices';

/**
 * GET /api/probot/voice-sample?voice=probot&locale=en[&speed=1.1&pitch=1.05&robot=0.1][&text=…]
 * A short "Hi, I'm ProBot…" clip for the voice picker. The plain recording from Gemini is made once
 * per voice and language and kept in storage; the voice's effects (or the person's own tuning from
 * the query) are applied to it on each play, so trying settings does not spend the free TTS quota.
 * `text` (signed in only, up to 160 characters): the person's own words instead of the sample line;
 * each new sentence is recorded once and kept like the sample.
 */
const MAX_TEXT = 160;

export async function GET(request: NextRequest) {
  const limited = await checkRateLimit(request, 'chat');
  if (limited) return limited;

  const params = request.nextUrl.searchParams;
  const voiceParam = params.get('voice');
  if (!isProbotVoiceId(voiceParam)) return NextResponse.json({ error: 'Unknown voice' }, { status: 400 });
  const localeParam = params.get('locale') ?? 'en';
  const locale = localeParam === 'es' || localeParam === 'pt' ? localeParam : 'en';
  const voice = probotVoice(voiceParam);
  const tune = params.has('speed')
    ? cleanVoiceTune({ speed: Number(params.get('speed')), pitch: Number(params.get('pitch')), robot: Number(params.get('robot')) })
    : null;

  const text = (params.get('text') ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT);
  if (text) {
    // Typed words cost a recording each, so only for someone signed in.
    const session = await createClient();
    const { data: { user } } = await session.auth.getUser();
    if (!user) return NextResponse.json({ error: 'sign_in', message: 'Sign in to hear your own words.' }, { status: 401 });
  }

  const supabase = createServiceRoleClient();
  // A finished clip saved before tuning existed (effects already in it): still good when nothing is tuned.
  if (!tune && !text) {
    const { data: { publicUrl: finishedUrl } } = supabase.storage
      .from('chat-attachments')
      .getPublicUrl(`voice-samples/v${voice.sampleVersion ?? 1}-${voice.id}-${locale}.wav`);
    const finished = await fetch(finishedUrl, { method: 'HEAD' }).catch(() => null);
    if (finished?.ok) return NextResponse.redirect(finishedUrl, { status: 302 });
  }
  // The plain recording (WAV, no effects). sampleVersion changes when the words, Gemini voice or style change.
  const textKey = text ? `-t${createHash('sha256').update(text).digest('hex').slice(0, 16)}` : '';
  const path = `voice-samples/raw-v${voice.sampleVersion ?? 1}-${voice.id}-${locale}${textKey}.wav`;
  const { data: { publicUrl } } = supabase.storage.from('chat-attachments').getPublicUrl(path);

  let raw: Buffer | null = null;
  const cached = await fetch(publicUrl).catch(() => null);
  if (cached?.ok) {
    const file = Buffer.from(await cached.arrayBuffer());
    if (file.length > 44) raw = file.subarray(44);
  }
  let usedSample = false;
  if (!raw) {
    const words = text || (voice.sample?.[locale] ?? PROBOT_VOICE_SAMPLE[locale].replace('{name}', voice.name));
    raw = await synthesizeVoicePcm(words, locale, voice.id);
    if (raw) {
      await supabase.storage.from('chat-attachments').upload(path, wav(raw), { contentType: 'audio/wav', upsert: true }).catch(() => null);
    } else if (text) {
      // New words cannot be recorded today: the saved sample line, so the settings can still be heard.
      raw = await savedRecording(supabase, `voice-samples/raw-v${voice.sampleVersion ?? 1}-${voice.id}-${locale}.wav`);
      usedSample = Boolean(raw);
    }
    if (!raw) return NextResponse.json({ error: 'limit', message: "ProBot's voice has reached today's free limit." }, { status: 503 });
  }

  const audio = tunedVoiceWav(raw, voice.id, tune);
  return new NextResponse(new Uint8Array(audio), {
    status: 200,
    headers: {
      'Content-Type': 'audio/wav',
      // The sample stand-in is not cached, so the typed words play once they can be recorded.
      'Cache-Control': usedSample ? 'no-store' : 'public, max-age=3600',
      ...(usedSample ? { 'X-Probot-Sample': 'stand-in' } : {}),
    },
  });
}

async function savedRecording(supabase: ReturnType<typeof createServiceRoleClient>, path: string): Promise<Buffer | null> {
  const { data: { publicUrl } } = supabase.storage.from('chat-attachments').getPublicUrl(path);
  const response = await fetch(publicUrl).catch(() => null);
  if (!response?.ok) return null;
  const file = Buffer.from(await response.arrayBuffer());
  return file.length > 44 ? file.subarray(44) : null;
}

