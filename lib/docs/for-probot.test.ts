import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hubDocsBrief } from './for-probot';

test('the Hub brief teaches the Contacts steps and links the guide', () => {
  const brief = hubDocsBrief('en');
  assert.match(brief, /Open Contacts/);
  assert.match(brief, /\/en\/docs\/crm\/contacts/);
  assert.match(brief, /Screen: \/crm\/customers/);
  assert.equal(brief.includes('“'), false);
  assert.equal(brief.includes('”'), false);
});
