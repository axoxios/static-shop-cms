import { beforeEach, describe, expect, it, vi } from 'vitest';
import { detectImageType, MAX_UPLOAD_BYTES, UploadError, uploadImageToR2 } from '../src/upload';
import app from '../src/index';
import { adminCookie, makeEnv, resetDb } from './helpers';
import { TEST_R2_PUBLIC_URL } from './constants';

beforeEach(resetDb);

function bytesWithMagic(magic: number[], totalLength: number): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(totalLength);
  bytes.set(magic.slice(0, Math.min(magic.length, totalLength)));
  return bytes;
}

const PNG_MAGIC = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG_MAGIC = [0xff, 0xd8, 0xff, 0xe0];
const WEBP_MAGIC = [0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50];

function pngFile(totalLength = 16): File {
  return new File([bytesWithMagic(PNG_MAGIC, totalLength)], 'a.png', { type: 'image/png' });
}

function textFile(content: string, name = 'x.png', type = 'image/png'): File {
  return new File([content], name, { type });
}

describe('detectImageType', () => {
  it('detects PNG magic bytes', () => {
    expect(detectImageType(bytesWithMagic(PNG_MAGIC, 16))).toEqual({ ext: 'png', contentType: 'image/png' });
  });

  it('detects JPEG magic bytes', () => {
    expect(detectImageType(bytesWithMagic(JPEG_MAGIC, 12))).toEqual({ ext: 'jpg', contentType: 'image/jpeg' });
  });

  it('detects WebP magic bytes', () => {
    expect(detectImageType(bytesWithMagic(WEBP_MAGIC, 16))).toEqual({ ext: 'webp', contentType: 'image/webp' });
  });

  it('rejects files shorter than 12 bytes', () => {
    expect(detectImageType(bytesWithMagic(PNG_MAGIC, 11))).toBeNull();
  });

  it('rejects SVG and HTML content regardless of extension', () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');
    expect(detectImageType(svg)).toBeNull();
    const html = new TextEncoder().encode('<html><body>x</body></html>');
    expect(detectImageType(html)).toBeNull();
  });
});

describe('uploadImageToR2', () => {
  it('stores a PNG in R2 and returns the public URL', async () => {
    const env = makeEnv();
    const result = await uploadImageToR2(env, pngFile(16));

    expect(result.r2Key).toMatch(/^products\/[0-9a-f-]+\.png$/);
    expect(result.url).toBe(`${TEST_R2_PUBLIC_URL}/${result.r2Key}`);
    expect(result.contentType).toBe('image/png');
    expect(result.size).toBe(16);
    expect(await env.IMAGES.get(result.r2Key)).not.toBeNull();
  });

  it('accepts a file of exactly 5 MB', async () => {
    const env = makeEnv();
    const file = new File([bytesWithMagic(PNG_MAGIC, MAX_UPLOAD_BYTES)], 'max.png', { type: 'image/png' });
    const result = await uploadImageToR2(env, file);
    expect(result.size).toBe(MAX_UPLOAD_BYTES);
  });

  it('rejects a file one byte over 5 MB', async () => {
    const env = makeEnv();
    const file = new File([bytesWithMagic(PNG_MAGIC, MAX_UPLOAD_BYTES + 1)], 'big.png', { type: 'image/png' });
    await expect(uploadImageToR2(env, file)).rejects.toThrow(UploadError);
    await expect(uploadImageToR2(env, file)).rejects.toThrow('5 MB');
  });

  it('rejects an empty file', async () => {
    const env = makeEnv();
    const error = await uploadImageToR2(env, new File([], 'empty.png', { type: 'image/png' })).catch((e) => e);
    expect(error).toBeInstanceOf(UploadError);
    expect(error.status).toBe(400);
    expect(error.message).toBe('Tệp ảnh rỗng.');
  });

  it('rejects a file shorter than 12 bytes', async () => {
    const env = makeEnv();
    const error = await uploadImageToR2(env, new File([bytesWithMagic(JPEG_MAGIC, 11)], 'tiny.jpg')).catch(
      (e) => e,
    );
    expect(error).toBeInstanceOf(UploadError);
    expect(error.status).toBe(400);
    expect(error.message).toContain('Định dạng ảnh không hợp lệ');
  });

  it('rejects spoofed extensions carrying SVG or HTML payloads', async () => {
    const env = makeEnv();
    const svg = await uploadImageToR2(
      env,
      textFile('<svg xmlns="http://www.w3.org/2000/svg"></svg>', 'x.png', 'image/png'),
    ).catch((e) => e);
    expect(svg).toBeInstanceOf(UploadError);
    expect(svg.status).toBe(400);

    const html = await uploadImageToR2(
      env,
      textFile('<html><body>x</body></html>', 'x.png', 'image/png'),
    ).catch((e) => e);
    expect(html).toBeInstanceOf(UploadError);
    expect(html.status).toBe(400);
  });

  it('fails before touching R2 when R2_PUBLIC_URL is missing or not http(s)', async () => {
    const put = vi.fn();
    const envNoUrl = { ...makeEnv({ R2_PUBLIC_URL: '' }), IMAGES: { put } as unknown as R2Bucket };

    const missing = await uploadImageToR2(envNoUrl, pngFile(16)).catch((e) => e);
    expect(missing).toBeInstanceOf(UploadError);
    expect(missing.status).toBe(500);
    expect(missing.message).toContain('R2_PUBLIC_URL');

    const envFtp = { ...makeEnv({ R2_PUBLIC_URL: 'ftp://x' }), IMAGES: { put } as unknown as R2Bucket };
    const badScheme = await uploadImageToR2(envFtp, pngFile(16)).catch((e) => e);
    expect(badScheme).toBeInstanceOf(UploadError);
    expect(badScheme.status).toBe(500);

    expect(put).not.toHaveBeenCalled();
  });
});

describe('POST /api/admin/uploads', () => {
  it('accepts a valid PNG from an authenticated admin', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);

    const form = new FormData();
    form.append('file', pngFile(16));
    const res = await app.request(
      '/api/admin/uploads',
      { method: 'POST', headers: { Cookie: cookie, Origin: env.ADMIN_ORIGIN }, body: form },
      env,
    );

    expect(res.status).toBe(201);
    const body = (await res.json()) as { r2Key: string; url: string };
    expect(body.r2Key).toMatch(/^products\//);
    expect(body.url).toContain(body.r2Key);
  });

  it('rejects SVG content disguised with a .png name', async () => {
    const env = makeEnv();
    const cookie = await adminCookie(env);

    const form = new FormData();
    form.append('file', textFile('<svg xmlns="http://www.w3.org/2000/svg"></svg>'));
    const res = await app.request(
      '/api/admin/uploads',
      { method: 'POST', headers: { Cookie: cookie, Origin: env.ADMIN_ORIGIN }, body: form },
      env,
    );

    expect(res.status).toBe(400);
  });
});
