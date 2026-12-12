import { randomBytes } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { staffOrResponse } from "@/lib/auth";
import { jsonError, jsonOk } from "@/lib/api";
import { audit } from "@/lib/audit";
import { MEDIA_LIMITS, sniffMedia } from "@/lib/media";
import { mediaDir } from "@/lib/media-store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Upload an image (PNG, JPG, GIF, WebP · up to 5 MB) or a video (MP4, WebM · up to 50 MB) for the
 * rich text editor. The real type is checked from the file's bytes; the file gets a random name.
 * Returns { url } — a same-origin address the sanitizer accepts.
 */
export async function POST(req: Request) {
  const user = await staffOrResponse("drives.manage");
  if (user instanceof Response) return user;
  const len = Number(req.headers.get("content-length") || 0);
  if (len > MEDIA_LIMITS.video + 1024 * 1024) return jsonError(413, "The file is too big. Videos can be up to 50 MB, images up to 5 MB.", "TOO_BIG");

  let file: File | null = null;
  try {
    const fd = await req.formData();
    const f = fd.get("file");
    file = f instanceof File ? f : null;
  } catch {
    return jsonError(400, "Could not read the upload. Try again.", "BAD_UPLOAD");
  }
  if (!file || file.size === 0) return jsonError(400, "Choose a file to upload.", "NO_FILE");

  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffMedia(bytes.subarray(0, 32));
  if (!type) return jsonError(415, "Use a PNG, JPG, GIF or WebP image, or an MP4 / WebM video.", "BAD_TYPE");
  if (bytes.length > MEDIA_LIMITS[type.kind])
    return jsonError(413, type.kind === "image" ? "Images can be up to 5 MB." : "Videos can be up to 50 MB. For longer videos use a YouTube or Google Drive link.", "TOO_BIG");

  const name = `${randomBytes(16).toString("hex")}.${type.ext}`;
  const dir = mediaDir();
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, name), bytes, { flag: "wx" });
  await audit({ type: "STAFF", id: user.id }, "media.uploaded", { type: "Media", id: name }, { kind: type.kind, bytes: bytes.length });
  return jsonOk({ url: `/api/media/${name}`, kind: type.kind });
}
