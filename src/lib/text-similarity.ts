// Lightweight near-duplicate detection for question stems (no external services).

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function shingles(text: string, n = 3): Set<string> {
  const words = normalize(text).split(" ").filter(Boolean);
  const out = new Set<string>();
  if (words.length < n) {
    if (words.length) out.add(words.join(" "));
    return out;
  }
  for (let i = 0; i <= words.length - n; i++) out.add(words.slice(i, i + n).join(" "));
  return out;
}

/** Jaccard similarity over word 3-grams, 0..1. */
export function similarity(a: string, b: string): number {
  const A = shingles(a);
  const B = shingles(b);
  if (A.size === 0 || B.size === 0) return 0;
  let inter = 0;
  for (const s of A) if (B.has(s)) inter++;
  return inter / (A.size + B.size - inter);
}

export function findNearDuplicate(stem: string, existing: Array<{ id: string; stem: string }>, threshold = 0.6) {
  let best: { id: string; score: number } | null = null;
  for (const e of existing) {
    const s = similarity(stem, e.stem);
    if (s >= threshold && (!best || s > best.score)) best = { id: e.id, score: s };
  }
  return best;
}
