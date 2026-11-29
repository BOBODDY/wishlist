import type { Gift } from '@/db/schema';

export const giftSortOptions = [
  { value: 'default', label: 'Default order' },
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'date-desc', label: 'Date added: newest first' },
  { value: 'date-asc', label: 'Date added: oldest first' },
  { value: 'name-asc', label: 'Name: A–Z' },
  { value: 'name-desc', label: 'Name: Z–A' },
] as const;

export function sortGifts(gifts: Gift[], sort: string): Gift[] {
  const direction = sort.endsWith('-desc') ? -1 : 1;
  if (!giftSortOptions.some((option) => option.value === sort) || sort === 'default') return gifts;
  const names = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
  return [...gifts].sort((a, b) => {
    const claimed = Number(a.isClaimed) - Number(b.isClaimed);
    if (claimed) return claimed;

    let order = 0;
    if (sort === 'price-asc' || sort === 'price-desc') {
      const aPrice = priceValue(a.estimatedPrice);
      const bPrice = priceValue(b.estimatedPrice);
      // Unknown prices go last in either direction, not alongside free gifts.
      if (aPrice === null && bPrice !== null) return 1;
      if (aPrice !== null && bPrice === null) return -1;
      if (aPrice !== null && bPrice !== null) order = (aPrice - bPrice) * direction;
    } else if (sort === 'date-asc' || sort === 'date-desc') {
      order = (a.addedAt.getTime() - b.addedAt.getTime()) * direction;
    } else if (sort === 'name-asc' || sort === 'name-desc') {
      order = names.compare(a.name, b.name) * direction;
    }
    return order || a.id.localeCompare(b.id);
  });
}

function priceValue(value: string | null): number | null {
  if (!value?.trim()) return null;
  const price = Number(value);
  return Number.isFinite(price) ? price : null;
}
