import type { Env } from './types';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

interface DetectedImageType {
  ext: 'jpg' | 'png' | 'webp';
  contentType: 'image/jpeg' | 'image/png' | 'image/webp';
}

/**
 * Inspect magic bytes strictly. Only allows JPEG, PNG, and WebP.
 * Explicitly rejects SVG or spoofed Content-Type headers.
 */
export function detectImageType(bytes: Uint8Array): DetectedImageType | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { ext: 'jpg', contentType: 'image/jpeg' };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { ext: 'png', contentType: 'image/png' };
  }

  // WebP: "RIFF" ???? "WEBP"
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { ext: 'webp', contentType: 'image/webp' };
  }

  return null;
}

export async function uploadImageToR2(
  env: Env,
  file: File,
): Promise<{ r2Key: string; url: string; contentType: string; size: number }> {
  // Validate R2_PUBLIC_URL BEFORE uploading so we never leave an orphaned object in R2
  const baseUrl = (env.R2_PUBLIC_URL ?? '').trim().replace(/\/+$/g, '');
  if (!baseUrl || (!baseUrl.startsWith('https://') && !baseUrl.startsWith('http://'))) {
    throw new UploadError(500, 'Máy chủ chưa cấu hình đường dẫn ảnh (R2_PUBLIC_URL) hợp lệ.');
  }

  if (file.size === 0) {
    throw new UploadError(400, 'Tệp ảnh rỗng.');
  }
  if (file.size > MAX_UPLOAD_BYTES) {
    throw new UploadError(400, 'Ảnh vượt quá dung lượng tối đa 5 MB.');
  }

  const buffer = new Uint8Array(await file.arrayBuffer());
  const detected = detectImageType(buffer);
  if (!detected) {
    throw new UploadError(400, 'Định dạng ảnh không hợp lệ. Chỉ chấp nhận JPG, PNG hoặc WebP.');
  }

  const r2Key = `products/${crypto.randomUUID()}.${detected.ext}`;
  await env.IMAGES.put(r2Key, buffer, {
    httpMetadata: {
      contentType: detected.contentType,
      cacheControl: 'public, max-age=31536000, immutable',
    },
  });

  return {
    r2Key,
    url: `${baseUrl}/${r2Key}`,
    contentType: detected.contentType,
    size: buffer.byteLength,
  };
}

export class UploadError extends Error {
  status: 400 | 500;
  constructor(status: 400 | 500, message: string) {
    super(message);
    this.status = status;
  }
}
