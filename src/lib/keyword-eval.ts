// Keyword-based marking of written answers — no AI, no tokens, instant.
// The answer is NOT compared word-for-word: we look for the key terms of the model answer and of
// each rubric criterion (ignoring case, plurals, -ing/-ed endings and filler words) and give marks
// for how many of them the candidate covered. Clear cases (well covered / nothing relevant) are
// reliable; the middle band is marked "less confident" so HR — or the AI in Hybrid mode — decides.
import type { QuestionSnapshot, RubricCriterion } from "./types";

const STOP = new Set(
  `a an the and or but if then else of to in on at by for with from into onto over under about as is are was were be been being am do does did done
  this that these those it its it's they them their there here we our you your i me my he she his her him not no yes so such than too very can could
  would should will shall may might must also just only even more most less least much many some any each every all both either neither other another
  e g eg i e ie etc use used using uses make makes made making need needs get gets got how what when where which who whom whose why
  like one two three first second third way ways thing things example examples answer question following well per via within without
  include includes including provide provides should able`.split(/\s+/),
);

/** Very light stemmer: "databases"→"databas", "validated"→"validat", "indexing"→"index". */
function stem(w: string): string {
  if (w.length <= 4) return w;
  for (const suf of ["ations", "ation", "ments", "ment", "ings", "ing", "ies", "ied", "ers", "er", "ed", "es", "ly", "s"]) {
    if (w.endsWith(suf) && w.length - suf.length >= 3) return w.slice(0, -suf.length);
  }
  return w;
}

/** Words of a text (lower case, letters/digits; keeps short tech terms like "sql", "jwt", "api"). */
export function words(text: string): string[] {
  return (text ?? "")
    .toLowerCase()
    .replace(/[`*_#>]/g, " ")
    .split(/[^a-z0-9+]+/)
    .map((w) => w.replace(/^\++|\++$/g, ""))
    .filter(Boolean);
}

export function keywords(text: string): Set<string> {
  const out = new Set<string>();
  for (const w of words(text)) {
    if (STOP.has(w)) continue;
    if (/^\d+$/.test(w)) continue;
    if (w.length < 3 && !/^(ui|ux|db|js|ts|ai|ml|hr|qa|os|io)$/.test(w)) continue;
    out.add(stem(w));
  }
  return out;
}

/** Looks like random typing ("bsjdsbjdbcbdg")? Real words have vowels and no long consonant runs. */
export function looksLikeGibberish(answer: string): boolean {
  const ws = words(answer).filter((w) => w.length >= 3 && !/^\d+$/.test(w));
  if (!ws.length) return true;
  const wordLike = ws.filter((w) => /[aeiouy]/.test(w) && !/[bcdfghjklmnpqrstvwxz]{5,}/.test(w) && w.length <= 20);
  return wordLike.length / ws.length < 0.5;
}

export interface KeywordResult {
  score: number;
  coverage: number; // 0–1 share of key terms found
  confidence: number; // high for clear cases, low in the middle band
  criteria: { criterion: string; score: number; maxMarks: number; comment: string }[];
  matched: string[];
  missing: string[];
  flags: string[];
  rationale: string;
}

const quarter = (n: number) => Math.round(n * 4) / 4;

/** How much of a keyword set the answer covers. A good answer rarely repeats every word of a long model answer. */
function coverage(expected: Set<string>, have: Set<string>) {
  const hit = [...expected].filter((k) => have.has(k));
  const target = Math.min(expected.size, Math.max(3, Math.round(expected.size * 0.4)));
  return { hit, cov: target ? Math.min(1, hit.length / target) : 0 };
}

export function keywordEvaluate(q: Pick<QuestionSnapshot, "stem" | "marks" | "expectedAnswer" | "rubric" | "minWords">, answer: string): KeywordResult {
  const text = (answer ?? "").trim();
  const rubric: RubricCriterion[] =
    q.rubric && q.rubric.length ? q.rubric : [{ criterion: "Correctness and completeness versus the expected answer", maxMarks: q.marks, description: "" }];
  const have = keywords(text);
  // Words that are only in the question itself prove nothing (the candidate can copy them).
  const fromQuestion = keywords(q.stem);
  const model = new Set([...keywords(q.expectedAnswer ?? "")].filter((k) => !fromQuestion.has(k)));
  if (q.rubric && q.rubric.length)
    for (const r of q.rubric) for (const k of keywords(`${r.criterion} ${r.description ?? ""}`)) if (!fromQuestion.has(k)) model.add(k);

  const overall = coverage(model, have);
  const gibberish = looksLikeGibberish(text);
  const nWords = words(text).length;
  const tooShort = q.minWords ? nWords < q.minWords / 2 : nWords < 8;

  const hasRubric = Boolean(q.rubric && q.rubric.length);
  const criteria = rubric.map((r) => {
    const own = hasRubric ? new Set([...keywords(`${r.criterion} ${r.description ?? ""}`)].filter((k) => !fromQuestion.has(k))) : new Set<string>();
    const c = own.size >= 2 ? coverage(own, have).cov : overall.cov;
    // Criterion terms can only raise the mark (criteria are short and often worded differently).
    let frac = own.size >= 2 ? Math.max(overall.cov, 0.5 * c + 0.5 * overall.cov) : overall.cov;
    if (gibberish) frac = 0;
    else if (tooShort) frac *= 0.6;
    const score = Math.min(r.maxMarks, quarter(r.maxMarks * frac));
    return {
      criterion: r.criterion,
      maxMarks: r.maxMarks,
      score,
      comment: gibberish ? "No meaningful text." : `${Math.round(frac * 100)}% of the key points for this criterion found.`,
    };
  });

  const score = Math.min(q.marks, quarter(criteria.reduce((a, c) => a + c.score, 0)));
  const cov = gibberish ? 0 : overall.cov;
  const flags = ["KEYWORD_SCORED"];
  if (gibberish) flags.push("BLANK");
  else if (overall.hit.length === 0) flags.push("IRRELEVANT");
  const confidence = gibberish || cov <= 0.1 || cov >= 0.75 ? 0.9 : 0.55;
  const missing = [...model].filter((k) => !have.has(k)).slice(0, 8);
  return {
    score,
    coverage: cov,
    confidence,
    criteria,
    matched: overall.hit.slice(0, 8),
    missing,
    flags,
    rationale: gibberish
      ? "The answer does not contain meaningful text."
      : `Keyword match: ${overall.hit.length} of the model answer's key terms found (${Math.round(cov * 100)}% coverage)${tooShort ? "; the answer is very short" : ""}. Marks are approximate — a reviewer can change them.`,
  };
}
