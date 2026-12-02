import { randomInt } from "node:crypto";

// No 0/O/1/I/L — easy to read out on the phone.
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/** Human-friendly unique Candidate ID, e.g. "VV26-7K3QPX". Uniqueness enforced by the DB. */
export function newCandidateCode(prefix = "VV") {
  const yy = String(new Date().getFullYear()).slice(-2);
  let s = "";
  for (let i = 0; i < 6; i++) s += ALPHABET[randomInt(ALPHABET.length)];
  return `${prefix}${yy}-${s}`;
}
