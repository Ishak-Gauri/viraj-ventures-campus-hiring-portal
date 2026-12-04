// Retrieval for document-based question generation (the "R" of RAG) — BM25, runs on the server,
// no embeddings, no AI cost. Instead of sending the whole document (up to ~15k tokens) on every
// AI call, each call gets only the chunks that match the requested topic, and later calls get
// different chunks so the questions cover more of the document and do not repeat.
import { keywords } from "../keyword-eval";

export interface DocIndex {
  chunks: string[];
  tf: Map<string, number>[];
  len: number[];
  df: Map<string, number>;
  avgLen: number;
  totalChars: number;
}

/** Inverted-index stats for BM25 over the chunks (terms are stemmed, filler words removed). */
export function buildIndex(chunks: string[]): DocIndex {
  const tf: Map<string, number>[] = [];
  const len: number[] = [];
  const df = new Map<string, number>();
  for (const c of chunks) {
    const m = new Map<string, number>();
    let n = 0;
    for (const w of c.toLowerCase().split(/[^a-z0-9+]+/)) {
      if (!w) continue;
      const k = [...keywords(w)][0];
      if (!k) continue;
      m.set(k, (m.get(k) ?? 0) + 1);
      n++;
    }
    tf.push(m);
    len.push(n);
    for (const k of m.keys()) df.set(k, (df.get(k) ?? 0) + 1);
  }
  const avgLen = len.length ? len.reduce((a, b) => a + b, 0) / len.length : 0;
  return { chunks, tf, len, df, avgLen, totalChars: chunks.reduce((a, c) => a + c.length, 0) };
}

/** BM25 score of every chunk for the query (k1 = 1.2, b = 0.75). */
export function bm25(index: DocIndex, query: string): number[] {
  const terms = [...keywords(query)];
  const N = index.chunks.length;
  return index.tf.map((tf, i) => {
    let s = 0;
    for (const t of terms) {
      const f = tf.get(t) ?? 0;
      if (!f) continue;
      const n = index.df.get(t) ?? 0;
      const idf = Math.log(1 + (N - n + 0.5) / (n + 0.5));
      s += (idf * f * 2.2) / (f + 1.2 * (1 - 0.75 + (0.75 * index.len[i]) / (index.avgLen || 1)));
    }
    return s;
  });
}

export interface PickedContext {
  text: string;
  picked: number[];
  note: string;
  isExcerpt: boolean;
}

/**
 * Chunks to send for one AI call, within `budgetChars`. Most relevant first (BM25 on the topic);
 * if nothing matches the topic, chunks spread across the document. Chunks already used by earlier
 * calls of the same request (`used`) are skipped until everything has been used once.
 */
export function pickContext(index: DocIndex, query: string, budgetChars: number, used: Set<number>): PickedContext {
  const all = index.chunks.map((_, i) => i);
  if (index.totalChars <= budgetChars) {
    return { text: index.chunks.join("\n\n"), picked: all, note: `whole document (${index.totalChars} chars)`, isExcerpt: false };
  }
  if (used.size >= index.chunks.length) used.clear();
  const free = all.filter((i) => !used.has(i));
  const scores = bm25(index, query);
  const relevant = free.filter((i) => scores[i] > 0).sort((a, b) => scores[b] - scores[a] || a - b);

  let order: number[];
  if (relevant.length) {
    const rest = free.filter((i) => scores[i] <= 0);
    order = [...relevant, ...spread(rest)];
  } else {
    order = spread(free);
  }

  const picked: number[] = [];
  let chars = 0;
  for (const i of order) {
    const c = index.chunks[i].length;
    if (picked.length && chars + c > budgetChars) continue;
    picked.push(i);
    chars += c;
    if (chars >= budgetChars) break;
  }
  picked.sort((a, b) => a - b);
  for (const i of picked) used.add(i);
  return {
    text: picked.map((i) => index.chunks[i]).join("\n\n[…]\n\n"),
    picked,
    note: `${picked.length} of ${index.chunks.length} chunks, ${chars} of ${index.totalChars} chars${relevant.length ? " (matched to topic)" : " (spread across document)"}`,
    isExcerpt: true,
  };
}

/** Evenly spaced order (first, last, middle, …) so a spread pick covers the whole document. */
function spread(ids: number[]): number[] {
  const out: number[] = [];
  const queue: [number, number][] = [[0, ids.length - 1]];
  const seen = new Set<number>();
  while (queue.length) {
    const [lo, hi] = queue.shift()!;
    if (lo > hi) continue;
    const mid = Math.floor((lo + hi) / 2);
    if (!seen.has(mid)) {
      seen.add(mid);
      out.push(ids[mid]);
    }
    queue.push([lo, mid - 1], [mid + 1, hi]);
  }
  return out;
}
