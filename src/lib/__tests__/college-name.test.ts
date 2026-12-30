import { test } from "node:test";
import assert from "node:assert/strict";
import { tidyName, nameKey } from "../registration-rules";
test("one spelling for a college name, however it is typed", () => {
  for (const [a, b] of [["QUANTUM", "Quantum"], ["qUantum", "Quantum"], ["quantum university", "Quantum University"], ["  QUANTUM   UNIVERSITY ", "Quantum University"], ["IIT DELHI", "IIT Delhi"], ["university OF delhi", "University of Delhi"], ["ST. XAVIER'S COLLEGE", "St. Xavier's College"], ["McGill University", "McGill University"], ["SRM institute of science and technology", "SRM Institute of Science and Technology"], ["G.L. BAJAJ", "G.L. Bajaj"], ["KIET group of institutions", "KIET Group of Institutions"], ["Amity University, Noida", "Amity University, Noida"]]) assert.equal(tidyName(a), b, a);
  assert.equal(nameKey("Quantum  University."), nameKey("QUANTUM university"));
});
