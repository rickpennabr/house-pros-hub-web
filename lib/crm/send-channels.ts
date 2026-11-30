/** Where a CRM document goes when the pro sends it: email, the customer's Hub chat, or both. */
export interface SendChannels {
  email: boolean;
  chat: boolean;
}

/** Both by default; a list like ['email'] picks only those. */
export function parseSendChannels(value: unknown): SendChannels {
  if (!Array.isArray(value)) return { email: true, chat: true };
  const picked = value.filter((item): item is string => typeof item === 'string');
  return { email: picked.includes('email'), chat: picked.includes('chat') };
}

export const NO_EMAIL = 'Customer has no email address';

type ChatOutcome ={ posted: true } | { posted: false; reason: string } | null;

/** The error to return when nothing reached the customer, or null when at least one channel did. */
export function sendOutcomeError(params: {
  sentTo: string | null;
  emailError: string | null;
  chat: ChatOutcome;
  channels: SendChannels;
}): string | null {
  const { sentTo, emailError, chat, channels } = params;
  if (sentTo || chat?.posted) return null;
  const noAccount = Boolean(chat && !chat.posted && chat.reason === 'no_account');
  if (noAccount && emailError === NO_EMAIL) {
    return 'This customer has no email and is not on the Hub yet. Add their email to send it.';
  }
  if (channels.email && emailError) return emailError;
  if (chat && !chat.posted) {
    return chat.reason === 'no_account'
      ? 'This customer is not on the Hub yet, so there is no chat to send it to.'
      : 'Could not post it in the chat.';
  }
  return 'Nothing was sent';
}

/** The pro's confirmation line, e.g. "Estimate sent by email to a@b.com and in the Hub chat." */
export function sentSummary(
  doc: 'Estimate' | 'Invoice',
  result: { sentTo?: unknown; chat?: unknown; emailError?: unknown }
): string {
  const email = typeof result.sentTo === 'string' && result.sentTo ? result.sentTo : null;
  const chat = result.chat === true;
  const where =
    email && chat
      ? `by email to ${email} and in the Hub chat`
      : email
        ? `by email to ${email}`
        : chat
          ? 'in the Hub chat'
          : 'to your customer';
  const note =
    !email && chat && typeof result.emailError === 'string' && result.emailError
      ? ` No email went out: ${result.emailError.replace(/\.$/, '')}.`
      : '';
  return `${doc} sent ${where}.${note}`;
}
