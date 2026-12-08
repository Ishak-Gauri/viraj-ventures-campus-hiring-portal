import { test } from "node:test";
import assert from "node:assert/strict";
import { INPUT_FILTERS, cleanExtra, normalize, validateField, validateRegistration } from "../registration-rules";
import { candidatePaths, roleSlug } from "../candidate-urls";

const now = new Date("2026-12-04T10:00:00Z");
const ok = (f: Parameters<typeof validateField>[0], v: string) => assert.equal(validateField(f, normalize(f, v), { now }), null, `${f}="${v}" should be valid`);
const bad = (f: Parameters<typeof validateField>[0], v: string) => assert.notEqual(validateField(f, normalize(f, v), { now }), null, `${f}="${v}" should be rejected`);

test("roll number: letters, digits and hyphen, any length up to 50, stored in capitals", () => {
  for (const v of ["2101234567", "21BCS1234", "CS-11", "cs-11", " 21 bcs 1234 ", "123", "7"]) ok("rollNumber", v);
  assert.equal(normalize("rollNumber", " cs-11 "), "CS-11");
  for (const v of ["12_34", "12.34", "12/34", "CS@11", "A".repeat(51), "0000", "१२३४"]) bad("rollNumber", v);
  assert.equal(INPUT_FILTERS.rollNumber!("21bcs_12#34-a"), "21bcs1234-a", "symbols other than hyphen are removed while typing");
});

test("full name: letters, spaces and . ' - only", () => {
  for (const v of ["Ishak Gauri", "Sudip Gautam", "Anne-Marie D'Souza", "K. R. Nair", "José Müller", "सुदीप गौतम"]) ok("fullName", v);
  for (const v of ["Ishak123", "Ishak@Gauri", "A", "..", "<script>", "--x"]) bad("fullName", v);
  assert.equal(normalize("fullName", "  Ishak    Gauri "), "Ishak Gauri");
  assert.equal(INPUT_FILTERS.fullName!("Ish@k 9Gauri!"), "Ishk Gauri");
});

test("mobile: Indian 10-digit, +91 / 0 prefixes are normalised", () => {
  assert.equal(normalize("mobile", "+91 98765 43210"), "9876543210");
  assert.equal(normalize("mobile", "098765-43210"), "9876543210");
  assert.equal(normalize("mobile", "919876543210"), "9876543210");
  ok("mobile", "+91 98765 43210");
  for (const v of ["12345", "5876543210", "9999999999", "98765432101", "98765abcde"]) bad("mobile", v);
});

test("email: normal addresses only, stored lowercase", () => {
  assert.equal(normalize("email", " Ishak.G@Gmail.COM "), "ishak.g@gmail.com");
  ok("email", "name+tag@college.ac.in");
  assert.equal(normalize("email", "a b@x.com"), "ab@x.com", "spaces are removed (they cannot be typed either)");
  for (const v of ["name@", "@x.com", "a..b@x.com", "name@x", "<a>@x.com", "a,b@x.com"]) bad("email", v);
});

test("college, course, specialization: letters/numbers and a few punctuation marks; all required", () => {
  ok("college", "IIT Roorkee");
  ok("college", "St. Xavier's College (Autonomous), Mumbai");
  ok("course", "B.Tech");
  ok("course", "M.Sc. (CS)");
  ok("specialization", "Computer Science & Engineering");
  for (const v of ["<b>IIT</b>", "College; DROP TABLE", "123", "x"]) bad("college", v);
  for (const v of ["B@Tech", "12"]) bad("course", v);
  assert.notEqual(validateField("specialization", "", { now }), null, "specialization is required");
});

test("graduation year: wide window (experienced candidates too), drive narrows it", () => {
  ok("graduationYear", "2027");
  ok("graduationYear", "2015");
  bad("graduationYear", "1990");
  bad("graduationYear", "2040");
  bad("graduationYear", "abcd");
});

test("whole form: every problem is reported at once", () => {
  const errs = validateRegistration({ fullName: "A1", rollNumber: "AB#12", email: "x", mobile: "123", college: "IIT Roorkee", course: "B.Tech", specialization: "Computer Science", graduationYear: "2027" }, now);
  assert.deepEqual(Object.keys(errs).sort(), ["email", "fullName", "mobile", "rollNumber"]);
});

test("custom answers: no control characters or HTML brackets", () => {
  assert.equal(cleanExtra("  hello <b>x</b>\u0000 "), "hello bx/b");
});

test("candidate URLs: role slug + candidate ID", () => {
  assert.equal(roleSlug("QA Engineer"), "qa-engineer");
  assert.equal(roleSlug("Full-stack Developer"), "full-stack-developer");
  assert.equal(roleSlug("R&D / Sales  Executive!"), "r-and-d-sales-executive");
  assert.equal(roleSlug(""), "test");
  assert.equal(roleSlug("Take"), "take-role", "must not collide with /assessment/take");
  assert.deepEqual(candidatePaths("qa-engineer", "VV26-GFPBBJ"), {
    home: "/assessment/qa-engineer/VV26-GFPBBJ",
    take: "/assessment/qa-engineer/VV26-GFPBBJ/take",
    submitted: "/assessment/qa-engineer/VV26-GFPBBJ/submitted",
  });
});
