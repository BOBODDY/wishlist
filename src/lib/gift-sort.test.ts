import { describe, expect, it } from 'vitest';
import type { Gift } from '@/db/schema';
import { sortGifts } from './gift-sort';

function gift(id: string, fields: Partial<Gift> = {}): Gift {
  return {
    id, name: id, description: null, estimatedPrice: null, imageURL: null,
    purchaseURL: null, tags: [], isClaimable: true, isClaimed: false,
    addedAt: new Date('2026-01-01T00:00:00Z'), ...fields,
  };
}

const ids = (gifts: Gift[]) => gifts.map((gift) => gift.id);

describe('sortGifts', () => {
  it.each([
    ['price-asc', ['free', 'cheap', 'expensive', 'blank', 'invalid', 'missing', 'claimed']],
    ['price-desc', ['expensive', 'cheap', 'free', 'blank', 'invalid', 'missing', 'claimed']],
  ])('sorts numeric prices, keeps unknowns last, and preserves claim grouping (%s)', (sort, expected) => {
    const gifts = [
      gift('expensive', { estimatedPrice: '100' }),
      gift('missing'),
      gift('cheap', { estimatedPrice: ' 9.50 ' }),
      gift('free', { estimatedPrice: '0' }),
      gift('blank', { estimatedPrice: ' ' }),
      gift('invalid', { estimatedPrice: 'unknown' }),
      gift('claimed', { estimatedPrice: '1', isClaimed: true }),
    ];
    const original = ids(gifts);
    expect(ids(sortGifts(gifts, sort as string))).toEqual(expected);
    expect(ids(gifts)).toEqual(original);
  });

  it.each([
    ['date-asc', ['old', 'new', 'claimed']],
    ['date-desc', ['new', 'old', 'claimed']],
  ])('sorts creation timestamps rather than IDs (%s)', (sort, expected) => {
    const gifts = [
      gift('new', { addedAt: new Date('2026-11-29T12:00:00Z') }),
      gift('old', { addedAt: new Date('2025-01-01T00:00:00Z') }),
      gift('claimed', { addedAt: new Date('2027-01-01T00:00:00Z'), isClaimed: true }),
    ];
    expect(ids(sortGifts(gifts, sort as string))).toEqual(expected);
  });

  it.each([
    ['name-asc', ['b', 'c', 'a']],
    ['name-desc', ['a', 'c', 'b']],
  ])('sorts names case-insensitively with natural numbers (%s)', (sort, expected) => {
    const gifts = [gift('a', { name: 'zebra' }), gift('c', { name: 'Book 10' }), gift('b', { name: 'book 2' })];
    expect(ids(sortGifts(gifts, sort as string))).toEqual(expected);
  });

  it('uses stable ID ties for imported dates and preserves the database default order', () => {
    const gifts = [gift('b'), gift('a')];
    expect(ids(sortGifts(gifts, 'date-desc'))).toEqual(['a', 'b']);
    expect(ids(sortGifts(gifts, 'default'))).toEqual(['b', 'a']);
    expect(ids(sortGifts(gifts, 'invalid'))).toEqual(['b', 'a']);
  });
});
