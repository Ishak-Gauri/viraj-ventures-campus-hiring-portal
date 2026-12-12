import "server-only";
import path from "node:path";

/** Where uploaded files live. Set UPLOAD_DIR on the server (outside the app folder, so deploys keep them). */
export function mediaDir(): string {
  return path.resolve(process.env.UPLOAD_DIR || path.join(process.cwd(), "uploads"));
}
