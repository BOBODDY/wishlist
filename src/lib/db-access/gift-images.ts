import { randomUUID } from 'node:crypto';
import { and, eq, lt, notExists, sql } from 'drizzle-orm';
import { giftImages, gifts, type GiftImageRecord } from '../../db/schema';
import { UPLOADED_IMAGE_URL_PREFIX } from '../gift-input';
import type { Db } from './db';

export async function createGiftImage(
  db: Db,
  input: { contentType: string; data: Buffer },
): Promise<{ id: string }> {
  const [row] = await db
    .insert(giftImages)
    .values({
      id: randomUUID(),
      contentType: input.contentType,
      data: input.data,
    })
    .returning({ id: giftImages.id });
  return row;
}

export async function getGiftImage(
  db: Db,
  id: string,
): Promise<GiftImageRecord | null> {
  const [row] = await db
    .select()
    .from(giftImages)
    .where(eq(giftImages.id, id))
    .limit(1);
  return row ?? null;
}

export async function giftImageExists(db: Db, id: string): Promise<boolean> {
  const [row] = await db
    .select({ id: giftImages.id })
    .from(giftImages)
    .where(eq(giftImages.id, id))
    .limit(1);
  return Boolean(row);
}

export async function deleteGiftImageIfUnreferenced(
  db: Db,
  id: string,
): Promise<boolean> {
  const deleted = await db
    .delete(giftImages)
    .where(
      and(
        eq(giftImages.id, id),
        notExists(
          db
            .select({ one: sql`1` })
            .from(gifts)
            .where(eq(gifts.imageURL, `${UPLOADED_IMAGE_URL_PREFIX}${id}`)),
        ),
      ),
    )
    .returning({ id: giftImages.id });
  return deleted.length > 0;
}

export async function deleteOrphanedGiftImages(
  db: Db,
  olderThan: Date,
): Promise<string[]> {
  const deleted = await db
    .delete(giftImages)
    .where(
      and(
        lt(giftImages.createdAt, olderThan),
        notExists(
          db
            .select({ one: sql`1` })
            .from(gifts)
            .where(
              eq(
                gifts.imageURL,
                sql`${UPLOADED_IMAGE_URL_PREFIX} || ${giftImages.id}`,
              ),
            ),
        ),
      ),
    )
    .returning({ id: giftImages.id });
  return deleted.map((row) => row.id);
}
