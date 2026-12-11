import { describe, expect, it } from 'vitest';
import {
  parseGiftInput,
  safeImageURL,
  safeWebURL,
  uploadedImageIdFromURL,
} from './gift-input';

const validInput = {
  name: 'Gift',
  description: '',
  imageURL: '',
  purchaseURL: '',
  estimatedPrice: '',
  tags: '',
  isClaimable: false,
};

describe('safeWebURL', () => {
  it('accepts absolute http and https URLs and rejects other schemes or malformed values', () => {
    expect(safeWebURL('https://example.com/item?id=1')).toBe(
      'https://example.com/item?id=1',
    );
    expect(safeWebURL('  http://127.0.0.1:3000/img.png  ')).toBe(
      'http://127.0.0.1:3000/img.png',
    );
    expect(safeWebURL(null)).toBeNull();
    expect(safeWebURL('')).toBeNull();
    expect(safeWebURL('   ')).toBeNull();
    expect(safeWebURL('javascript:alert(1)')).toBeNull();
    expect(safeWebURL('data:text/html,<script>alert(1)</script>')).toBeNull();
    expect(safeWebURL('ftp://example.com/file')).toBeNull();
    expect(safeWebURL('/relative/path')).toBeNull();
    expect(safeWebURL('not a url')).toBeNull();
  });
});

describe('uploadedImageIdFromURL & safeImageURL', () => {
  const uuid = '123e4567-e89b-12d3-a456-426614174000';

  it('extracts and normalizes UUIDs from uploaded image paths', () => {
    expect(uploadedImageIdFromURL(`/api/images/${uuid}`)).toBe(uuid);
    expect(uploadedImageIdFromURL(`  /api/images/${uuid.toUpperCase()}  `)).toBe(uuid);
    expect(uploadedImageIdFromURL('/api/images/not-a-uuid')).toBeNull();
    expect(uploadedImageIdFromURL('https://example.com/api/images/' + uuid)).toBeNull();
    expect(uploadedImageIdFromURL(null)).toBeNull();
  });

  it('accepts uploaded image paths and http/https URLs while rejecting unsafe schemes', () => {
    expect(safeImageURL(`/api/images/${uuid}`)).toBe(`/api/images/${uuid}`);
    expect(safeImageURL(`  /api/images/${uuid.toUpperCase()}  `)).toBe(`/api/images/${uuid}`);
    expect(safeImageURL('https://example.com/photo.jpg')).toBe('https://example.com/photo.jpg');
    expect(safeImageURL('/api/images/bad')).toBeNull();
    expect(safeImageURL('/other/path')).toBeNull();
    expect(safeImageURL('//evil.com/x.png')).toBeNull();
    expect(safeImageURL('javascript:alert(1)')).toBeNull();
    expect(safeImageURL('data:image/png;base64,AAAA')).toBeNull();
  });

  it('normalizes only same-origin uploaded URLs, including query strings and fragments', () => {
    const path = `/api/images/${uuid}`;
    expect(safeImageURL(`https://wishlist.example${path.toUpperCase()}?v=1#image`,
      'https://wishlist.example')).toBe(path);
    for (const origin of ['https://other.example', 'http://wishlist.example', 'https://wishlist.example:8443']) {
      const externalURL = `${origin}${path}?v=1#image`;
      expect(safeImageURL(externalURL, 'https://wishlist.example')).toBe(externalURL);
    }
    expect(safeImageURL(`http://localhost:3000${path}`, 'http://localhost:3000')).toBe(path);
    expect(safeImageURL(`https://wishlist.example${path}`)).toBe(`https://wishlist.example${path}`);
  });
});

