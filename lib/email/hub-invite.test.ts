import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hubInviteFor, withHubInvite } from './hub-invite';

const base = { businessName: 'Santos & Sons', locale: 'en', baseUrl: 'https://houseproshub.com' };

test('customers not on the Hub get the Join invite with a QR to sign up', () => {
  const invite = hubInviteFor({ ...base, portalUserId: null });
  assert.equal(invite.member, false);
  assert.match(invite.url, /\/en\/signup\?role=customer/);
  assert.match(invite.qrImageUrl ?? '', /kind=join/);
  const html = withHubInvite('<html><body><p>Invoice</p></body></html>', invite);
  assert.match(html, /Join the Hub free/);
  assert.match(html, /Santos &amp; Sons/);
  assert.ok(html.indexOf('Join the Hub free') < html.indexOf('</body>'));
});

test('customers on the Hub are sent to My Places', () => {
  const invite = hubInviteFor({ ...base, portalUserId: 'user-1' });
  assert.equal(invite.member, true);
  assert.match(invite.url, /\/en\/myplaces$/);
  assert.match(withHubInvite('<body></body>', invite), /Open My Places/);
});

test('no invite leaves the email as it was', () => {
  assert.equal(withHubInvite('<body>x</body>', null), '<body>x</body>');
});
