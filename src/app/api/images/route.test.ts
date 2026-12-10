import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { giftImages } from '@/db/schema';
import { createTestDb, type TestDbHarness } from '@/db/test-harness';
import { authenticateAddGift } from '@/lib/add-gift-auth';
import { MAX_IMAGE_BYTES } from '@/lib/image-upload';
import { GET } from './[imageId]/route';
import { POST } from './route';

const cookieValues = vi.hoisted(() => new Map<string, string>());
let harness: TestDbHarness;

vi.mock('server-only', () => ({}));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get(name: string) {
      const value = cookieValues.get(name);
      return value === undefined ? undefined : { value };
    },
    set(name: string, value: string) {
      cookieValues.set(name, value);
    },
  }),
}));
vi.mock('@/db', () => ({
  get db() {
    return harness.db;
  },
}));

const password = 'image-route-test-password';
const pngPayload = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

function uploadRequest(file: Blob | string | null): Request {
  const form = new FormData();
  if (file !== null) {
    form.set('file', file);
  }
  return new Request('http://localhost:3000/api/images', {
    method: 'POST',
    body: form,
  });
}

beforeAll(async () => {
  harness = await createTestDb();
});

beforeEach(async () => {
  await harness.db.delete(giftImages);
  cookieValues.clear();
  vi.clearAllMocks();
  vi.stubEnv('ADD_GIFT_PASSWORD', password);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

afterAll(async () => {
  await harness.close();
});

describe('POST /api/images & GET /api/images/[imageId]', () => {
  it('rejects unauthenticated uploads without inspecting the body', async () => {
    const badRequest = new Request('http://localhost:3000/api/images', {
      method: 'POST',
      body: 'not-multipart',
    });
    const response = await POST(badRequest);
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      ok: false,
      error: 'Please log in before uploading an image.',
    });
  });

  it('uploads a valid image and serves it publicly with immutable cache headers', async () => {
    await authenticateAddGift(password);
    const file = new File([pngPayload], 'photo.png', { type: 'image/png' });
    const uploadResponse = await POST(uploadRequest(file));

    expect(uploadResponse.status).toBe(201);
    const json = (await uploadResponse.json()) as {
      ok: boolean;
      id: string;
      url: string;
    };
    expect(json.ok).toBe(true);
    expect(json.url).toBe(`/api/images/${json.id}`);

    // Public GET must work without an auth cookie.
    cookieValues.clear();
    const getResponse = await GET(
      new Request(`http://localhost:3000/api/images/${json.id.toUpperCase()}`),
      { params: Promise.resolve({ imageId: json.id.toUpperCase() }) },
    );
    expect(getResponse.status).toBe(200);
    expect(getResponse.headers.get('Content-Type')).toBe('image/png');
    expect(getResponse.headers.get('Content-Length')).toBe(String(pngPayload.byteLength));
    expect(getResponse.headers.get('Cache-Control')).toBe(
      'public, max-age=31536000, immutable',
    );
    expect(getResponse.headers.get('X-Content-Type-Options')).toBe('nosniff');
    expect(getResponse.headers.get('Content-Disposition')).toBe('inline');

    const servedBytes = Buffer.from(await getResponse.arrayBuffer());
    expect(servedBytes.equals(pngPayload)).toBe(true);
  });

  it('rejects missing files, empty files, spoofed MIME types, and SVGs with 400', async () => {
    await authenticateAddGift(password);

    const missingResponse = await POST(uploadRequest(null));
    expect(missingResponse.status).toBe(400);

    const emptyResponse = await POST(
      uploadRequest(new File([], 'empty.png', { type: 'image/png' })),
    );
    expect(emptyResponse.status).toBe(400);
    expect(await emptyResponse.json()).toEqual({
      ok: false,
      error: 'Image file is empty.',
    });

    const spoofedResponse = await POST(
      uploadRequest(
        new File(['<svg><script>alert(1)</script></svg>'], 'evil.png', {
          type: 'image/png',
        }),
      ),
    );
    expect(spoofedResponse.status).toBe(400);
    expect(await spoofedResponse.json()).toEqual({
      ok: false,
      error: 'Unsupported image format. Use JPEG, PNG, WebP, or GIF.',
    });
  });

  it('rejects oversized uploads with 413', async () => {
    await authenticateAddGift(password);
    const oversized = new Uint8Array(MAX_IMAGE_BYTES + 1);
    oversized.set(pngPayload);
    const response = await POST(
      uploadRequest(new File([oversized], 'big.png', { type: 'image/png' })),
    );
    expect(response.status).toBe(413);
    expect(await response.json()).toEqual({
      ok: false,
      error: 'Image must be 4 MB or smaller.',
    });
  });

  it('returns 404 for malformed or missing image IDs without querying DB for invalid UUIDs', async () => {
    const selectSpy = vi.spyOn(harness.db, 'select');
    const malformed = await GET(new Request('http://localhost:3000/api/images/not-a-uuid'), {
      params: Promise.resolve({ imageId: 'not-a-uuid' }),
    });
    expect(malformed.status).toBe(404);
    expect(selectSpy).not.toHaveBeenCalled();

    const missing = await GET(
      new Request('http://localhost:3000/api/images/00000000-0000-0000-0000-000000000000'),
      { params: Promise.resolve({ imageId: '00000000-0000-0000-0000-000000000000' }) },
    );
    expect(missing.status).toBe(404);
  });
});
