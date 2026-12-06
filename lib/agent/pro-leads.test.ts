import { test } from 'node:test';
import assert from 'node:assert/strict';
import { budgetInUsd, jobRequestCard, jobRequestSummary, matchJobRequests } from './pro-leads';
import { proOpenAiTools, PRO_TOOL_NAMES } from './pro-tools';
import { proActionOpenAiTools } from './pro-actions';
import type { OpenLead } from '@/lib/leads/referrals';

const TZ = 'America/Los_Angeles';
/** Some ICU versions put a narrow no-break space before AM/PM. */
const plain = (value: unknown) => JSON.parse(JSON.stringify(value).replace(/\\u202f| /g, ' '));

const PATIO: OpenLead = {
  referralId: 'r-patio',
  projectType: 'Paver patio',
  area: 'Henderson, NV 89012',
  description: 'Backyard patio about 400 sq ft, call me at 702 555 1234 after 5',
  budget: '$10k–$25k',
  timeline: 'Within a month',
  photoCount: 3,
  status: 'offered',
  createdAt: '2026-12-05T22:00:00Z',
  expiresAt: '2026-12-07T22:00:00Z',
};
const POOL: OpenLead = {
  ...PATIO,
  referralId: 'r-pool',
  projectType: 'Repair',
  area: 'Las Vegas, NV 89101',
  description: 'Pool deck has cracks near the steps',
  budget: 'Not sure',
  photoCount: 0,
};

test('budgets also in plain dollars, so ProBot can say "$10,000"', () => {
  assert.equal(budgetInUsd('$10k–$25k'), '10000.00 USD to 25000.00 USD');
  assert.equal(budgetInUsd('Under $5k'), 'Under 5000.00 USD');
  assert.equal(budgetInUsd('Not sure'), null);
});

test('what ProBot reads: the project and area, no phone in the description, and when to answer by', () => {
  const summary = plain(jobRequestSummary(PATIO, TZ, new Date('2026-12-06T22:00:00Z')));
  assert.equal(summary.request, 'Paver patio · Henderson, NV 89012');
  assert.equal(summary.description, 'Backyard patio about 400 sq ft, call me at [private] after 5');
  assert.equal(summary.budgetUsd, '10000.00 USD to 25000.00 USD');
  assert.equal(summary.answerBy, 'Mon, Dec 7, 2:00 PM');
  assert.equal(summary.hoursLeft, 24);
  assert.equal(summary.photos, 3);
});

test('picking the request: by project, area or a word of the description; one request needs no words', () => {
  const ids = (which: string, leads = [PATIO, POOL]) => matchJobRequests(leads, which).map((lead) => lead.referralId);
  assert.deepEqual(ids('the patio one'), ['r-patio']);
  assert.deepEqual(ids('Las Vegas'), ['r-pool']);
  assert.deepEqual(ids('pool deck'), ['r-pool']);
  assert.deepEqual(ids('pavers'), ['r-patio']);
  assert.deepEqual(ids(''), ['r-patio', 'r-pool']);
  assert.deepEqual(ids('roof'), []);
});

test('accept and decline cards call the offer route; only accept opens Contacts', () => {
  const accept = plain(jobRequestCard(PATIO, 'accept', TZ));
  assert.equal(accept.kind, 'answer_job_request');
  assert.equal(accept.url, '/api/crm/leads/r-patio');
  assert.deepEqual(accept.body, { action: 'accept' });
  assert.equal(accept.openUrl, '/crm/customers');
  assert.deepEqual(accept.lines.slice(0, 2), ['Paver patio · Henderson, NV 89012', '$10k–$25k · Within a month']);
  assert.match(accept.lines[3], /Adds the customer to your contacts/);
  assert.equal(accept.lines[4], 'Answer by Mon, Dec 7, 2:00 PM');
  const decline = jobRequestCard(POOL, 'decline', TZ);
  assert.deepEqual(decline.body, { action: 'decline' });
  assert.equal(decline.openUrl, undefined);
  assert.match(decline.lines.join('\n'), /another pro/);
  // The description (with whatever the customer typed) stays off what ProBot says.
  assert.doesNotMatch(String(accept.say), /555/);
});

test('ProBot sees get_job_requests and answer_job_request', () => {
  assert.ok(PRO_TOOL_NAMES.includes('get_job_requests'));
  assert.ok(proOpenAiTools().some((tool) => tool.function.name === 'get_job_requests'));
  assert.ok(proActionOpenAiTools().some((tool) => tool.function.name === 'answer_job_request'));
});