describe('parseGiftInput', () => {
  it.each([null, 'string', [], {}])('rejects malformed input %j', (input) => {
    expect(parseGiftInput(input).ok).toBe(false);
  });

  it.each(['name', 'description', 'imageURL', 'purchaseURL', 'estimatedPrice', 'tags'])(
    'rejects non-string %s',
    (field) => {
      expect(parseGiftInput({ ...validInput, [field]: 25 }).ok).toBe(false);
    },
  );

  it.each([undefined, null, 'true', 'false', 'on', '', 0, 1, [], {}])(
    'rejects a non-boolean claimable flag %j',
    (isClaimable) => {
      expect(parseGiftInput({ ...validInput, isClaimable }).ok).toBe(false);
    },
  );

  it('requires the claimable flag even when all text fields are present', () => {
    const withoutFlag: Partial<typeof validInput> = { ...validInput };
    delete withoutFlag.isClaimable;
    expect(parseGiftInput(withoutFlag).ok).toBe(false);
  });

  it.each([false, true])('preserves the boolean claimable flag %s', (isClaimable) => {
    const result = parseGiftInput({ ...validInput, isClaimable });
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.isClaimable).toBe(isClaimable);
  });

  it('requires a non-empty trimmed gift name', () => {
    expect(parseGiftInput({ ...validInput, name: '   ' }).ok).toBe(false);
  });

  it('normalizes blank optional fields to null and strips unwhitelisted fields', () => {
    const result = parseGiftInput({
      ...validInput,
      name: '  Cast Iron Skillet  ',
      description: '   ',
      imageURL: '  ',
      estimatedPrice: '   ',
      id: 'attacker-id',
      isClaimed: true,
    });

    expect(result).toEqual({
      ok: true,
      value: {
        name: 'Cast Iron Skillet',
        description: null,
        imageURL: null,
        purchaseURL: null,
        estimatedPrice: null,
        isClaimable: false,
        tags: [],
      },
    });
  });

  it('normalizes case and whitespace, deduplicates tags, and removes empty entries', () => {
    expect(parseGiftInput({ ...validInput, tags: ' Books, ,books, Tabletop   Games, PHOTOGRAPHY, ' })).toMatchObject({
      ok: true,
      value: { tags: ['books', 'tabletop games', 'photography'] },
    });
    expect(parseGiftInput({ ...validInput, tags: ' , , ' })).toMatchObject({
      ok: true,
      value: { tags: [] },
    });
  });

  it('rejects oversized tags and too many distinct tags without truncating them', () => {
    expect(parseGiftInput({ ...validInput, tags: 'x'.repeat(41) }).ok).toBe(false);
    expect(parseGiftInput({ ...validInput, tags: 'a,b,c,d,e,f,g,h,i' }).ok).toBe(false);
    expect(parseGiftInput({ ...validInput, tags: `${'x'.repeat(40)},b,c,d,e,f,g,h` }).ok).toBe(true);
  });

  it.each(['imageURL', 'purchaseURL'])('rejects unsafe %s protocols', (field) => {
    expect(
      parseGiftInput({ ...validInput, [field]: 'javascript:alert(1)' }).ok,
    ).toBe(false);
  });

  it('accepts uploaded image paths for imageURL while rejecting them for purchaseURL', () => {
    const uuid = '123e4567-e89b-12d3-a456-426614174000';
    expect(
      parseGiftInput({
        ...validInput,
        imageURL: ` /api/images/${uuid.toUpperCase()} `,
      }),
    ).toMatchObject({
      ok: true,
      value: { imageURL: `/api/images/${uuid}` },
    });

    expect(
      parseGiftInput({
        ...validInput,
        purchaseURL: `/api/images/${uuid}`,
      }).ok,
    ).toBe(false);
  });

  it('accepts finite decimal numeric strings and preserves exact trimmed representation', () => {
    for (const validPrice of ['49.95', '10.00', '0', '.5', '-12.5', '1.5e2']) {
      const result = parseGiftInput({
        ...validInput,
        estimatedPrice: `  ${validPrice}  `,
      });
      expect(result.ok).toBe(true);
      if (result.ok) expect(result.value.estimatedPrice).toBe(validPrice);
    }

    for (const invalidPrice of [
      'abc',
      '$20',
      '0x10',
      '0b10',
      '0o10',
      'Infinity',
      '-Infinity',
      'NaN',
      '1e999',
      '12..3',
      '.',
    ]) {
      expect(
        parseGiftInput({ ...validInput, estimatedPrice: invalidPrice }).ok,
      ).toBe(false);
    }
  });
});
