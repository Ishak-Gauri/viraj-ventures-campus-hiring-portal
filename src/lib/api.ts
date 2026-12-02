import "server-only";
import { ZodError } from "zod";
import { AttemptError } from "./attempt-service";
import { getCandidateSession } from "./candidate-session";
import type { CandidateClaims } from "./session-token";
import { zodMessage } from "./validators";

export function jsonError(status: number, error: string, code?: string, extra?: Record<string, unknown>) {
  return Response.json({ error, code, ...extra }, { status, headers: { "Cache-Control": "no-store" } });
}

export function jsonOk(data: unknown, init?: ResponseInit) {
  return Response.json(data, { ...init, headers: { "Cache-Control": "no-store", ...(init?.headers ?? {}) } });
}

export async function candidateOrResponse(): Promise<CandidateClaims | Response> {
  const c = await getCandidateSession();
  if (!c) return jsonError(401, "Your session has ended. Please contact the recruitment team.", "NO_SESSION");
  return c;
}

/** Map known errors to clean JSON responses; never leak internals. */
export function handleApiError(err: unknown) {
  if (err instanceof AttemptError) return jsonError(err.status, err.message, err.code);
  if (err instanceof ZodError) return jsonError(400, zodMessage(err), "VALIDATION");
  console.error("[api] unhandled", err);
  return jsonError(500, "Something went wrong. Please try again.", "INTERNAL");
}

export async function readJson<T = unknown>(req: Request, maxBytes = 256 * 1024): Promise<T> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > maxBytes) throw new AttemptError("NOT_FOUND", "Payload too large", 413);
  return (await req.json()) as T;
}