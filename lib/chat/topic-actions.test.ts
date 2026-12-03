import { test } from 'node:test'
import assert from 'node:assert/strict'
import { docsLinksFromBody, topicAudience, topicLinks } from './topic-actions'
import { ANSWER_LINK_HREF, parseAgentPayload } from './proagent-policy'

const overview =
  'House Pros Hub is your place to find and hire trusted local home-service pros, request free estimates, and keep all your home records organized in one spot. Pros can also run their business with estimates, invoices and scheduling.'

test('a guest asking what the Hub does gets homeowner buttons', () => {
  const links = topicLinks({ question: 'what can i do at the hub?', reply: overview, audience: 'guest', locale: 'en' })
  assert.deepEqual(links.map((link) => link.href), ['/businesslist', '/estimate', '/myplaces', '/business/add'])
  assert.equal(links[1].label, 'Request a free estimate')
})

test('a pro talking about estimates gets their Estimates screen, not the homeowner form', () => {
  const links = topicLinks({ question: 'how do estimates work?', reply: 'You build an estimate in ProQuote.', audience: 'pro', locale: 'es' })
  assert.deepEqual(links, [{ label: 'Estimados', href: '/crm/estimates' }])
})

test('a customer asking about a bill goes to My Places', () => {
  const links = topicLinks({ question: 'where is my invoice?', reply: 'Your invoice is on your place.', audience: 'customer' })
  assert.equal(links[0].href, '/myplaces')
})

test('buttons already on the answer are not repeated and count toward the limit', () => {
  const existing = [{ label: 'Estimates', href: '/crm/estimates' }, { label: 'Invoices', href: '/crm/invoices' }, { label: 'Calendar', href: '/crm/calendar' }]
  const links = topicLinks({ question: 'estimates and invoices', reply: 'Your customers and projects.', audience: 'pro', existing })
  assert.equal(links.length, 1)
  assert.equal(links[0].href, '/crm/customers')
})

test('an answer about nothing in the Hub gets no buttons', () => {
  assert.deepEqual(topicLinks({ question: 'thanks', reply: 'Anytime!', audience: 'guest' }), [])
})

test('a docs path in the answer becomes a button and leaves the text', () => {
  const out = docsLinksFromBody('If you ever want a walkthrough, check out our guide at /docs.', 'en')
  assert.equal(out.body, 'If you ever want a walkthrough, check out our guide at **Hub Docs**.')
  assert.deepEqual(out.links, [{ label: 'Hub Docs', href: '/docs' }])
})

test('who is asking', () => {
  assert.equal(topicAudience({}), 'guest')
  assert.equal(topicAudience({ signedIn: true }), 'customer')
  assert.equal(topicAudience({ signedIn: true, business: true }), 'pro')
  assert.equal(topicAudience({ isAdmin: true, signedIn: true }), 'admin')
})

test('saved answers keep public page buttons and drop anything else', () => {
  for (const href of ['/estimate', '/quick-repair', '/businesslist', '/myplaces', '/docs', '/docs/crm/contacts', '/crm/estimates']) {
    assert.equal(ANSWER_LINK_HREF.test(href), true, href)
  }
  const payload = parseAgentPayload({
    links: [
      { label: 'Ok', href: '/estimate' },
      { label: 'Bad', href: 'https://evil.example' },
      { label: 'Bad', href: '//evil.example' },
    ],
  })
  assert.deepEqual(payload?.links, [{ label: 'Ok', href: '/estimate' }])
})

test('morning cards survive loading the chat (their buttons need the card)', () => {
  const payload = parseAgentPayload({
    followup: {
      followupId: 'f1', kind: 'estimate_waiting', documentId: 'e1', documentNumber: '#EST-1', customerName: 'Bruce',
      customerPhone: null, amountCents: 670225, waitingDays: 3, followedUpBefore: false, status: 'open', locale: 'en',
    },
    morningBrief: { date: '2026-12-03', locale: 'en' },
  })
  assert.equal(payload?.followup?.followupId, 'f1')
  assert.equal(payload?.followup?.amountCents, 670225)
  assert.deepEqual(payload?.morningBrief, { date: '2026-12-03', locale: 'en' })
  assert.equal(parseAgentPayload({ followup: { followupId: 'x', kind: 'nope', documentId: 'd', status: 'open' } }), null)
})
