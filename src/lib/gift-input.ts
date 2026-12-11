export type NewGift = {
  name: string;
  description: string | null;
  imageURL: string | null;
  purchaseURL: string | null;
  estimatedPrice: string | null;
  isClaimable: boolean;
  tags: string[];
};

export type GiftActionResult = { ok: true } | { ok: false; error: string };

export type ParseGiftInputResult =
  | { ok: true; value: NewGift }
  | { ok: false; error: string };

const DECIMAL_NUMBER_PATTERN = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

export const UPLOADED_IMAGE_URL_PREFIX = '/api/images/';

const UPLOADED_IMAGE_URL_PATTERN =
  /^\/api\/images\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

export function safeWebURL(value: string | null): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return trimmed;
  } catch {
    return null;
  }
}

export function uploadedImageIdFromURL(value: string | null): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const match = UPLOADED_IMAGE_URL_PATTERN.exec(trimmed);
  return match ? match[1].toLowerCase() : null;
}

export function safeImageURL(value: string | null, origin?: string): string | null {
  const imageId = uploadedImageIdFromURL(value);
  if (imageId) {
    return `${UPLOADED_IMAGE_URL_PREFIX}${imageId}`;
  }
  const webURL = safeWebURL(value);
  if (webURL && origin) {
    const url = new URL(webURL);
    const localImageId = url.origin === origin ? uploadedImageIdFromURL(url.pathname) : null;
    if (localImageId) {
      return `${UPLOADED_IMAGE_URL_PREFIX}${localImageId}`;
    }
  }
  return webURL;
}

export function parseGiftInput(input: unknown, origin?: string): ParseGiftInputResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return { ok: false, error: 'Invalid gift data.' };
  }

  const record = input as Record<string, unknown>;
  if (
    typeof record.name !== 'string' ||
    typeof record.description !== 'string' ||
    typeof record.imageURL !== 'string' ||
    typeof record.purchaseURL !== 'string' ||
    typeof record.estimatedPrice !== 'string' ||
    typeof record.tags !== 'string' ||
    typeof record.isClaimable !== 'boolean'
  ) {
    return { ok: false, error: 'Invalid gift data.' };
  }

  const name = record.name.trim();
  if (!name) {
    return { ok: false, error: 'Gift name is required.' };
  }

  const description = record.description.trim() || null;
  const tags = [...new Set(
    record.tags.split(',').map((tag) => tag.trim().replace(/\s+/g, ' ').toLowerCase()).filter(Boolean),
  )];
  if (tags.length > 8 || tags.some((tag) => tag.length > 40)) {
    return { ok: false, error: 'Use up to 8 tags, with at most 40 characters each.' };
  }

  const rawImageURL = record.imageURL.trim();
  let imageURL: string | null = null;
  if (rawImageURL) {
    imageURL = safeImageURL(rawImageURL, origin);
    if (!imageURL) {
      return { ok: false, error: 'Image URL must use http, https, or an uploaded image.' };
    }
  }

  const rawPurchaseURL = record.purchaseURL.trim();
  let purchaseURL: string | null = null;
  if (rawPurchaseURL) {
    purchaseURL = safeWebURL(rawPurchaseURL);
    if (!purchaseURL) {
      return { ok: false, error: 'Purchase URL must use http or https.' };
    }
  }

  const rawEstimatedPrice = record.estimatedPrice.trim();
  let estimatedPrice: string | null = null;
  if (rawEstimatedPrice) {
    if (
      !DECIMAL_NUMBER_PATTERN.test(rawEstimatedPrice) ||
      !Number.isFinite(Number(rawEstimatedPrice))
    ) {
      return { ok: false, error: 'Estimated price must be a number.' };
    }
    estimatedPrice = rawEstimatedPrice;
  }

  return {
    ok: true,
    value: {
      name,
      description,
      imageURL,
      purchaseURL,
      estimatedPrice,
      isClaimable: record.isClaimable,
      tags,
    },
  };
}
