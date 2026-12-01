import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pickReviewUrl } from './review-url';

describe('pickReviewUrl', () => {
  it('prefers the Google review link when set', () => {
    assert.equal(
      pickReviewUrl({
        googleReviewUrl: 'https://g.page/r/CZxUl4YYquZzEBM/review',
        slug: 'acme-hardscape',
        baseUrl: 'https://hub.example',
      }),
      'https://g.page/r/CZxUl4YYquZzEBM/review'
    );
  });

  it('adds https when the Google link has no scheme', () => {
    assert.equal(
      pickReviewUrl({
        googleReviewUrl: 'g.page/r/CZxUl4YYquZzEBM/review',
        baseUrl: 'https://hub.example',
      }),
      'https://g.page/r/CZxUl4YYquZzEBM/review'
    );
  });

  it('falls back to the Hub feedback page when there is a slug', () => {
    assert.equal(
      pickReviewUrl({
        slug: 'acme-hardscape',
        baseUrl: 'https://hub.example',
        locale: 'es',
      }),
      'https://hub.example/es/business/acme-hardscape/feedback'
    );
  });

  it('returns null when neither Google nor slug is set', () => {
    assert.equal(pickReviewUrl({ baseUrl: 'https://hub.example' }), null);
  });
});
