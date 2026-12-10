import { createHash, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { db } from '@/db';
import { deleteOrphanedGiftImages } from '@/lib/db-access/gift-images';
import { ORPHAN_IMAGE_MAX_AGE_MS } from '@/lib/image-upload';

export const dynamic = 'force-dynamic';

function isAuthorizedCronRequest(authorization: string | null, secret: string): boolean {
  if (!authorization?.startsWith('Bearer ')) {
    return false;
  }
  const token = authorization.slice('Bearer '.length);
  if (!token) {
    return false;
  }

  const expected = createHash('sha256').update(secret).digest();
  const received = createHash('sha256').update(token).digest();
  return timingSafeEqual(expected, received);
}

export async function GET(request: Request): Promise<Response> {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: 'Cron secret not configured.' },
      { status: 503 },
    );
  }

  if (!isAuthorizedCronRequest(request.headers.get('authorization'), secret)) {
    return NextResponse.json(
      { ok: false, error: 'Unauthorized.' },
      { status: 401 },
    );
  }

  try {
    const cutoff = new Date(Date.now() - ORPHAN_IMAGE_MAX_AGE_MS);
    const deletedIds = await deleteOrphanedGiftImages(db, cutoff);
    return NextResponse.json(
      { ok: true, deletedCount: deletedIds.length },
      { status: 200 },
    );
  } catch (err) {
    console.error('Failed to clean up orphaned images:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not clean up orphaned images.' },
      { status: 500 },
    );
  }
}
