import { after } from 'next/server';
import { CALL_LINES, callLang } from '@/lib/voice/call-script';
import { brandedEmail, hubEmailBrand } from '@/lib/email/branded-layout';
import { getResendClient, getResendFromEmail } from '@/lib/utils/resend';
import { sendAdminPushNotification } from '@/lib/services/pushNotificationService';
import { getCall, updateCall } from '@/lib/voice/calls';
import { speakablePhone, twiml, twimlResponse } from '@/lib/voice/twilio';
import { forbidden, readTwilio, say } from '@/lib/voice/webhook';

export const dynamic = 'force-dynamic';

/** Twilio: a voicemail was recorded. The Hub admin gets an email with the recording link and a push. */
export async function POST(request: Request) {
  const twilio = await readTwilio(request);
  if (!twilio) return forbidden();
  const { params, url } = twilio;
  const lang = callLang(new URL(url).searchParams.get('lang'));
  const recording = params.RecordingUrl ?? '';
  const seconds = Number(params.RecordingDuration ?? '0');
  const callSid = params.CallSid ?? '';

  if (recording && seconds > 0) {
    after(async () => {
      const call = callSid ? await getCall(callSid) : null;
      const from = params.From ? speakablePhone(params.From) : 'an unknown number';
      const who = call?.choices?.find((item) => item.userId === call.user_id);
      const name = who ? ` (${who.businessName ?? who.firstName})` : '';
      const adminEmail = process.env.ADMIN_EMAIL?.trim();
      if (adminEmail) {
        try {
          await getResendClient().emails.send({
            from: getResendFromEmail(),
            to: adminEmail,
            subject: `New voicemail from ${from}${name}`,
            html: brandedEmail({
              brand: hubEmailBrand(),
              heading: 'New voicemail on the Hub line',
              paragraphs: [
                `From ${from}${name}, ${seconds} seconds.`,
                `Listen: ${recording}.mp3`,
              ],
            }),
          });
        } catch (error) {
          console.error('[voice] voicemail email failed', error instanceof Error ? error.message : error);
        }
      }
      await sendAdminPushNotification('New voicemail', `From ${from}${name}, ${seconds}s`, '/admin/chat').catch(() => undefined);
      if (callSid) await updateCall(callSid, { status: 'ended', ended_at: new Date().toISOString() });
    });
  }
  return twimlResponse(say(lang, CALL_LINES[lang].voicemailThanks), twiml.hangup());
}
