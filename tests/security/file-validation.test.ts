// Unit tests for upload security (lib/security/file-validation.ts). Run: npm run test:security
import { test } from "node:test";
import assert from "node:assert/strict";
import { sniffFormat, stripImageMetadata, validateUpload } from "../../lib/security/file-validation";

const bytes = (...parts: (number[] | string)[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...Buffer.from(p, "latin1")] : p)));
const pad = (b: Uint8Array, n = 64) => { const o = new Uint8Array(Math.max(n, b.length)); o.set(b); return o; };

// Minimal real-looking files
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const chunk = (type: string, data: number[] = []) => { const len = [0, 0, (data.length >> 8) & 255, data.length & 255]; return [...len, ...Buffer.from(type, "latin1"), ...data, 0, 0, 0, 0]; };
const png = bytes(PNG_SIG, chunk("IHDR", Array(13).fill(1)), chunk("eXIf", [1, 2, 3, 4]), chunk("tEXt", [...Buffer.from("GPS 51.5,-0.1")]), chunk("IDAT", [9, 9, 9]), chunk("IEND"));
const seg = (marker: number, data: number[]) => [0xff, marker, ((data.length + 2) >> 8) & 255, (data.length + 2) & 255, ...data];
const jpeg = bytes([0xff, 0xd8], seg(0xe0, [...Buffer.from("JFIF\0"), 1, 1, 0, 0, 1, 0, 1, 0, 0]), seg(0xe1, [...Buffer.from("Exif\0\0GPS-HOME-ADDRESS")]), seg(0xfe, [...Buffer.from("comment")]), [0xff, 0xda, 0, 2, 7, 7, 7, 0xff, 0xd9]);
const mp3 = pad(bytes("ID3", [4, 0, 0, 0, 0, 0, 0]));
const wav = pad(bytes("RIFF", [36, 0, 0, 0], "WAVEfmt "));

const MB = 1024 * 1024;
const up = (b: Uint8Array, name: string, type: string) => ({ bytes: b, name, type, size: b.length });

test("recognises real file types from their first bytes", () => {
  assert.equal(sniffFormat(pad(png)), "png");
  assert.equal(sniffFormat(pad(jpeg)), "jpeg");
  assert.equal(sniffFormat(mp3), "mp3");
  assert.equal(sniffFormat(wav), "wav");
  assert.equal(sniffFormat(pad(bytes("fLaC"))), "flac");
  assert.equal(sniffFormat(pad(bytes([0, 0, 0, 32], "ftypM4A "))), "m4a");
});

test("rejects a script pretending to be an image or audio file", () => {
  const php = pad(bytes("<?php system($_GET['c']); ?>"));
  assert.equal(validateUpload(up(php, "avatar.jpg", "image/jpeg"), { allow: ["image"], maxBytes: 5 * MB }).ok, false);
  const html = pad(bytes("<html><script>alert(1)</script>"));
  assert.equal(validateUpload(up(html, "song.mp3", "audio/mpeg"), { allow: ["audio"], maxBytes: 20 * MB }).ok, false);
  const svg = pad(bytes('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'));
  assert.equal(validateUpload(up(svg, "logo.svg", "image/svg+xml"), { allow: ["image"], maxBytes: 5 * MB }).ok, false);
  const exe = pad(bytes("MZ", [0x90, 0, 3, 0]));
  assert.equal(validateUpload(up(exe, "beat.wav", "audio/wav"), { allow: ["audio"], maxBytes: 20 * MB }).ok, false);
});

test("rejects a mismatched extension or MIME type", () => {
  const r1 = validateUpload(up(pad(png), "photo.php", "image/png"), { allow: ["image"], maxBytes: 5 * MB });
  assert.equal(r1.ok, false);
  const r2 = validateUpload(up(pad(png), "photo.png", "text/html"), { allow: ["image"], maxBytes: 5 * MB });
  assert.equal(r2.ok, false);
});

test("rejects the wrong kind (audio where an image is expected)", () => {
  assert.equal(validateUpload(up(mp3, "a.mp3", "audio/mpeg"), { allow: ["image"], maxBytes: 5 * MB }).ok, false);
});

test("enforces the size limit and rejects empty files", () => {
  const big = new Uint8Array(6 * MB); big.set(PNG_SIG);
  const r = validateUpload(up(big, "big.png", "image/png"), { allow: ["image"], maxBytes: 5 * MB });
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.status, 413);
  assert.equal(validateUpload(up(new Uint8Array(0), "e.png", "image/png"), { allow: ["image"], maxBytes: 5 * MB }).ok, false);
});

test("accepts valid files and returns a safe extension and type", () => {
  const r = validateUpload(up(mp3, "My Track.MP3", "audio/mpeg"), { allow: ["audio"], maxBytes: 20 * MB });
  assert.ok(r.ok);
  assert.equal(r.ok && r.file.ext, "mp3");
  assert.equal(r.ok && r.file.mime, "audio/mpeg");
  const w = validateUpload(up(wav, "take1.wav", "audio/x-wav"), { allow: ["audio"], maxBytes: 20 * MB });
  assert.ok(w.ok);
});

test("strips EXIF / GPS / text metadata from PNG", () => {
  const out = Buffer.from(stripImageMetadata(png, "png")).toString("latin1");
  assert.ok(!out.includes("eXIf") && !out.includes("tEXt") && !out.includes("GPS"));
  assert.ok(out.includes("IHDR") && out.includes("IDAT") && out.includes("IEND"));
});

test("strips EXIF and comments from JPEG but keeps the image data", () => {
  const out = Buffer.from(stripImageMetadata(jpeg, "jpeg")).toString("latin1");
  assert.ok(!out.includes("Exif") && !out.includes("GPS-HOME") && !out.includes("comment"));
  assert.ok(out.includes("JFIF"));
  assert.equal(out.charCodeAt(0), 0xff);
  assert.ok(out.endsWith("\xff\xd9"));
});

test("validateUpload strips image metadata automatically", () => {
  const r = validateUpload(up(pad(jpeg, 0), "me.jpg", "image/jpeg"), { allow: ["image"], maxBytes: 5 * MB });
  assert.ok(r.ok);
  assert.ok(r.ok && !Buffer.from(r.file.bytes).toString("latin1").includes("GPS-HOME"));
});
