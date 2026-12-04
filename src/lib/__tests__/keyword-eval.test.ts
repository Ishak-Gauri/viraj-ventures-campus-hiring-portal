import { test } from "node:test";
import assert from "node:assert/strict";
import { keywordEvaluate, looksLikeGibberish } from "../keyword-eval";

const q = {
  stem: "Describe how you would build a simple 'To-do list' web app end to end: frontend, API endpoints, database table(s) and how you would deploy it.",
  marks: 5,
  minWords: 30,
  expectedAnswer:
    "Frontend: React/Next.js page with a list, add form, toggle and delete. API: REST endpoints GET /todos, POST /todos, PATCH /todos/:id, DELETE /todos/:id with validation and proper status codes. Database: table todos(id, title, done, created_at, user_id) in PostgreSQL with an index on user_id. Auth if multi-user. Deploy: build, environment variables, host app (e.g. VPS/Vercel) and managed Postgres, HTTPS.",
  rubric: [
    { criterion: "Sensible frontend structure", maxMarks: 1 },
    { criterion: "Correct REST endpoints / methods", maxMarks: 2 },
    { criterion: "Reasonable database design", maxMarks: 1 },
    { criterion: "Deployment / environment awareness", maxMarks: 1 },
  ],
};

const strong =
  "I would build the frontend in Next.js with React: a page that lists todos, a form to add one, a checkbox to toggle done and a delete button. The API has REST endpoints: GET /todos, POST /todos, PATCH /todos/:id and DELETE /todos/:id, with validation and status codes like 201 and 404. The database is PostgreSQL with a todos table (id, title, done, created_at, user_id) and an index on user_id. To deploy, I build the app, set environment variables, host it on a VPS or Vercel with a managed Postgres and HTTPS.";

test("a strong answer in its own words gets high marks without exact wording", () => {
  const r = keywordEvaluate(q, strong);
  assert.ok(r.score >= 4, `score ${r.score}`);
  assert.ok(r.score <= 5);
  assert.equal(r.confidence, 0.9);
});

test("random typing, off-topic text and a copied question get 0", () => {
  for (const a of ["bsjdsbjdbcbdg fhdfhjsdjfb", "jfmkjjgjsjkajkj", "Cricket is played with a bat and a ball on a big field.", q.stem]) {
    const r = keywordEvaluate(q, a);
    assert.equal(r.score, 0, a);
    assert.equal(r.confidence, 0.9);
  }
  assert.equal(looksLikeGibberish("bsjdsbjdbcbdg"), true);
  assert.equal(looksLikeGibberish("I would use a database table"), false);
});

test("a partial answer lands in the middle and is marked as unsure (goes to AI or a reviewer)", () => {
  const r = keywordEvaluate(q, "Make a react page and a REST api with GET and POST, save todos in a database table.");
  assert.ok(r.score > 0 && r.score < 4, `score ${r.score}`);
  assert.ok(r.confidence < 0.7);
});

test("marks never exceed the question or criterion maximum and move in 0.25 steps", () => {
  const r = keywordEvaluate(q, strong + " " + strong);
  assert.ok(r.score <= 5);
  for (const c of r.criteria) {
    assert.ok(c.score <= c.maxMarks);
    assert.equal(c.score * 4, Math.round(c.score * 4));
  }
});
