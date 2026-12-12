"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { ClientPager } from "@/components/client-pager";
import { Badge } from "@/components/ui/badge";
import { titleCase } from "@/lib/utils";

interface BankQ {
  id: string;
  stem: string;
  type: string;
  difficulty: string;
  marks: number;
  subject: string;
  topic: string | null;
}
interface PageData {
  total: number;
  bankTotal: number;
  subjects: { name: string; count: number }[];
  questions: BankQ[];
}

const PER_PAGE = 10;
const MAX_PICK = 1000;
const TYPE_LABEL: Record<string, string> = { SINGLE_CHOICE: "Single choice", MULTIPLE_CHOICE: "Multiple choice", TRUE_FALSE: "True / False", SUBJECTIVE: "Written answer" };
const control =
  "h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-800 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20";

/**
 * Pick approved questions from the role bank while creating a test paper.
 * The bank is searched and paged on the server (10 per page), so 10,000+ questions stay fast.
 * Selected ids are sent as hidden "pick" fields; the server builds one section per subject.
 */
export function QuestionPicker({ roleId }: { roleId: string }) {
  const [picked, setPicked] = useState<Map<string, BankQ>>(new Map());
  const [view, setView] = useState<"bank" | "selected">("bank");
  const [q, setQ] = useState("");
  const [debounced, setDebounced] = useState("");
  const [subject, setSubject] = useState("");
  const [diff, setDiff] = useState("");
  const [type, setType] = useState("");
  const [page, setPage] = useState(1);
  const [selPage, setSelPage] = useState(1);
  const [data, setData] = useState<PageData | null>(null);
  const [loading, setLoading] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [note, setNote] = useState("");
  /** Per-section settings (key = subject): name and questions per student */
  const [secCfg, setSecCfg] = useState<Record<string, { title: string; count: string }>>({});
  const headBox = useRef<HTMLInputElement>(null);

  // New role → start over
  useEffect(() => {
    setPicked(new Map());
    setSecCfg({});
    setData(null);
    setPage(1);
    setSubject("");
    setView("bank");
  }, [roleId]);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);

  const params = useMemo(() => {
    const p = new URLSearchParams({ role: roleId });
    if (debounced) p.set("q", debounced);
    if (subject) p.set("subject", subject);
    if (diff) p.set("difficulty", diff);
    if (type) p.set("type", type);
    return p;
  }, [roleId, debounced, subject, diff, type]);

  useEffect(() => {
    if (!roleId) return;
    const ctrl = new AbortController();
    setLoading(true);
    const p = new URLSearchParams(params);
    p.set("page", String(page));
    fetch(`/api/console/bank-questions?${p}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: PageData | null) => d && setData(d))
      .catch(() => {})
      .finally(() => !ctrl.signal.aborted && setLoading(false));
    return () => ctrl.abort();
  }, [params, page, roleId]);

  const rows = data?.questions ?? [];
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PER_PAGE));
  const pageAll = rows.length > 0 && rows.every((x) => picked.has(x.id));
  const pageSome = rows.some((x) => picked.has(x.id));
  useEffect(() => {
    if (headBox.current) headBox.current.indeterminate = pageSome && !pageAll;
  }, [pageSome, pageAll]);

  const selected = useMemo(() => [...picked.values()], [picked]);
  const selPages = Math.max(1, Math.ceil(selected.length / PER_PAGE));
  const sp = Math.min(selPage, selPages);
  const selRows = selected.slice((sp - 1) * PER_PAGE, sp * PER_PAGE);
  const bySubject = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of selected) m.set(x.subject, (m.get(x.subject) ?? 0) + 1);
    return [...m.entries()];
  }, [selected]);
  const marks = selected.reduce((n, x) => n + x.marks, 0);
  const sections = bySubject.map(([key, n]) => {
    const cfg = secCfg[key];
    const count = cfg ? Math.min(n, Math.max(1, Math.floor(Number(cfg.count) || 0))) : n;
    const sMarks = selected.filter((x) => x.subject === key).reduce((a, x) => a + x.marks, 0);
    return { key, picked: n, title: cfg?.title ?? key, countRaw: cfg?.count ?? String(n), count, avgMarks: n ? sMarks / n : 0 };
  });
  const perStudent = sections.reduce((a, x) => a + x.count, 0);
  const perStudentMarks = Math.round(sections.reduce((a, x) => a + x.count * x.avgMarks, 0) * 10) / 10;
  const setCfg = (key: string, patch: Partial<{ title: string; count: string }>, picked: number) =>
    setSecCfg((c) => ({ ...c, [key]: { title: c[key]?.title ?? key, count: c[key]?.count ?? String(picked), ...patch } }));

  const add = (list: BankQ[]) =>
    setPicked((s) => {
      const n = new Map(s);
      for (const x of list) {
        if (n.size >= MAX_PICK) break;
        n.set(x.id, x);
      }
      return n;
    });
  const remove = (ids: string[]) =>
    setPicked((s) => {
      const n = new Map(s);
      for (const id of ids) n.delete(id);
      return n;
    });
  const toggle = (x: BankQ) => (picked.has(x.id) ? remove([x.id]) : add([x]));

  async function selectAllMatching() {
    setBulkBusy(true);
    setNote("");
    try {
      const p = new URLSearchParams(params);
      p.set("ids", "1");
      const r = await fetch(`/api/console/bank-questions?${p}`);
      if (!r.ok) throw new Error();
      const d = (await r.json()) as { questions: BankQ[]; capped: boolean };
      add(d.questions);
      if (d.capped || picked.size + d.questions.length > MAX_PICK) setNote(`A test paper can take up to ${MAX_PICK.toLocaleString("en-IN")} picked questions.`);
    } catch {
      setNote("Could not load all matching questions. Try again.");
    } finally {
      setBulkBusy(false);
    }
  }

  const resetFilters = () => {
    setQ("");
    setSubject("");
    setDiff("");
    setType("");
    setPage(1);
  };
  const filtered = !!(debounced || subject || diff || type);

  if (!roleId)
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/60 px-4 py-8 text-center text-sm text-slate-500">
        Choose the job role above. Its approved questions appear here.
      </div>
    );
  if (data && data.bankTotal === 0)
    return (
      <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50/60 px-4 py-8 text-center text-sm text-slate-500">
        This bank has no approved questions yet. Create the test now and add questions with AI on the next page.
      </div>
    );

  const tabCls = (on: boolean) =>
    `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${on ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200" : "text-slate-600 hover:text-slate-900"}`;

  return (
    <div className="space-y-4">
      {[...picked.keys()].map((id) => (
        <input key={id} type="hidden" name="pick" value={id} />
      ))}
      {sections.map((x) => (
        <span key={x.key} hidden>
          <input type="hidden" name="secKey" value={x.key} />
          <input type="hidden" name="secTitle" value={x.title} />
          <input type="hidden" name="secCount" value={x.count} />
        </span>
      ))}

      {/* Selection summary */}
      <div className="flex flex-col gap-3 rounded-xl border border-[#e6d9bf] bg-[#fbf6ea] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm text-slate-700">
            <b className="text-lg font-semibold tabular-nums text-slate-900">{picked.size.toLocaleString("en-IN")}</b> selected
            {picked.size > 0 && <span className="text-slate-500"> · {marks} marks</span>}
          </p>
          {bySubject.length > 0 && (
            <p className="mt-1 flex flex-wrap gap-1.5">
              {bySubject.map(([s, n]) => (
                <span key={s} className="rounded-full border border-[#e6d9bf] bg-white px-2 py-0.5 text-xs text-slate-700">
                  {s} <b className="font-semibold tabular-nums">{n}</b>
                </span>
              ))}
            </p>
          )}
        </div>
        <nav aria-label="Show" className="inline-flex w-fit shrink-0 rounded-lg bg-white/70 p-1 ring-1 ring-[#e6d9bf]">
          <button type="button" className={tabCls(view === "bank")} onClick={() => setView("bank")}>
            Bank <span className="rounded-full bg-slate-100 px-1.5 text-xs tabular-nums text-slate-600">{(data?.bankTotal ?? 0).toLocaleString("en-IN")}</span>
          </button>
          <button type="button" className={tabCls(view === "selected")} onClick={() => { setView("selected"); setSelPage(1); }}>
            Selected <span className="rounded-full bg-slate-100 px-1.5 text-xs tabular-nums text-slate-600">{picked.size.toLocaleString("en-IN")}</span>
          </button>
        </nav>
      </div>

      {sections.length > 0 && (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5">
            <p className="text-sm font-semibold text-slate-900">Sections this test will have</p>
            <p className="text-xs text-slate-600">
              Each student gets <b className="font-semibold tabular-nums text-slate-900">{perStudent}</b> question{perStudent === 1 ? "" : "s"} ·{" "}
              <b className="font-semibold tabular-nums text-slate-900">{perStudentMarks}</b> marks
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] table-fixed border-collapse text-left text-sm">
              <colgroup>
                <col className="w-16" />
                <col />
                <col className="w-28" />
                <col className="w-48" />
              </colgroup>
              <thead className="border-b border-slate-200 bg-[#f8f1e3] text-xs font-semibold uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="border-r border-slate-200 px-3 py-2.5 text-center">S.No</th>
                  <th className="border-r border-slate-200 px-3 py-2.5">Section name</th>
                  <th className="border-r border-slate-200 px-3 py-2.5 text-right">Picked</th>
                  <th className="px-3 py-2.5">Questions per student</th>
                </tr>
              </thead>
              <tbody>
                {sections.map((x, i) => (
                  <tr key={x.key} className="border-b border-slate-200 last:border-b-0">
                    <td className="border-r border-slate-200 px-3 py-2 text-center tabular-nums text-slate-500">{i + 1}</td>
                    <td className="border-r border-slate-200 px-3 py-2">
                      <input
                        value={x.title}
                        maxLength={120}
                        onChange={(e) => setCfg(x.key, { title: e.target.value }, x.picked)}
                        aria-label={`Name of section ${i + 1}`}
                        className={`${control} h-9 w-full`}
                      />
                    </td>
                    <td className="border-r border-slate-200 px-3 py-2 text-right tabular-nums text-slate-700">{x.picked}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          max={x.picked}
                          value={x.countRaw}
                          onChange={(e) => setCfg(x.key, { count: e.target.value }, x.picked)}
                          aria-label={`Questions per student in section ${i + 1}`}
                          className={`${control} h-9 w-20 tabular-nums`}
                        />
                        <span className="text-xs text-slate-500">{x.count === x.picked ? "all" : `random ${x.count} of ${x.picked}`}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {view === "bank" && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-[minmax(0,2fr)_repeat(3,minmax(0,1fr))]">
          <div className="relative col-span-2 md:col-span-4 xl:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Search question or topic"
              aria-label="Search questions"
              className={`${control} w-full pl-9`}
            />
          </div>
          <select value={subject} onChange={(e) => { setSubject(e.target.value); setPage(1); }} aria-label="Subject" className={control}>
            <option value="">All subjects</option>
            {data?.subjects.map((s) => (
              <option key={s.name} value={s.name}>{s.name} ({s.count})</option>
            ))}
          </select>
          <select value={diff} onChange={(e) => { setDiff(e.target.value); setPage(1); }} aria-label="Difficulty" className={control}>
            <option value="">Any difficulty</option>
            <option value="EASY">Easy</option>
            <option value="MEDIUM">Medium</option>
            <option value="HARD">Hard</option>
          </select>
          <select value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} aria-label="Question type" className={`${control} col-span-2 md:col-span-1`}>
            <option value="">Any type</option>
            {Object.entries(TYPE_LABEL).map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        {/* Bulk bar */}
        <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2 text-sm">
          {view === "bank" ? (
            <>
              <span className="flex items-center gap-2 text-slate-600">
                {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-400" aria-hidden />}
                {total.toLocaleString("en-IN")} question{total === 1 ? "" : "s"}
                {filtered && (
                  <button type="button" onClick={resetFilters} className="inline-flex items-center gap-1 font-medium text-slate-500 hover:text-slate-900">
                    <X className="h-3.5 w-3.5" aria-hidden /> Clear filters
                  </button>
                )}
              </span>
              <span className="flex flex-wrap items-center gap-3">
                {total > rows.length && (
                  <button type="button" disabled={bulkBusy} onClick={selectAllMatching} className="inline-flex items-center gap-1.5 font-medium text-brand-700 hover:underline disabled:opacity-60">
                    {bulkBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />}
                    Select all {Math.min(total, MAX_PICK).toLocaleString("en-IN")} matching
                  </button>
                )}
                {picked.size > 0 && (
                  <button type="button" onClick={() => setPicked(new Map())} className="font-medium text-slate-600 hover:text-red-600">
                    Clear selection
                  </button>
                )}
              </span>
            </>
          ) : (
            <>
              <span className="text-slate-600">Questions going into this test</span>
              {picked.size > 0 && (
                <button type="button" onClick={() => setPicked(new Map())} className="font-medium text-slate-600 hover:text-red-600">
                  Remove all
                </button>
              )}
            </>
          )}
        </div>
        {note && <p className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">{note}</p>}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] table-fixed border-collapse text-left text-sm">
            <colgroup>
              <col className="w-12" />
              <col className="w-16" />
              <col />
              <col className="w-36" />
              <col className="w-36" />
              <col className="w-28" />
              <col className="w-20" />
            </colgroup>
            <thead className="border-b border-slate-200 bg-[#f8f1e3] text-xs font-semibold uppercase tracking-wide text-slate-600">
              <tr>
                <th className="border-r border-slate-200 px-3 py-3 text-center">
                  {view === "bank" ? (
                    <input
                      ref={headBox}
                      type="checkbox"
                      checked={pageAll}
                      disabled={!rows.length}
                      onChange={() => (pageAll ? remove(rows.map((x) => x.id)) : add(rows))}
                      aria-label="Select all on this page"
                      className="h-4 w-4 accent-brand-600"
                    />
                  ) : (
                    <span className="sr-only">Remove</span>
                  )}
                </th>
                <th className="border-r border-slate-200 px-3 py-3 text-center">S.No</th>
                <th className="border-r border-slate-200 px-3 py-3">Question</th>
                <th className="border-r border-slate-200 px-3 py-3">Subject</th>
                <th className="border-r border-slate-200 px-3 py-3">Type</th>
                <th className="border-r border-slate-200 px-3 py-3">Difficulty</th>
                <th className="px-3 py-3 text-right">Marks</th>
              </tr>
            </thead>
            <tbody className={loading && view === "bank" ? "opacity-60" : undefined}>
              {(view === "bank" ? rows : selRows).map((x, i) => {
                const on = picked.has(x.id);
                const sno = (view === "bank" ? (page - 1) * PER_PAGE : (sp - 1) * PER_PAGE) + i + 1;
                return (
                  <tr
                    key={x.id}
                    onClick={() => (view === "bank" ? toggle(x) : undefined)}
                    className={`border-b border-slate-200 last:border-b-0 ${view === "bank" ? "cursor-pointer" : ""} ${on && view === "bank" ? "bg-[#fbf6ea]" : "hover:bg-slate-50"}`}
                  >
                    <td className="border-r border-slate-200 px-3 py-3 text-center align-top">
                      {view === "bank" ? (
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => toggle(x)}
                          onClick={(e) => e.stopPropagation()}
                          aria-label={`Select question ${sno}`}
                          className="h-4 w-4 accent-brand-600"
                        />
                      ) : (
                        <button
                          type="button"
                          onClick={() => remove([x.id])}
                          className="grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                          aria-label={`Remove question ${sno}`}
                          title="Remove from this test"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                    <td className="border-r border-slate-200 px-3 py-3 text-center align-top tabular-nums text-slate-500">{sno}</td>
                    <td className="border-r border-slate-200 px-3 py-3 align-top">
                      <p className="line-clamp-2 text-slate-900" title={x.stem}>{x.stem}</p>
                      {x.topic && <p className="mt-0.5 truncate text-xs text-slate-500">{x.topic}</p>}
                    </td>
                    <td className="truncate border-r border-slate-200 px-3 py-3 align-top text-xs text-slate-600" title={x.subject}>{x.subject}</td>
                    <td className="whitespace-nowrap border-r border-slate-200 px-3 py-3 align-top text-xs text-slate-700">{TYPE_LABEL[x.type] ?? titleCase(x.type)}</td>
                    <td className="border-r border-slate-200 px-3 py-3 align-top">
                      <Badge tone={x.difficulty === "EASY" ? "green" : x.difficulty === "HARD" ? "red" : "amber"}>{titleCase(x.difficulty)}</Badge>
                    </td>
                    <td className="px-3 py-3 text-right align-top tabular-nums">{x.marks}</td>
                  </tr>
                );
              })}
              {(view === "bank" ? !loading && rows.length === 0 : selRows.length === 0) && (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    {view === "selected" ? "No questions selected yet. Tick questions in the Bank tab." : filtered ? "No question matches these filters." : "Loading…"}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <ClientPager
          perPage={PER_PAGE}
          page={view === "bank" ? page : sp}
          pages={view === "bank" ? pages : selPages}
          total={view === "bank" ? total : selected.length}
          onPage={view === "bank" ? setPage : setSelPage}
        />
      </div>

      <p className="text-xs leading-relaxed text-slate-500">
        One section is made for each subject you pick from (e.g. Aptitude, Technical). Set “questions per student” lower than “picked” to give every student a
        different random set from that section. You can change all of this later on the test paper page.
      </p>
    </div>
  );
}
