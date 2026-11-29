import Link from 'next/link';
import { connection } from 'next/server';
import { GiftCard } from '@/components/gift-card';
import { GiftSortControl } from '@/components/gift-sort-control';
import { SiteHeader } from '@/components/site-header';
import { db } from '@/db';
import { listGifts } from '@/lib/db-access/gifts';
import { giftSortOptions, sortGifts } from '@/lib/gift-sort';

export default async function WishlistPage({
  searchParams,
}: {
  searchParams: Promise<{ tag?: string | string[]; untagged?: string | string[]; sort?: string | string[] }>;
}) {
  await connection();
  const gifts = await listGifts(db);
  const query = await searchParams;
  const selectedTag = typeof query.tag === 'string' ? query.tag.trim().replace(/\s+/g, ' ').toLowerCase() : '';
  const showUntagged = !selectedTag && query.untagged === '1';
  const sort = giftSortOptions.find((option) => option.value === query.sort)?.value ?? 'default';
  const sortQuery = sort === 'default' ? {} : { sort };
  const sortedGifts = sortGifts(gifts, sort);
  const tagCounts = new Map<string, number>();
  let untaggedCount = 0;
  for (const gift of gifts) {
    if (gift.tags.length === 0) untaggedCount++;
    for (const tag of gift.tags) {
      tagCounts.set(tag, (tagCounts.get(tag) ?? 0) + 1);
    }
  }
  const visibleGifts = selectedTag
    ? sortedGifts.filter((gift) => gift.tags.includes(selectedTag))
    : showUntagged ? sortedGifts.filter((gift) => gift.tags.length === 0) : sortedGifts;

  return (
    <>
      <SiteHeader currentPath="/" />
      <main id="main-content" tabIndex={-1} className="page-container">
        <div className="page-hero">
          <div className="page-hero-copy">
            <h1 className="page-title">Nick&apos;s Gift List</h1>
            <p className="page-subtitle">A few things I&apos;d love.</p>
          </div>
          <Link href="/new.html" className="btn-primary">
            Add gift
          </Link>
        </div>

        {gifts.length > 0 ? (
          <section className="gift-filters" aria-labelledby="filter-heading">
            <h2 id="filter-heading" className="filter-heading">Browse by tag</h2>
            <nav className="filter-options" aria-label="Filter gifts by tag">
              <Link href={{ pathname: '/', query: sortQuery }} scroll={false} className="filter-chip" aria-current={!selectedTag && !showUntagged ? 'page' : undefined}>
                All gifts <span className="filter-count">{gifts.length}</span>
              </Link>
              {[...tagCounts].sort(([a], [b]) => a.localeCompare(b)).map(([tag, count]) => (
                <Link key={tag} href={{ pathname: '/', query: { ...sortQuery, tag } }} scroll={false} className="filter-chip" aria-current={selectedTag === tag ? 'page' : undefined}>
                  {tag} <span className="filter-count">{count}</span>
                </Link>
              ))}
              {untaggedCount > 0 || showUntagged ? (
                <Link href={{ pathname: '/', query: { ...sortQuery, untagged: '1' } }} scroll={false} className="filter-chip" aria-current={showUntagged ? 'page' : undefined}>
                  Untagged <span className="filter-count">{untaggedCount}</span>
                </Link>
              ) : null}
            </nav>
            <div className="list-controls">
              <p className="filter-summary" role="status">
                Showing {visibleGifts.length} of {gifts.length} gifts
                {selectedTag ? ` tagged “${selectedTag}”` : showUntagged ? ' without tags' : ''}
                <span className="sort-note">Claimed gifts stay at the end.</span>
              </p>
              <GiftSortControl value={sort} />
            </div>
          </section>
        ) : null}

        {gifts.length === 0 ? (
          <section className="status-panel surface">
            <h2 className="status-panel-title">No gifts yet</h2>
            <p className="status-panel-text">
              Start building the wishlist by adding a gift idea.
            </p>
            <Link href="/new.html" className="btn-primary">
              Add the first gift
            </Link>
          </section>
        ) : visibleGifts.length === 0 ? (
          <section className="status-panel surface">
            <h2 className="status-panel-title">No matching gifts</h2>
            <p className="status-panel-text">Try another tag or browse the whole wishlist.</p>
            <Link href={{ pathname: '/', query: sortQuery }} className="btn-secondary">Clear filter</Link>
          </section>
        ) : (
          <div className="gift-grid">
            {visibleGifts.map((gift) => (
              <GiftCard key={gift.id} gift={gift} />
            ))}
          </div>
        )}
      </main>
    </>
  );
}
