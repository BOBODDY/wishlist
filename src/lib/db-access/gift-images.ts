import { randomUUID } from 'node:crypto';
import { and, eq, lt, notExists, or, sql } from 'drizzle-orm';
import { giftImages, gifts, type GiftImageRecord } from '../../db/schema';
import { UPLOADED_IMAGE_URL_PREFIX, uploadedImageIdFromURL } from '../gift-input';
import type { Db } from './db';

export class UploadedImageNotFoundError extends Error {
  constructor() {
    super('Uploaded image was not found. Please upload it again.');
  }
}

async function withGiftImageLock<T>(db: Db, operation: (tx: Db) => Promise<T>): Promise<T> {
  return db.transaction(async (tx) => {
    // Reference checks/writes and cleanup share this transaction-scoped lock.
    // Keep acquisition separate so subsequent queries see the preceding commit.
    await tx.execute(sql`select pg_advisory_xact_lock(1734960756, 1768776039)`);
    return operation(tx);
  }, { isolationLevel: 'read committed' });
}

export async function withGiftImageReference<T>(
  db: Db,
  imageURL: string | null,
  operation: (tx: Db) => Promise<T>,
): Promise<T> {
  const imageId = uploadedImageIdFromURL(imageURL);
  if (!imageId) return operation(db);
  return withGiftImageLock(db, async (tx) => {
    if (!(await giftImageExists(tx, imageId))) {
      throw new UploadedImageNotFoundError();
    }
    return operation(tx);
  });
}

function imageIsReferenced(db: Db) {
  return db.select({ one: sql`1` }).from(gifts).where(or(
    eq(gifts.imageURL, sql`${UPLOADED_IMAGE_URL_PREFIX} || ${giftImages.id}`),
    // Retain legacy absolute references, including URLs from former deployment hosts.
    sql`${gifts.imageURL} ~* ('^https?://[^/]+/api/images/' || ${giftImages.id} || '([?#].*)?$')`,
  ));
}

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
  return withGiftImageLock(db, async (tx) => {
    const deleted = await tx
      .delete(giftImages)
      .where(and(eq(giftImages.id, id), notExists(imageIsReferenced(tx))))
      .returning({ id: giftImages.id });
    return deleted.length > 0;
  });
}

export async function deleteOrphanedGiftImages(
  db: Db,
  olderThan: Date,
): Promise<string[]> {
  return withGiftImageLock(db, async (tx) => {
    const deleted = await tx
      .delete(giftImages)
      .where(and(lt(giftImages.createdAt, olderThan), notExists(imageIsReferenced(tx))))
      .returning({ id: giftImages.id });
    return deleted.map((row) => row.id);
  });
}
