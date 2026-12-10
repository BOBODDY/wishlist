import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { giftImages, gifts } from '@/db/schema';
import { createTestDb, type TestDbHarness } from '@/db/test-harness';
import {
  createGiftImage,
  deleteGiftImageIfUnreferenced,
  deleteOrphanedGiftImages,
  getGiftImage,
  giftImageExists,
} from './gift-images';
import { createGift } from './gifts';

let harness: TestDbHarness;

beforeAll(async () => {
  harness = await createTestDb();
});

beforeEach(async () => {
  await harness.db.delete(gifts);
  await harness.db.delete(giftImages);
});

afterAll(async () => {
  await harness.close();
});

describe('gift-images db-access', () => {
  it('round-trips arbitrary binary bytea data and checks existence', async () => {
    const payload = Buffer.from(
      Array.from({ length: 256 }, (_, index) => index),
    );
    const { id } = await createGiftImage(harness.db, {
      contentType: 'image/png',
      data: payload,
    });

    expect(await giftImageExists(harness.db, id)).toBe(true);
    expect(await giftImageExists(harness.db, '00000000-0000-0000-0000-000000000000')).toBe(false);

    const fetched = await getGiftImage(harness.db, id);
    expect(fetched).not.toBeNull();
    expect(fetched?.contentType).toBe('image/png');
    expect(Buffer.isBuffer(fetched?.data)).toBe(true);
    expect(fetched?.data.equals(payload)).toBe(true);
  });

  it('deleteGiftImageIfUnreferenced removes only unreferenced images', async () => {
    const { id: unreferencedId } = await createGiftImage(harness.db, {
      contentType: 'image/jpeg',
      data: Buffer.from([0xff, 0xd8, 0xff]),
    });
    const { id: referencedId } = await createGiftImage(harness.db, {
      contentType: 'image/jpeg',
      data: Buffer.from([0xff, 0xd8, 0xff]),
    });

    await createGift(harness.db, {
      name: 'Photo Frame',
      description: null,
      imageURL: `/api/images/${referencedId}`,
      purchaseURL: null,
      estimatedPrice: null,
      isClaimable: false,
      tags: [],
    });

    expect(await deleteGiftImageIfUnreferenced(harness.db, referencedId)).toBe(false);
    expect(await giftImageExists(harness.db, referencedId)).toBe(true);

    expect(await deleteGiftImageIfUnreferenced(harness.db, unreferencedId)).toBe(true);
    expect(await giftImageExists(harness.db, unreferencedId)).toBe(false);
  });

  it('deleteOrphanedGiftImages sweeps only stale unreferenced rows and handles null gift imageURLs', async () => {
    const oldDate = new Date(Date.now() - 48 * 60 * 60 * 1000);
    const recentDate = new Date(Date.now() - 60 * 60 * 1000);
    const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

    const staleOrphanId = '11111111-1111-1111-1111-111111111111';
    const recentOrphanId = '22222222-2222-2222-2222-222222222222';
    const oldReferencedId = '33333333-3333-3333-3333-333333333333';

    await harness.db.insert(giftImages).values([
      {
        id: staleOrphanId,
        contentType: 'image/png',
        data: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        createdAt: oldDate,
      },
      {
        id: recentOrphanId,
        contentType: 'image/png',
        data: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        createdAt: recentDate,
      },
      {
        id: oldReferencedId,
        contentType: 'image/png',
        data: Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
        createdAt: oldDate,
      },
    ]);

    await createGift(harness.db, {
      name: 'Gift Without Image',
      description: null,
      imageURL: null,
      purchaseURL: null,
      estimatedPrice: null,
      isClaimable: false,
      tags: [],
    });
    await createGift(harness.db, {
      name: 'Gift With Old Uploaded Image',
      description: null,
      imageURL: `/api/images/${oldReferencedId}`,
      purchaseURL: null,
      estimatedPrice: null,
      isClaimable: false,
      tags: [],
    });

    const deleted = await deleteOrphanedGiftImages(harness.db, cutoff);
    expect(deleted).toEqual([staleOrphanId]);
    expect(await giftImageExists(harness.db, staleOrphanId)).toBe(false);
    expect(await giftImageExists(harness.db, recentOrphanId)).toBe(true);
    expect(await giftImageExists(harness.db, oldReferencedId)).toBe(true);
  });
});
