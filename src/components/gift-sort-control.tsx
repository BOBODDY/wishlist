'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { giftSortOptions } from '@/lib/gift-sort';

export function GiftSortControl({ value }: { value: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();

  return (
    <div className="sort-control" aria-busy={isPending}>
      <label htmlFor="gift-sort" className="form-label">Sort by</label>
      <select
        id="gift-sort"
        className="form-input"
        value={value}
        disabled={isPending}
        onChange={(event) => {
          const query = new URLSearchParams(window.location.search);
          if (event.target.value === 'default') query.delete('sort');
          else query.set('sort', event.target.value);
          startTransition(() => router.push(`/?${query}`, { scroll: false }));
        }}
      >
        {giftSortOptions.map((option) => (
          <option key={option.value} value={option.value}>{option.label}</option>
        ))}
      </select>
    </div>
  );
}
