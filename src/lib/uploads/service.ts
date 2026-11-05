import "server-only";
import { randomBytes } from "node:crypto";
import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { checkImageBytes, isSafeMediaName, MAIN_SIZE, MAX_DIMENSION, MAX_UPLOAD_BYTES, THUMB_SIZE, UploadError } from "./validate";

/** Public images live in <UPLOAD_DIR>/public (outside the web root, served by /media/[file]). */
export function publicUploadDir() {
  return path.resolve(process.env.UPLOAD_DIR || "uploads", "public");
}

/** Private images (booking photos) live in <UPLOAD_DIR>/private and are only served by authorized routes. */
export function privateUploadDir() {
  return path.resolve(process.env.UPLOAD_DIR || "uploads", "private");
}

const dirFor = (visibility: "PUBLIC" | "PRIVATE") => (visibility === "PRIVATE" ? privateUploadDir() : publicUploadDir());

/** Decode, check dimensions, re-encode to WebP (drops EXIF/metadata) and make a thumbnail. */
export async function processImage(buf: Buffer) {
  const kind = checkImageBytes(buf);
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>["metadata"]>>;
  try {
    meta = await sharp(buf, { limitInputPixels: MAX_DIMENSION * MAX_DIMENSION, failOn: "error" }).metadata();
  } catch {
    throw new UploadError("تصویر خراب است یا قابل خواندن نیست.");
  }
  if (meta.format !== kind) throw new UploadError("نوع واقعی فایل با تصویر مطابقت ندارد.");
  if (!meta.width || !meta.height || meta.width > MAX_DIMENSION || meta.height > MAX_DIMENSION)
    throw new UploadError(`ابعاد تصویر باید حداکثر ${MAX_DIMENSION} پیکسل باشد.`);
  if ((meta.pages ?? 1) > 1) throw new UploadError("تصویر متحرک مجاز نیست.");
  const encode = (size: number) =>
    sharp(buf, { failOn: "error" }).rotate().resize({ width: size, height: size, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
  const [main, thumb] = await Promise.all([encode(MAIN_SIZE), encode(THUMB_SIZE)]);
  return { main: main.data, thumb: thumb.data, width: main.info.width, height: main.info.height };
}

/** Validates and stores an admin-uploaded public image. Callers must have checked the role. */
export async function saveImageUpload(file: File, alt: string, actor: { id: string | null; ip?: string | null }, opts: { visibility?: "PUBLIC" | "PRIVATE" } = {}) {
  if (file.size > MAX_UPLOAD_BYTES) throw new UploadError("حجم تصویر باید حداکثر ۵ مگابایت باشد."); // before reading it
  return saveImageBuffer(Buffer.from(await file.arrayBuffer()), alt, actor, opts.visibility ?? "PUBLIC");
}

/** Validates, re-encodes (metadata stripped) and stores an image under a new random name. */
async function saveImageBuffer(buf: Buffer, alt: string, actor: { id: string | null; ip?: string | null }, visibility: "PUBLIC" | "PRIVATE") {
  const img = await processImage(buf);
  const name = randomBytes(16).toString("hex");
  const mainName = `${name}.webp`;
  const thumbName = `${name}-thumb.webp`;
  const dir = dirFor(visibility);
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, mainName), img.main, { flag: "wx" });
  await writeFile(path.join(dir, thumbName), img.thumb, { flag: "wx" });
  const upload = await db.upload.create({
    data: { path: mainName, thumbPath: thumbName, mime: "image/webp", width: img.width, height: img.height, bytes: img.main.length, alt, visibility, uploadedById: actor.id },
  });
  await audit({ action: "upload.created", actorId: actor.id, targetType: "Upload", targetId: upload.id, ip: actor.ip, meta: { bytes: upload.bytes, width: upload.width, height: upload.height, visibility } });
  return upload;
}

/**
 * Public copy of a PRIVATE upload: decoded and re-encoded again (no metadata), new random file name,
 * separate Upload row. The private original is never exposed or moved.
 */
export async function makePublicCopy(privateUploadId: string, alt: string, actor: { id: string | null; ip?: string | null }) {
  const buf = await readPrivateUpload(privateUploadId);
  if (!buf) throw new UploadError("تصویر اصلی پیدا نشد.");
  return saveImageBuffer(buf, alt, actor, "PUBLIC");
}

