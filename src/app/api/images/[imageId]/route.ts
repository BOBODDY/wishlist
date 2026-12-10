import { db } from '@/db';
import { getGiftImage } from '@/lib/db-access/gift-images';
import { UUID_PATTERN } from '@/lib/image-upload';

export async function GET(
  _request: Request,
  context: { params: Promise<{ imageId: string }> },
): Promise<Response> {
  const { imageId } = await context.params;
  if (!UUID_PATTERN.test(imageId)) {
    return new Response('Not found', { status: 404 });
  }

  const image = await getGiftImage(db, imageId.toLowerCase());
  if (!image) {
    return new Response('Not found', { status: 404 });
  }

  return new Response(new Uint8Array(image.data), {
    status: 200,
    headers: {
      'Content-Type': image.contentType,
      'Content-Length': String(image.data.byteLength),
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
    },
  });
}
