import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withHubInviteForSending } from './hub-invite-send';
import { hubInviteFor } from './hub-invite';

test('the QR code travels inside the email as an inline picture', async () => {
  const invite = hubInviteFor({ portalUserId: null, businessName: 'The Paver Pro', locale: 'en', baseUrl: 'http://localhost:3000' });
  const mail = await withHubInviteForSending('<html><body>Invoice</body></html>', invite);
  assert.match(mail.html, /src="cid:hub-qr"/);
  assert.doesNotMatch(mail.html, /localhost/);
  assert.equal(mail.attachments?.[0].inlineContentId, 'hub-qr');
  assert.ok((mail.attachments?.[0].content.length ?? 0) > 100);
});

test('no invite: same email, no attachment', async () => {
  const mail = await withHubInviteForSending('<body>x</body>', null);
  assert.equal(mail.html, '<body>x</body>');
  assert.equal(mail.attachments, undefined);
});
