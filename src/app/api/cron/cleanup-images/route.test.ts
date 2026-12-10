import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { giftImages, gifts } from '@/db/schema';
import { createTestDb, type TestDbHarness } from '@/db/test-harness';
import { giftImageExists } from '@/lib/db-access/gift-images';
import { createGift } from '@/lib/db-access/gifts';
import { GET } from './route';

let harness: TestDbHarness;

vi.mock('@/db', () => ({
  get db() {
    return harness.db;
  },
}));

beforeAll(async () => {
  harness = await createTestDb();
});

beforeEach(async () => {
  await harness.db.delete(gifts);
  await harness.db.delete(giftImages);
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await harness.close();
});

describe('GET /api/cron/cleanup-images', () => {
  it('returns 503 when CRON_SECRET is not configured', async () => {
    vi.stubEnv('CRON_SECRET', '');
    const response = await GET(
      new Request('http://localhost:3000/api/cron/cleanup-images'),
    );
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      ok: false,
      error: 'Cron secret not configured.',
    });
  });

  it('returns 401 when authorization header is missing or invalid', async () => {
    vi.stubEnv('CRON_SECRET', 'cron-secret-value');

    const missing = await GET(
      new Request('http://localhost:3000/api/cron/cleanup-images'),
    );
    expect(missing.status).toBe(401);

    const wrongScheme = await GET(
      new Request('http://localhost:3000/api/cron/cleanup-images', {
        headers: { authorization: 'Basic cron-secret-value' },
      }),
    );
    expect(wrongScheme.status).toBe(401);

    const wrongToken = await GET(
      new Request('http://localhost:3000/api/cron/cleanup-images', {
        headers: { authorization: 'Bearer wrong-secret' },
      }),
    );
    expect(wrongToken.status).toBe(401);
  });

  it('deletes only stale unreferenced images and reports deletedCount', async () => {
    vi.stubEnv('CRON_SECRET', 'cron-secret-value');
    const oldDate = new Date(Date.now() - 30 * 60 * 60 * 1000);
    const freshDate = new Date(Date.now() - 60 * 60 * 1000);

    const staleId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
    const freshId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';
    const usedId = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

    await harness.db.insert(giftImages).values([
      {
        id: staleId,
        contentType: 'image/jpeg',
        data: Buffer.from([0xff, 0xd8, 0xff]),
        createdAt: oldDate,
      },
      {
        id: freshId,
        contentType: 'image/jpeg',
        data: Buffer.from([0xff, 0xd8, 0xff]),
        createdAt: freshDate,
      },
      {
        id: usedId,
        contentType: 'image/jpeg',
        data: Buffer.from([0xff, 0xd8, 0xff]),
        createdAt: oldDate,
      },
    ]);

    await createGift(harness.db, {
      name: 'Used Gift',
      description: null,
      imageURL: `/api/images/${usedId}`,
      purchaseURL: null,
      estimatedPrice: null,
      isClaimable: false,
      tags: [],
    });

    const response = await GET(
      new Request('http://localhost:3000/api/cron/cleanup-images', {
        headers: { authorization: 'Bearer cron-secret-value' },
      }),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, deletedCount: 1 });
    expect(await giftImageExists(harness.db, staleId)).toBe(false);
    expect(await giftImageExists(harness.db, freshId)).toBe(true);
    expect(await giftImageExists(harness.db, usedId)).toBe(true);
  });
});
