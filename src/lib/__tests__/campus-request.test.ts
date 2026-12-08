import { test } from "node:test";
import assert from "node:assert/strict";
import { validateCampusRequest } from "../campus-request";

const now = new Date("2026-12-08T10:00:00Z");
const good = {
  collegeName: "Quantum University",
  city: "Roorkee",
  state: "Uttarakhand",
  coordinatorName: "Dr. Anita Sharma",
  designation: "Training & Placement Officer",
  email: " TPO@Quantum.ac.in ",
  phone: "+91 98765 43210",
  website: "www.quantumuniversity.edu.in",
  studentsCount: "1,200",
  courses: "B.Tech CSE, MBA",
  graduationYears: "2026, 2027",
  preferredDates: "January 2027",
  mode: "ON_CAMPUS",
  rolesInterested: "Full-stack Developer",
  message: "Please share the process <b>details</b>.",
};

test("a complete form is accepted and cleaned", () => {
  const r = validateCampusRequest(good, now);
  assert.deepEqual(r.errors, {});
  assert.equal(r.data?.email, "tpo@quantum.ac.in");
  assert.equal(r.data?.phone, "9876543210");
  assert.equal(r.data?.studentsCount, 1200);
  assert.equal(r.data?.website, "https://www.quantumuniversity.edu.in");
  assert.equal(r.data?.graduationYears, "2026, 2027");
  assert.ok(!r.data?.message?.includes("<"), "HTML brackets are removed");
});

test("every problem is reported at once", () => {
  const r = validateCampusRequest({ ...good, email: "x", phone: "123", studentsCount: "0", graduationYears: "soon", city: "", designation: "" }, now);
  assert.equal(r.data, null);
  assert.deepEqual(Object.keys(r.errors).sort(), ["city", "designation", "email", "graduationYears", "phone", "studentsCount"]);
});

test("optional fields can be empty; unknown mode falls back to Either", () => {
  const r = validateCampusRequest({ ...good, website: "", preferredDates: "", rolesInterested: "", message: "", mode: "SPACE" }, now);
  assert.deepEqual(r.errors, {});
  assert.equal(r.data?.website, null);
  assert.equal(r.data?.mode, "EITHER");
});

test("years far away are refused", () => {
  assert.ok(validateCampusRequest({ ...good, graduationYears: "2045" }, now).errors.graduationYears);
});
