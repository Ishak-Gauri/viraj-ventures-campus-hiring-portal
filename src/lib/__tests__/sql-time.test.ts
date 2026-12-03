// Guard: raw SQL must never use plain now()/CURRENT_TIMESTAMP — use SQL_NOW (src/lib/sql-time.ts).
// Plain now() follows the Postgres server timezone; our columns hold UTC. On an IST server this
// made every new test look 5½ hours old and it was auto-submitted the moment it opened.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const SRC = join(__dirname, "..", "..");

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return name === "__tests__" ? [] : files(p);
    return /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

test("raw SQL uses SQL_NOW, never plain now() or CURRENT_TIMESTAMP", () => {
  const bad: string[] = [];
  for (const f of files(SRC)) {
    if (f.endsWith("sql-time.ts")) continue;
    readFileSync(f, "utf8")
      .split("\n")
      .forEach((line, i) => {
        const code = line.replace(/Date\.now\(\)/g, "").replace(/\/\/.*$/, "");
        if (/(^|[^.\w])now\(\)|CURRENT_TIMESTAMP/i.test(code)) bad.push(`${relative(SRC, f)}:${i + 1}  ${line.trim()}`);
      });
  }
  assert.deepEqual(bad, [], `Use \${SQL_NOW} from "@/lib/sql-time" instead:\n${bad.join("\n")}`);
});
