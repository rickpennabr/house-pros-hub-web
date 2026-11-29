import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dateInputValue, priceBoardExampleFor, promoExampleFor, promoTemplatesFor } from './promo-examples';

describe('promoExampleFor', () => {
  it('reads the trade from services when no trade is saved (The Paver Pro)', () => {
    assert.equal(promoExampleFor(['The Paver Pro', 'Pavers Installation', 'Turf Installation', 'HANDYMAN']).trade, 'Pavers');
  });
  it('uses the saved trade slug', () => {
    assert.equal(promoExampleFor(['plumber']).trade, 'Plumbing');
    assert.equal(promoExampleFor(['house_cleaner']).trade, 'Cleaning');
    assert.equal(promoExampleFor(['hvac_technician']).trade, 'HVAC');
  });
  it('falls back to painting when nothing matches or nothing is known', () => {
    assert.equal(promoExampleFor([]).trade, 'Painting');
    assert.equal(promoExampleFor([null, undefined, '']).trade, 'Painting');
    assert.equal(promoExampleFor(['Acme LLC']).trade, 'Painting');
  });
  it('matches word starts, not letters inside other words', () => {
    // "spa" must not match "space"; "tree" must not match "street".
    assert.equal(promoExampleFor(['Space Street Co']).trade, 'Painting');
  });
});

describe('dateInputValue', () => {
  it('formats a local date for a date input, days ahead', () => {
    assert.equal(dateInputValue(new Date(2026, 10, 27)), '2026-11-27');
    assert.equal(dateInputValue(new Date(2026, 10, 27), 35), '2027-01-01');
  });
});

describe('priceBoardExampleFor', () => {
  it('gives a landscaper Small / Medium / Large maintenance prices', () => {
    const board = priceBoardExampleFor(['landscaper']);
    assert.equal(board.trade, 'Turf & landscaping');
    assert.deepEqual(board.tiers.map((tier) => tier.price), ['$60', '$120', '$200']);
  });
  it('falls back to generic job prices for a trade with no price board', () => {
    const board = priceBoardExampleFor(['plumber']);
    assert.equal(board.trade, 'Plumbing');
    assert.equal(board.tiers[0].label, 'Small job');
  });
  it('returns fresh tiers each time so the form can edit them', () => {
    const first = priceBoardExampleFor(['landscaper']);
    first.tiers[0].price = '$1';
    assert.equal(priceBoardExampleFor(['landscaper']).tiers[0].price, '$60');
  });
});

describe('promoTemplatesFor', () => {
  it('matches the new trades before the general ones', () => {
    assert.equal(promoExampleFor(['Garage Door Repair', 'LiftMaster dealer']).trade, 'Garage doors');
    assert.equal(promoExampleFor(['Epoxy garage floor coatings']).trade, 'Garage floors');
    assert.equal(promoExampleFor(['Plantation shutters and blinds']).trade, 'Window coverings');
    assert.equal(promoExampleFor(['Patio covers', 'pergolas']).trade, 'Patio covers');
    assert.equal(promoExampleFor(['Custom iron security doors']).trade, 'Iron & gates');
    assert.equal(promoExampleFor(['Replacement windows']).trade, 'Windows & doors');
    assert.equal(promoExampleFor(['Whole house fan', 'attic fan']).trade, 'Skylights & fans');
    assert.equal(promoExampleFor(['Water softener installs']).trade, 'Water treatment');
    assert.equal(promoExampleFor(['Custom closets']).trade, 'Closets & storage');
    assert.equal(promoExampleFor(['Permanent lighting']).trade, 'Outdoor lighting');
  });
  it('lists this business first, then any-trade offers, then every other trade', () => {
    const list = promoTemplatesFor(['roofer']);
    assert.equal(list[0].trade, 'Roofing');
    assert.ok(list[0].forThisBusiness);
    const firstOther = list.findIndex((template) => !template.forThisBusiness);
    assert.equal(list[firstOther].trade, 'Any trade');
    assert.ok(list.some((template) => template.trade === 'Plumbing'));
  });
  it('gives every template a unique id, a name and an offer', () => {
    const list = promoTemplatesFor([]);
    assert.equal(new Set(list.map((template) => template.id)).size, list.length);
    assert.ok(list.length > 90);
    for (const template of list) {
      assert.ok(template.name && template.headline.length <= 80 && template.badge && template.days > 0, template.id);
    }
  });
});