/** Removes an upload that nothing references any more (row + files). */
export async function deleteUploadIfUnused(id: string | null | undefined, actor: { id: string | null; ip?: string | null }) {
  if (!id) return;
  const u = await db.upload.findUnique({ where: { id }, include: { _count: { select: { teamMembers: true, badges: true, catalogImages: true, bookingPhotos: true, ticketAttachments: true, portfolioBefore: true, portfolioAfter: true, portfolioPubBefore: true, portfolioPubAfter: true, blogPosts: true, applicationPhotos: true } } } });
  if (!u || u._count.teamMembers > 0 || u._count.badges > 0 || u._count.catalogImages > 0 || u._count.bookingPhotos > 0 || u._count.ticketAttachments > 0 || u._count.portfolioBefore + u._count.portfolioAfter + u._count.portfolioPubBefore + u._count.portfolioPubAfter + u._count.blogPosts + u._count.applicationPhotos > 0) return;
  await db.upload.delete({ where: { id } });
  // Both folders: a file must never survive its row, whatever its visibility was when stored.
  for (const f of [u.path, u.thumbPath]) if (f && isSafeMediaName(f)) for (const dir of [publicUploadDir(), privateUploadDir()]) await rm(path.join(dir, f), { force: true });
  await audit({ action: "upload.deleted", actorId: actor.id, targetType: "Upload", targetId: id, ip: actor.ip });
}

/**
 * Moves an upload's files into the folder of `to` (no-op for files already there). Used to hide/show revocable
 * public copies (portfolio) without deleting them. The DB row's visibility is what decides serving.
 */
export async function moveUploadFiles(ids: string[], to: "PUBLIC" | "PRIVATE") {
  const from = to === "PUBLIC" ? privateUploadDir() : publicUploadDir();
  const dest = dirFor(to);
  await mkdir(dest, { recursive: true });
  const rows = await db.upload.findMany({ where: { id: { in: ids } }, select: { path: true, thumbPath: true } });
  for (const r of rows)
    for (const f of [r.path, r.thumbPath])
      if (f && isSafeMediaName(f))
        await rename(path.join(from, f), path.join(dest, f)).catch((e: NodeJS.ErrnoException) => {
          if (e.code !== "ENOENT") throw e; // already moved
        });
}

/** File bytes for a PUBLIC upload, or null (unknown name, private, missing, or unsafe path). */
export async function readPublicMedia(name: string): Promise<Buffer | null> {
  return (await readPublicMediaWithPolicy(name))?.data ?? null;
}

/** Like readPublicMedia; `revocable` = portfolio copy that may be withdrawn (must not be cached for long). */
export async function readPublicMediaWithPolicy(name: string): Promise<{ data: Buffer; revocable: boolean } | null> {
  if (!isSafeMediaName(name)) return null;
  const row = await db.upload.findFirst({
    where: { OR: [{ path: name }, { thumbPath: name }], visibility: "PUBLIC" },
    select: { id: true, _count: { select: { portfolioPubBefore: true, portfolioPubAfter: true } } },
  });
  if (!row) return null;
  const revocable = row._count.portfolioPubBefore + row._count.portfolioPubAfter > 0;
  const dir = publicUploadDir();
  const full = path.resolve(dir, name);
  if (path.dirname(full) !== dir) return null;
  try {
    return { data: await readFile(full), revocable };
  } catch {
    return null;
  }
}

export function mediaUrl(name: string | null | undefined) {
  return name ? `/media/${name}` : null;
}

/** Bytes of a PRIVATE upload (main image or thumbnail). Callers must have checked access first. */
export async function readPrivateUpload(uploadId: string, thumb = false): Promise<Buffer | null> {
  const u = await db.upload.findUnique({ where: { id: uploadId }, select: { path: true, thumbPath: true, visibility: true } });
  if (!u || u.visibility !== "PRIVATE") return null;
  const name = thumb ? (u.thumbPath ?? u.path) : u.path;
  if (!isSafeMediaName(name)) return null;
  const dir = privateUploadDir();
  const full = path.resolve(dir, name);
  if (path.dirname(full) !== dir) return null;
  try {
    return await readFile(full);
  } catch {
    return null;
  }
}
