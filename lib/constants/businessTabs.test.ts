import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { normalizeBusinessTabOrder, reorderVisibleTabs } from './businessTabs';

describe('business tab order', () => {
  it('fills missing tabs and drops unknown ids', () => {
    assert.deepEqual(normalizeBusinessTabOrder(['images', 'about', 'nope', 'images']), [
      'images',
      'about',
      'contact',
      'probooking',
      'hours',
      'services',
      'products',
      'properties',
      'trades',
      'links',
    ]);
  });

  it('puts ProBooking just before Hours in an order saved before it existed', () => {
    assert.deepEqual(normalizeBusinessTabOrder(['about', 'images', 'hours', 'contact', 'services', 'links']).slice(0, 4), [
      'about',
      'images',
      'probooking',
      'hours',
    ]);
  });

  it('keeps ProBooking where the pro moved it', () => {
    const order = normalizeBusinessTabOrder(['contact', 'hours', 'about', 'probooking']);
    assert.deepEqual(order.slice(0, 4), ['contact', 'hours', 'about', 'probooking']);
  });

  it('keeps hidden tabs in place while visible tabs move', () => {
    const full = normalizeBusinessTabOrder(['contact', 'hours', 'services', 'links', 'images', 'about']);
    const hidden = new Set(['services', 'products', 'properties', 'trades']);
    const visible = full.filter((tab) => !hidden.has(tab));
    const images = visible.indexOf('images');
    const links = visible.indexOf('links');
    assert.deepEqual(reorderVisibleTabs(full, visible, images, links), [
      'contact',
      'probooking',
      'hours',
      'services',
      'images',
      'links',
      'about',
      'products',
      'properties',
      'trades',
    ]);
  });
});
