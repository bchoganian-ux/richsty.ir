import { mkdtempSync, existsSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import sharp from "sharp";

const dir = mkdtempSync(path.join(tmpdir(), "rs-uploads-"));
process.env.UPLOAD_DIR = dir;

import { db } from "@/lib/db";
import { hashPassword } from "@/lib/auth/password";
import { checkImageBytes, detectImageType, isSafeMediaName, MAX_UPLOAD_BYTES, UploadError } from "@/lib/uploads/validate";
import { deleteUploadIfUnused, processImage, publicUploadDir, readPublicMedia, saveImageUpload } from "@/lib/uploads/service";
import { GET as mediaRoute } from "@/app/media/[file]/route";
import { resetDb } from "../support/reset";

afterAll(() => rmSync(dir, { recursive: true, force: true }));
beforeEach(async () => {
  await resetDb();
});

const png = (w = 120, h = 80) => sharp({ create: { width: w, height: h, channels: 3, background: "#c08040" } }).png().toBuffer();
const jpegWithExif = () =>
  sharp({ create: { width: 64, height: 64, channels: 3, background: "#123456" } })
    .jpeg()
    .withMetadata({ exif: { IFD0: { Copyright: "secret-owner", Artist: "someone" } } })
    .toBuffer();
const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="10" height="10"/></svg>');
const html = Buffer.from("<!doctype html><script>alert(1)</script>");

async function admin() {
  const u = await db.user.create({ data: { name: "a", phone: "09120000001", passwordHash: await hashPassword("a-long-password"), role: "SUPER_ADMIN" } });
  return { id: u.id };
}

describe("image type detection (magic bytes)", () => {
  it("accepts real jpeg/png/webp", async () => {
    expect(detectImageType(await png())).toBe("png");
    expect(detectImageType(await jpegWithExif())).toBe("jpeg");
    expect(detectImageType(await sharp(await png()).webp().toBuffer())).toBe("webp");
  });
  it("rejects svg, html, gif and renamed text", async () => {
    expect(detectImageType(svg)).toBeNull();
    expect(detectImageType(html)).toBeNull();
    expect(detectImageType(Buffer.from("GIF89a......"))).toBeNull();
    expect(() => checkImageBytes(svg)).toThrow(UploadError);
    expect(() => checkImageBytes(html)).toThrow(UploadError);
  });
  it("rejects empty and too large files", async () => {
    expect(() => checkImageBytes(Buffer.alloc(0))).toThrow(UploadError);
    const big = Buffer.concat([await png(), Buffer.alloc(MAX_UPLOAD_BYTES)]);
    expect(() => checkImageBytes(big)).toThrow(/۵ مگابایت/);
  });
});

describe("processImage", () => {
  it("re-encodes to webp, keeps size limits and strips metadata", async () => {
    const out = await processImage(await jpegWithExif());
    const meta = await sharp(out.main).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.exif).toBeUndefined();
    expect(out.main.includes(Buffer.from("secret-owner"))).toBe(false);
    const big = await processImage(await png(3000, 1000));
    expect(big.width).toBe(1600);
    expect((await sharp(big.thumb).metadata()).width).toBe(400);
  });
  it("rejects images over 4000px", async () => {
    await expect(processImage(await png(4001, 10))).rejects.toThrow(UploadError);
  });
  it("rejects a file with a valid header but broken content", async () => {
    const fake = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from("not really a png")]);
    await expect(processImage(fake)).rejects.toThrow(UploadError);
  });
});

describe("media file names and serving", () => {
  it("only accepts generated names", () => {
    expect(isSafeMediaName("0123456789abcdef0123456789abcdef.webp")).toBe(true);
    expect(isSafeMediaName("0123456789abcdef0123456789abcdef-thumb.webp")).toBe(true);
    for (const bad of ["../.env", "..%2F..%2F.env", "..\..\.env", "/etc/passwd", "a.webp", "0123456789ABCDEF0123456789ABCDEF.webp", "0123456789abcdef0123456789abcdef.svg", "0123456789abcdef0123456789abcdef.webp/../x"])
      expect(isSafeMediaName(bad)).toBe(false);
  });

  it("stores, serves and deletes an upload; traversal and private files are not served", async () => {
    const actor = await admin();
    const file = new File([new Uint8Array(await png())], "photo.png", { type: "image/png" });
    const up = await saveImageUpload(file, "عکس نمونه", actor);
    expect(up.path).toMatch(/^[a-f0-9]{32}\.webp$/);
    expect(existsSync(path.join(publicUploadDir(), up.path))).toBe(true);

    const res = await mediaRoute(new Request("http://x"), { params: Promise.resolve({ file: up.path }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");

    for (const bad of ["../../.env", "..%2F.env", "../public/" + up.path])
      expect((await mediaRoute(new Request("http://x"), { params: Promise.resolve({ file: bad }) })).status).toBe(404);

    await db.upload.update({ where: { id: up.id }, data: { visibility: "PRIVATE" } });
    expect(await readPublicMedia(up.path)).toBeNull();

    await deleteUploadIfUnused(up.id, actor);
    expect(await db.upload.count()).toBe(0);
    expect(existsSync(path.join(publicUploadDir(), up.path))).toBe(false);
    expect(await db.auditLog.count({ where: { action: { in: ["upload.created", "upload.deleted"] } } })).toBe(2);
  });

  it("rejects an svg upload even with an image mime type", async () => {
    const actor = await admin();
    const file = new File([new Uint8Array(svg)], "x.png", { type: "image/png" });
    await expect(saveImageUpload(file, "x", actor)).rejects.toThrow(UploadError);
    expect(await db.upload.count()).toBe(0);
  });
});
