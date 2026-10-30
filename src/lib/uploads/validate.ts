// Pure checks for uploaded images (no I/O), shared by the upload service and tests.

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const MAX_DIMENSION = 4000;
export const MAIN_SIZE = 1600;
export const THUMB_SIZE = 400;

export type ImageKind = "jpeg" | "png" | "webp";

export class UploadError extends Error {}

/** Real file type from magic bytes. Anything else (SVG, HTML, GIF, PDF…) returns null. */
export function detectImageType(buf: Uint8Array): ImageKind | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpeg";
  const png = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (buf.length >= 8 && png.every((b, i) => buf[i] === b)) return "png";
  const ascii = (from: number, to: number) => String.fromCharCode(...buf.subarray(from, to));
  if (buf.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "webp";
  return null;
}

/** Generated media names only: 32 hex chars, optional "-thumb", ".webp". Blocks traversal and odd names. */
export function isSafeMediaName(name: string): boolean {
  return /^[a-f0-9]{32}(-thumb)?\.webp$/.test(name);
}

/** Fast checks before decoding: size and real type. */
export function checkImageBytes(buf: Uint8Array): ImageKind {
  if (buf.length === 0) throw new UploadError("فایلی انتخاب نشده است.");
  if (buf.length > MAX_UPLOAD_BYTES) throw new UploadError("حجم تصویر باید حداکثر ۵ مگابایت باشد.");
  const kind = detectImageType(buf);
  if (!kind) throw new UploadError("فقط تصویر JPG، PNG یا WebP مجاز است.");
  return kind;
}
