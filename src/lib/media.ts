// Uploaded images and videos for rich text (drive descriptions). Pure helpers: safe to unit-test.

export const MEDIA_LIMITS = { image: 5 * 1024 * 1024, video: 50 * 1024 * 1024 } as const;

export type MediaKind = "image" | "video";
export interface MediaType {
  kind: MediaKind;
  ext: "png" | "jpg" | "gif" | "webp" | "mp4" | "webm";
  mime: string;
}

/** Served file names: 32 random hex characters + a known extension. Nothing else is ever read from disk. */
export const MEDIA_NAME = /^[a-f0-9]{32}\.(png|jpg|gif|webp|mp4|webm)$/;
/** Same-origin address of an uploaded file, as the sanitizer accepts it. */
export const MEDIA_URL = /^\/api\/media\/[a-f0-9]{32}\.(png|jpg|gif|webp|mp4|webm)$/;

export const MIME_BY_EXT: Record<MediaType["ext"], string> = {
  png: "image/png",
  jpg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  mp4: "video/mp4",
  webm: "video/webm",
};

/**
 * Work out the real file type from its first bytes (never trust the file name or the browser's type).
 * SVG and anything else is refused: SVG can carry scripts.
 */
export function sniffMedia(head: Uint8Array): MediaType | null {
  const b = (i: number) => head[i];
  const ascii = (from: number, s: string) => [...s].every((c, i) => head[from + i] === c.charCodeAt(0));
  if (head.length >= 8 && b(0) === 0x89 && ascii(1, "PNG") && b(4) === 0x0d && b(5) === 0x0a) return { kind: "image", ext: "png", mime: MIME_BY_EXT.png };
  if (head.length >= 3 && b(0) === 0xff && b(1) === 0xd8 && b(2) === 0xff) return { kind: "image", ext: "jpg", mime: MIME_BY_EXT.jpg };
  if (head.length >= 6 && (ascii(0, "GIF87a") || ascii(0, "GIF89a"))) return { kind: "image", ext: "gif", mime: MIME_BY_EXT.gif };
  if (head.length >= 12 && ascii(0, "RIFF") && ascii(8, "WEBP")) return { kind: "image", ext: "webp", mime: MIME_BY_EXT.webp };
  if (head.length >= 12 && ascii(4, "ftyp")) return { kind: "video", ext: "mp4", mime: MIME_BY_EXT.mp4 };
  if (head.length >= 4 && b(0) === 0x1a && b(1) === 0x45 && b(2) === 0xdf && b(3) === 0xa3) return { kind: "video", ext: "webm", mime: MIME_BY_EXT.webm };
  return null;
}

/** Parse a single "bytes=a-b" Range header against a file size. Null = serve the whole file; "bad" = 416. */
export function parseRange(header: string | null, size: number): { start: number; end: number } | null | "bad" {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (m[1] === "" && m[2] === "")) return "bad";
  let start: number;
  let end: number;
  if (m[1] === "") {
    const n = Number(m[2]);
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] === "" ? size - 1 : Math.min(Number(m[2]), size - 1);
  }
  if (!Number.isFinite(start) || !Number.isFinite(end) || start > end || start >= size) return "bad";
  return { start, end };
}
