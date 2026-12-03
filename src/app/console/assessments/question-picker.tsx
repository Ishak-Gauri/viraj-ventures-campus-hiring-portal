"use client";

import { useEffect, useMemo, useState } from "react";
import { Loader2, Search } from "lucide-react";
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

const PER_PAGE = 10;

/**
 * Pick existing approved questions from the role bank while creating a test paper.
 * Selected ids are sent as hidden "pick" fields; the server builds one section per subject.
 */
export function QuestionPicker({ roleId }: { roleId: string }) {
  const [list, setList] = useState<BankQ[]>([]);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [q, setQ] = useState("");
  const [subject, setSubject] = useState("");
  const [diff, setDiff] = useState("");
  const [page, setPage] = useState(1);

  useEffect(() => {
    setPicked(new Set());
    setList([]);
    if (!roleId) return;
    setLoading(true);
    fetch(`/api/console/bank-questions?role=${encodeURIComponent(roleId)}`)
      .then((r) => r.json())
      .then((d) => setList(d.questions ?? []))
      .catch(() => setList([]))
      .finally(() => setLoading(false));
  }, [roleId]);

  const subjects = useMemo(() => [...new Set(list.map((x) => x.subject))], [list]);
  const shown = useMemo(
    () =>
      list.filter(
        (x) =>
          (!subject || x.subject === subject) &&
          (!diff || x.difficulty === diff) &&
          (!q || `${x.stem} ${x.topic ?? ""}`.toLowerCase().includes(q.toLowerCase())),
      ),
    [list, subject, diff, q],
  );
  const pages = Math.max(1, Math.ceil(shown.length / PER_PAGE));
  const p = Math.min(page, pages);
  const view = shown.slice((p - 1) * PER_PAGE, p * PER_PAGE);
  const allShownPicked = shown.length > 0 && shown.every((x) => picked.has(x.id));
  const toggle = (id: string) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const bySubject = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of list) if (picked.has(x.id)) m.set(x.subject, (m.get(x.subject) ?? 0) + 1);
    return [...m.entries()];
  }, [list, picked]);

  if (!roleId) return <p className="text-sm text-slate-500">Choose the job role above first — its questions will appear here.</p>;
  if (loading)
    return (
      <p className="flex items-center gap-2 text-sm text-slate-500">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading questions…
      </p>
    );
  if (!list.length)
    return <p className="text-sm text-slate-500">This role bank has no approved questions yet. Create the test now and add questions with AI on the next page.</p>;

  return (
    <div className="space-y-3">
      {[...picked].map((id) => (
        <input key={id} type="hidden" name="pick" value={id} />
      ))}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <input
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            placeholder="Search questions…"
            aria-label="Search questions"
            className="h-10 w-full rounded-lg border border-slate-300 bg-white pl-9 pr-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
        </div>
        <select value={subject} onChange={(e) => { setSubject(e.target.value); setPage(1); }} aria-label="Subject" className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
          <option value="">All subjects</option>
          {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={diff} onChange={(e) => { setDiff(e.target.value); setPage(1); }} aria-label="Difficulty" className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm">
          <option value="">Any difficulty</option>
          <option value="EASY">Easy</option>
          <option value="MEDIUM">Medium</option>
          <option value="HARD">Hard</option>
        </select>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-brand-50/60 px-3 py-2 text-sm ring-1 ring-brand-200">
        <span>
          <b className="text-slate-900">{picked.size}</b> selected
          {bySubject.length > 0 && <span className="text-slate-600"> · {bySubject.map(([s, n]) => `${s}: ${n}`).join(" · ")}</span>}
        </span>
        <span className="flex gap-3">
          <button
            type="button"
            className="font-medium text-brand-700 hover:underline"
            onClick={() =>
              setPicked((s) => {
                const n = new Set(s);
                for (const x of shown) {
                  if (allShownPicked) n.delete(x.id);
                  else n.add(x.id);
                }
                return n;
              })
            }
          >
            {allShownPicked ? "Unselect shown" : `Select all shown (${shown.length})`}
          </button>
          {picked.size > 0 && (
            <button type="button" className="font-medium text-slate-600 hover:underline" onClick={() => setPicked(new Set())}>
              Clear
            </button>
          )}
        </span>
      </div>

      <div className="overflow-hidden rounded-lg border border-slate-200">
        <div className="scroll-x overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead className="border-b-2 border-slate-300 bg-slate-100 text-xs uppercase tracking-wide text-slate-600">
              <tr>
                <th className="w-10 border-r border-slate-200 px-3 py-2.5" />
                <th className="border-r border-slate-200 px-3 py-2.5">Question</th>
                <th className="border-r border-slate-200 px-3 py-2.5">Subject</th>
                <th className="border-r border-slate-200 px-3 py-2.5">Type</th>
                <th className="border-r border-slate-200 px-3 py-2.5">Difficulty</th>
                <th className="px-3 py-2.5 text-right">Marks</th>
              </tr>
            </thead>
            <tbody>
              {view.map((x) => {
                const on = picked.has(x.id);
                return (
                  <tr key={x.id} onClick={() => toggle(x.id)} className={on ? "cursor-pointer border-b border-slate-200 bg-brand-50/50" : "cursor-pointer border-b border-slate-200 hover:bg-slate-50"}>
                    <td className="border-r border-slate-200 px-3 py-2.5 text-center">
                      <input type="checkbox" checked={on} onChange={() => toggle(x.id)} onClick={(e) => e.stopPropagation()} aria-label="Select question" className="h-4 w-4 accent-brand-600" />
                    </td>
                    <td className="border-r border-slate-200 px-3 py-2.5 text-slate-900">{x.stem}</td>
                    <td className="border-r border-slate-200 px-3 py-2.5 text-xs text-slate-600">{x.subject}</td>
                    <td className="whitespace-nowrap border-r border-slate-200 px-3 py-2.5 text-xs">{titleCase(x.type)}</td>
                    <td className="border-r border-slate-200 px-3 py-2.5">
                      <Badge tone={x.difficulty === "EASY" ? "green" : x.difficulty === "HARD" ? "red" : "amber"}>{titleCase(x.difficulty)}</Badge>
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{x.marks}</td>
                  </tr>
                );
              })}
              {view.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-sm text-slate-500">No questions match.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
          <span>
            Showing {shown.length ? (p - 1) * PER_PAGE + 1 : 0}–{Math.min(p * PER_PAGE, shown.length)} of {shown.length}
          </span>
          {pages > 1 && (
            <span className="flex flex-wrap items-center gap-1">
              {Array.from({ length: pages }, (_, n) => n + 1).map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setPage(n)}
                  className={n === p ? "h-7 min-w-7 rounded-md bg-ink px-2 font-semibold text-brand-300" : "h-7 min-w-7 rounded-md px-2 hover:bg-white"}
                >
                  {n}
                </button>
              ))}
            </span>
          )}
        </div>
      </div>
      <p className="text-xs text-slate-500">
        One section is made for each subject you pick from (e.g. Aptitude, Technical). Every student gets all the selected questions, in a mixed-up order. You can
        change “questions per student” later in Section settings to give each student a random set instead.
      </p>
    </div>
  );
}
