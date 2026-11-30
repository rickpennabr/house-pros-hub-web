import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NO_EMAIL, parseSendChannels, sendOutcomeError, sentSummary } from './send-channels';

const both = { email: true, chat: true };

describe('parseSendChannels', () => {
  it('sends by email and chat by default', () => {
    assert.deepEqual(parseSendChannels(undefined), both);
  });
  it('keeps only the channels asked for', () => {
    assert.deepEqual(parseSendChannels(['email']), { email: true, chat: false });
    assert.deepEqual(parseSendChannels(['chat', 7]), { email: false, chat: true });
  });
});

describe('sendOutcomeError', () => {
  it('is fine when either channel got through', () => {
    assert.equal(sendOutcomeError({ sentTo: 'a@b.com', emailError: null, chat: { posted: false, reason: 'no_account' }, channels: both }), null);
    assert.equal(sendOutcomeError({ sentTo: null, emailError: NO_EMAIL, chat: { posted: true }, channels: both }), null);
  });
  it('says both are missing when there is no email and no Hub account', () => {
    const error = sendOutcomeError({ sentTo: null, emailError: NO_EMAIL, chat: { posted: false, reason: 'no_account' }, channels: both });
    assert.match(error ?? '', /no email and is not on the Hub/);
  });
  it('returns the email error for an email-only send', () => {
    const error = sendOutcomeError({ sentTo: null, emailError: NO_EMAIL, chat: null, channels: { email: true, chat: false } });
    assert.equal(error, NO_EMAIL);
  });
});

describe('sentSummary', () => {
  it('names every place it went', () => {
    assert.equal(sentSummary('Estimate', { sentTo: 'a@b.com', chat: true }), 'Estimate sent by email to a@b.com and in the Hub chat.');
    assert.equal(sentSummary('Invoice', { sentTo: 'a@b.com', chat: false }), 'Invoice sent by email to a@b.com.');
  });
  it('explains a missing email when only the chat got it', () => {
    assert.equal(
      sentSummary('Estimate', { sentTo: null, chat: true, emailError: NO_EMAIL }),
      'Estimate sent in the Hub chat. No email went out: Customer has no email address.'
    );
  });
});
