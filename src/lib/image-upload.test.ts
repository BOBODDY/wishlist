import { describe, expect, it } from 'vitest';
import {
  detectImageContentType,
  MAX_IMAGE_BYTES,
  validateImageBytes,
} from './image-upload';

const jpegBytes = Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const pngBytes = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);
const gif87aBytes = new TextEncoder().encode('GIF87a\x01\x00\x01\x00');
const gif89aBytes = new TextEncoder().encode('GIF89a\x01\x00\x01\x00');
const webpBytes = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0x24, 0x00, 0x00, 0x00,
  0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20,
]);

describe('detectImageContentType', () => {
  it('detects JPEG, PNG, WebP, and GIF magic bytes', () => {
    expect(detectImageContentType(jpegBytes)).toBe('image/jpeg');
    expect(detectImageContentType(pngBytes)).toBe('image/png');
    expect(detectImageContentType(gif87aBytes)).toBe('image/gif');
    expect(detectImageContentType(gif89aBytes)).toBe('image/gif');
    expect(detectImageContentType(webpBytes)).toBe('image/webp');
  });

  it('rejects SVG, HTML, plain text, and truncated headers', () => {
    const encoder = new TextEncoder();
    expect(detectImageContentType(encoder.encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBeNull();
    expect(detectImageContentType(encoder.encode('<!doctype html><script>alert(1)</script>'))).toBeNull();
    expect(detectImageContentType(encoder.encode('just plain text'))).toBeNull();
    expect(detectImageContentType(jpegBytes.slice(0, 2))).toBeNull();
    expect(detectImageContentType(pngBytes.slice(0, 7))).toBeNull();
    expect(detectImageContentType(gif89aBytes.slice(0, 5))).toBeNull();
    expect(detectImageContentType(webpBytes.slice(0, 11))).toBeNull();
    expect(detectImageContentType(encoder.encode('RIFF\x00\x00\x00\x00WAVE'))).toBeNull();
  });
});

describe('validateImageBytes', () => {
  it('accepts valid images up to MAX_IMAGE_BYTES', () => {
    expect(validateImageBytes(pngBytes)).toEqual({ ok: true, contentType: 'image/png' });

    const maxBuffer = new Uint8Array(MAX_IMAGE_BYTES);
    maxBuffer.set(jpegBytes);
    expect(validateImageBytes(maxBuffer)).toEqual({ ok: true, contentType: 'image/jpeg' });
  });

  it('rejects empty buffers', () => {
    expect(validateImageBytes(new Uint8Array(0))).toEqual({
      ok: false,
      error: 'Image file is empty.',
    });
  });

  it('rejects buffers larger than MAX_IMAGE_BYTES', () => {
    const oversized = new Uint8Array(MAX_IMAGE_BYTES + 1);
    oversized.set(pngBytes);
    expect(validateImageBytes(oversized)).toEqual({
      ok: false,
      error: 'Image must be 4 MB or smaller.',
    });
  });

  it('rejects unsupported image content', () => {
    const svg = new TextEncoder().encode('<svg></svg>');
    expect(validateImageBytes(svg)).toEqual({
      ok: false,
      error: 'Unsupported image format. Use JPEG, PNG, WebP, or GIF.',
    });
  });
});
