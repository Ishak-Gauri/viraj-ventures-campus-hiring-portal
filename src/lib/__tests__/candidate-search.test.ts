import { test } from "node:test";
import assert from "node:assert/strict";
import { candidateSearch } from "../candidate-filters";

const fields = (q: string) => candidateSearch(q).map((w) => Object.keys(w)[0]);

test("a short number is an exact roll number only", () => {
  assert.deepEqual(candidateSearch("12"), [{ rollNumber: { equals: "12", mode: "insensitive" } }]);
  assert.deepEqual(candidateSearch("  12 "), [{ rollNumber: { equals: "12", mode: "insensitive" } }]);
});

test("a 10+ digit number searches mobile (last 10 digits) and roll number", () => {
  assert.deepEqual(candidateSearch("+91 98765 43210"), [
    { mobile: { contains: "9876543210" } },
    { rollNumber: { equals: "+91 98765 43210", mode: "insensitive" } },
  ]);
});

test("a Candidate ID matches by its start", () => {
  assert.deepEqual(candidateSearch("vv26-pmxf"), [
    { candidateCode: { startsWith: "VV26-PMXF", mode: "insensitive" } },
    { rollNumber: { equals: "vv26-pmxf", mode: "insensitive" } },
  ]);
});

test("text searches name and e-mail, roll number exactly", () => {
  assert.deepEqual(fields("Rohan"), ["fullName", "email", "rollNumber"]);
  assert.deepEqual(fields("21CS045"), ["fullName", "email", "rollNumber", "candidateCode"]);
});
