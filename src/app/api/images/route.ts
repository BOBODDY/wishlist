import { NextResponse } from 'next/server';
import { db } from '@/db';
import { hasAddGiftAccess } from '@/lib/add-gift-auth';
import { createGiftImage } from '@/lib/db-access/gift-images';
import { UPLOADED_IMAGE_URL_PREFIX } from '@/lib/gift-input';
import { MAX_IMAGE_BYTES, validateImageBytes } from '@/lib/image-upload';

export async function POST(request: Request): Promise<Response> {
  if (!(await hasAddGiftAccess())) {
    return NextResponse.json(
      { ok: false, error: 'Please log in before uploading an image.' },
      { status: 401 },
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { ok: false, error: 'Invalid upload request.' },
      { status: 400 },
    );
  }

  const file = formData.get('file');
  if (!(file instanceof Blob)) {
    return NextResponse.json(
      { ok: false, error: 'Please choose an image file to upload.' },
      { status: 400 },
    );
  }

  if (file.size === 0) {
    return NextResponse.json(
      { ok: false, error: 'Image file is empty.' },
      { status: 400 },
    );
  }

  if (file.size > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { ok: false, error: 'Image must be 4 MB or smaller.' },
      { status: 413 },
    );
  }

  const data = Buffer.from(await file.arrayBuffer());
  const validation = validateImageBytes(data);
  if (!validation.ok) {
    return NextResponse.json(
      { ok: false, error: validation.error },
      { status: data.byteLength > MAX_IMAGE_BYTES ? 413 : 400 },
    );
  }

  try {
    const { id } = await createGiftImage(db, {
      contentType: validation.contentType,
      data,
    });
    return NextResponse.json(
      { ok: true, id, url: `${UPLOADED_IMAGE_URL_PREFIX}${id}` },
      { status: 201 },
    );
  } catch (err) {
    console.error('Failed to upload image:', err);
    return NextResponse.json(
      { ok: false, error: 'Could not upload image. Try again.' },
      { status: 500 },
    );
  }
}
