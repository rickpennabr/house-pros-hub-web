import { getCall, updateCall } from '@/lib/voice/calls';
import { forbidden, readTwilio } from '@/lib/voice/webhook';

export const dynamic = 'force-dynamic';

/**
 * Twilio status callback (set on the number): the call ended. Closes the row, so a verified session
 * can never be used again; a hang-up during the PIN is marked abandoned.
 */
export async function POST(request: Request) {
  const twilio = await readTwilio(request);
  if (!twilio) return forbidden();
  const { params } = twilio;
  if (params.CallStatus !== 'completed' && params.CallStatus !== 'busy' && params.CallStatus !== 'failed' && params.CallStatus !== 'no-answer' && params.CallStatus !== 'canceled') {
    return new Response(null, { status: 204 });
  }
  const call = params.CallSid ? await getCall(params.CallSid) : null;
  if (call && !call.ended_at) {
    const status = call.status === 'verifying' || call.status === 'choosing' || call.status === 'ringing' ? 'abandoned' : call.status === 'verified' ? 'ended' : call.status;
    await updateCall(call.call_sid, { status, ended_at: new Date().toISOString(), pending: null });
  }
  return new Response(null, { status: 204 });
}
