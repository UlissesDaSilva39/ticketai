// Server-only file checks for uploads: what the file REALLY is (magic numbers),
// whether its name and declared type agree, a size cap, and removal of hidden
// photo metadata (EXIF: GPS location, camera serial, etc.) from images.
//
// Pure functions on bytes, no dependencies, so they are easy to unit test
// (tests/security/file-validation.test.ts).

export type FileKind = "image" | "audio";

type Format = { mime: string; ext: string; kind: FileKind; aliases?: string[]; mimeAliases?: string[] };

const FORMATS: Record<string, Format> = {
  jpeg: { mime: "image/jpeg", ext: "jpg", kind: "image", aliases: ["jpeg", "jpe", "jfif"], mimeAliases: ["image/pjpeg"] },
  png: { mime: "image/png", ext: "png", kind: "image" },
  gif: { mime: "image/gif", ext: "gif", kind: "image" },
  webp: { mime: "image/webp", ext: "webp", kind: "image" },
  mp3: { mime: "audio/mpeg", ext: "mp3", kind: "audio", mimeAliases: ["audio/mp3", "audio/mpeg3", "audio/x-mpeg-3"] },
  wav: { mime: "audio/wav", ext: "wav", kind: "audio", aliases: ["wave"], mimeAliases: ["audio/x-wav", "audio/wave", "audio/vnd.wave"] },
  flac: { mime: "audio/flac", ext: "flac", kind: "audio", mimeAliases: ["audio/x-flac"] },
  ogg: { mime: "audio/ogg", ext: "ogg", kind: "audio", aliases: ["oga", "opus"], mimeAliases: ["audio/opus", "application/ogg"] },
  m4a: { mime: "audio/mp4", ext: "m4a", kind: "audio", aliases: ["mp4", "aac"], mimeAliases: ["audio/x-m4a", "audio/m4a", "audio/aac", "audio/x-aac"] },
  aiff: { mime: "audio/aiff", ext: "aiff", kind: "audio", aliases: ["aif"], mimeAliases: ["audio/x-aiff"] },
};

const ascii = (b: Uint8Array, start: number, len: number) => String.fromCharCode(...b.subarray(start, start + len));

/** Identifies the format from the file's first bytes, never from its name. Returns null if unknown/not allowed. */
export function sniffFormat(b: Uint8Array): keyof typeof FORMATS | null {
  if (b.length < 12) return null;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpeg";
  if (b[0] === 0x89 && ascii(b, 1, 3) === "PNG" && b[4] === 0x0d && b[5] === 0x0a) return "png";
  if (ascii(b, 0, 6) === "GIF87a" || ascii(b, 0, 6) === "GIF89a") return "gif";
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WEBP") return "webp";
  if (ascii(b, 0, 4) === "RIFF" && ascii(b, 8, 4) === "WAVE") return "wav";
  if (ascii(b, 0, 4) === "fLaC") return "flac";
  if (ascii(b, 0, 4) === "OggS") return "ogg";
  if (ascii(b, 0, 4) === "FORM" && (ascii(b, 8, 4) === "AIFF" || ascii(b, 8, 4) === "AIFC")) return "aiff";
  if (ascii(b, 4, 4) === "ftyp" && /^(M4A |M4B |mp4[12]|isom|iso[2-6]|dash|MSNV)$/.test(ascii(b, 8, 4))) return "m4a";
  if (ascii(b, 0, 3) === "ID3") return "mp3";
  // MPEG audio frame sync (11 bits set) — MP3 without an ID3 tag; also ADTS AAC (0xFFF1 / 0xFFF9).
  if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return (b[1] & 0x06) === 0 ? "m4a" : "mp3";
  return null;
}

export type ValidatedFile = { bytes: Uint8Array; mime: string; ext: string; kind: FileKind };
export type ValidationResult = { ok: true; file: ValidatedFile } | { ok: false; error: string; status: number };

/**
 * Checks an upload: size, allowed kind, that the real content matches the
 * extension and declared MIME type, and strips image metadata.
 */
