const ALLOWED_IMAGE_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_IMAGE_EXTENSIONS = /\.(jpe?g|png|webp)$/i;
export const MAX_IMAGE_FILE_BYTES = 4 * 1024 * 1024;

/**
 * Reads the first 12 bytes of a File and verifies real JPEG, PNG, or WebP magic bytes
 * (never trusts file.type or file extension alone).
 */
export async function verifyImageFile(file: File): Promise<{ ok: boolean; mimeType?: string; error?: string }> {
  if (!ALLOWED_IMAGE_EXTENSIONS.test(file.name)) {
    return { ok: false, error: 'Only .jpg, .jpeg, .png, or .webp image files are allowed.' };
  }
  if (file.type && !ALLOWED_IMAGE_TYPES.has(file.type)) {
    return { ok: false, error: 'Please select a valid JPEG, PNG, or WebP image.' };
  }
  if (file.size <= 0 || file.size > MAX_IMAGE_FILE_BYTES) {
    return { ok: false, error: 'Image must be smaller than 4 MB.' };
  }

  let bytes: Uint8Array;
  try {
    const slice = await file.slice(0, 12).arrayBuffer();
    bytes = new Uint8Array(slice);
  } catch {
    return { ok: false, error: 'Could not read the selected file.' };
  }

  if (bytes.length < 12) {
    return { ok: false, error: 'Selected file is not a valid image.' };
  }

  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng =
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a;
  const isWebp =
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;

  if (!isJpeg && !isPng && !isWebp) {
    return { ok: false, error: 'Invalid file content. Please upload a real JPEG, PNG, or WebP image.' };
  }

  const detectedMime = isJpeg ? 'image/jpeg' : isPng ? 'image/png' : 'image/webp';
  return { ok: true, mimeType: detectedMime };
}

/**
 * Client-side helper to resize & compress verified image uploads to a lightweight JPEG data URL.
 */
export async function compressImageFile(file: File, maxDim = 640, quality = 0.78): Promise<string> {
  const check = await verifyImageFile(file);
  if (!check.ok) {
    throw new Error(check.error || 'Invalid image file.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => { reject(new Error('Failed to read image file.')); };
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => { reject(new Error('Could not decode image file.')); };
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas is unavailable in this browser.'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', quality);
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function isValidImageSrc(src?: string | null): boolean {
  if (!src) return false;
  const trimmed = src.trim();
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return true;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}
