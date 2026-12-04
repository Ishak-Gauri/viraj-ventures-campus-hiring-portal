import { test } from "node:test";
import assert from "node:assert/strict";
import { bm25, buildIndex, pickContext } from "../ai/doc-retrieval";

const topics = ["SQL joins combine rows from two tables using a related column; inner join, left join.", "React hooks: useState stores component state and useEffect runs side effects.", "HTTP status codes: 200 OK, 201 Created, 404 Not Found, 500 server error.", "Database indexes speed up reads but slow down writes and use storage.", "CSS flexbox lays out items in one dimension; grid is two-dimensional.", "Git branches let developers work in parallel; merge or rebase to combine."];
// 60 chunks ≈ a long document: each topic repeated with filler so chunks are ~300 chars.
const chunks = Array.from({ length: 60 }, (_, i) => `${topics[i % topics.length]} Section ${i + 1}. ` + "Some general explanatory text about software projects and teams. ".repeat(4));
const index = buildIndex(chunks);

test("BM25 ranks chunks about the topic above unrelated ones", () => {
  const s = bm25(index, "SQL joins");
  const best = s.indexOf(Math.max(...s));
  assert.match(chunks[best], /SQL joins/);
  assert.equal(s[1], 0, "a React chunk has no score for 'SQL joins'");
});

test("each call sends only topic chunks within the budget — a fraction of the document", () => {
  const used = new Set<number>();
  const ctx = pickContext(index, "SQL joins inner left join", 3000, used);
  assert.ok(ctx.isExcerpt);
  assert.ok(ctx.text.length <= 3000 + 20 * ctx.picked.length, `context ${ctx.text.length} chars`);
  assert.ok(ctx.text.length < index.totalChars / 4, "much smaller than the whole document");
  for (const i of ctx.picked) assert.match(chunks[i], /SQL joins/);
});

test("the next call gets different chunks (no repeats until all are used)", () => {
  const used = new Set<number>();
  const a = pickContext(index, "SQL joins", 3000, used);
  const b = pickContext(index, "SQL joins", 3000, used);
  assert.equal(a.picked.filter((i) => b.picked.includes(i)).length, 0);
});

test("no topic match → chunks spread across the whole document", () => {
  const ctx = pickContext(index, "quantum chromodynamics", 3000, new Set());
  const first = Math.min(...ctx.picked);
  const last = Math.max(...ctx.picked);
  assert.ok(last - first > 20, `picked ${ctx.picked.join(",")}`);
  assert.match(ctx.note, /spread across document/);
});

test("a short document is sent whole", () => {
  const small = buildIndex(["Short text one.", "Short text two."]);
  const ctx = pickContext(small, "anything", 12000, new Set());
  assert.equal(ctx.isExcerpt, false);
  assert.deepEqual(ctx.picked, [0, 1]);
});