export function validateUpload(input: { bytes: Uint8Array; name: string; type: string; size: number }, opts: { allow: FileKind[]; maxBytes: number }): ValidationResult {
  const mb = Math.round(opts.maxBytes / 1024 / 1024);
  if (!input.size || input.bytes.length === 0) return { ok: false, error: "The file is empty.", status: 400 };
  if (input.size > opts.maxBytes || input.bytes.length > opts.maxBytes) return { ok: false, error: `File must be under ${mb}MB.`, status: 413 };

  const fmtKey = sniffFormat(input.bytes);
  const fmt = fmtKey ? FORMATS[fmtKey] : null;
  const allowedList = opts.allow.join(" or ");
  if (!fmt || !opts.allow.includes(fmt.kind)) return { ok: false, error: `That file type isn't allowed. Upload an ${allowedList} file.`, status: 415 };

  const ext = (input.name.split(".").pop() ?? "").toLowerCase();
  const extOk = ext === fmt.ext || (fmt.aliases ?? []).includes(ext);
  if (!extOk) return { ok: false, error: `The file name ends in .${ext || "?"} but the file is really ${fmt.ext.toUpperCase()}. Rename it or pick another file.`, status: 415 };

  const type = (input.type || "").toLowerCase().split(";")[0].trim();
  const mimeOk = !type || type === "application/octet-stream" || type === fmt.mime || (fmt.mimeAliases ?? []).includes(type);
  if (!mimeOk) return { ok: false, error: "The file's type doesn't match its contents.", status: 415 };

  const bytes = fmt.kind === "image" ? stripImageMetadata(input.bytes, fmtKey!) : input.bytes;
  return { ok: true, file: { bytes, mime: fmt.mime, ext: fmt.ext, kind: fmt.kind } };
}

/** Removes EXIF/XMP/text metadata from JPEG, PNG and WebP images (GIF has none). Pixels are untouched. */
export function stripImageMetadata(b: Uint8Array, fmt: string): Uint8Array {
  if (fmt === "jpeg") return stripJpeg(b);
  if (fmt === "png") return stripPng(b);
  if (fmt === "webp") return stripWebp(b);
  return b;
}

function stripJpeg(b: Uint8Array): Uint8Array {
  const out: Uint8Array[] = [b.subarray(0, 2)]; // SOI
  let i = 2;
  while (i + 4 <= b.length) {
    if (b[i] !== 0xff) return b; // not a well-formed marker stream: leave as is
    const marker = b[i + 1];
    if (marker === 0xda) { out.push(b.subarray(i)); break; } // start of scan: rest is image data
    if (marker === 0xd9) { out.push(b.subarray(i, i + 2)); break; }
    const len = (b[i + 2] << 8) | b[i + 3];
    if (len < 2 || i + 2 + len > b.length) return b;
    // APP1 (EXIF/XMP), APP13 (Photoshop/IPTC), COM (comments) are dropped. APP0 (JFIF), APP2 (ICC colour) kept.
    const drop = marker === 0xe1 || marker === 0xed || marker === 0xfe || (marker >= 0xe3 && marker <= 0xef && marker !== 0xee);
    if (!drop) out.push(b.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  return concat(out);
}

function stripPng(b: Uint8Array): Uint8Array {
  const out: Uint8Array[] = [b.subarray(0, 8)];
  let i = 8;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  while (i + 12 <= b.length) {
    const len = dv.getUint32(i);
    const type = ascii(b, i + 4, 4);
    const end = i + 12 + len;
    if (end > b.length) return b;
    if (!["eXIf", "tEXt", "iTXt", "zTXt", "tIME"].includes(type)) out.push(b.subarray(i, end));
    i = end;
    if (type === "IEND") break;
  }
  return concat(out);
}

function stripWebp(b: Uint8Array): Uint8Array {
  const chunks: Uint8Array[] = [];
  let i = 12;
  const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
  while (i + 8 <= b.length) {
    const type = ascii(b, i, 4);
    const len = dv.getUint32(i + 4, true);
    const end = i + 8 + len + (len % 2);
    if (i + 8 + len > b.length) return b;
    if (type !== "EXIF" && type !== "XMP ") {
      const c = b.slice(i, Math.min(end, b.length));
      if (type === "VP8X" && c.length > 8) c[8] &= ~(0x08 | 0x04); // clear "has EXIF" and "has XMP" flags
      chunks.push(c);
    }
    i = end;
  }
  const body = concat(chunks);
  const header = new Uint8Array(12);
  header.set(b.subarray(0, 12));
  new DataView(header.buffer).setUint32(4, body.length + 4, true);
  return concat([header, body]);
}

function concat(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}
