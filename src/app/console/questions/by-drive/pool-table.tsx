"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Lock, Pencil, Trash2 } from "lucide-react";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { ConfirmButton } from "@/components/confirm-button";
import { titleCase } from "@/lib/utils";
import { deleteOneQuestion, removeFromSection, setQuestionActive } from "./actions";

export interface PoolRow {
  id: string;
  text: string;
  type: string;
  difficulty: string;
  marks: number;
  status: string;
  used: number;
}

const PER_PAGE = 10;
const small = "h-7 whitespace-nowrap rounded-md border border-slate-300 bg-white px-2 text-[11px] font-medium text-slate-700 hover:bg-slate-50";

/** Section question pool as a bordered table, 10 per page, with active/inactive/remove/delete. */
export function PoolTable({ rows, testId, sectionId, locked }: { rows: PoolRow[]; testId: string; sectionId: string; locked: boolean }) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(rows.length / PER_PAGE));
  const p = Math.min(page, pages);
  const view = rows.slice((p - 1) * PER_PAGE, p * PER_PAGE);

  if (!rows.length) return <p className="text-xs text-slate-500">No questions in this section.</p>;

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200">
      <Table className="min-w-[760px]">
        <THead>
          <tr>
            <TH className="w-12 text-center">#</TH>
            <TH>Question</TH>
            <TH>Type</TH>
            <TH>Difficulty</TH>
            <TH className="text-right">Marks</TH>
            <TH>Status</TH>
            <TH className="text-right">Actions</TH>
          </tr>
        </THead>
        <TBody>
          {view.map((q, i) => (
            <TR key={q.id} className={q.status === "ARCHIVED" ? "opacity-70" : undefined}>
              <TD className="text-center tabular-nums text-slate-400">{(p - 1) * PER_PAGE + i + 1}</TD>
              <TD>
                <Link href={`/console/questions/${q.id}`} className="break-words text-slate-900 hover:text-brand-700">
                  {q.text}
                </Link>
              </TD>
              <TD className="whitespace-nowrap text-xs">{titleCase(q.type)}</TD>
              <TD>
                <Badge tone={q.difficulty === "HARD" ? "red" : q.difficulty === "MEDIUM" ? "amber" : "green"}>{titleCase(q.difficulty)}</Badge>
              </TD>
              <TD className="text-right tabular-nums">{q.marks}</TD>
              <TD>
                {q.status === "APPROVED" ? (
                  <Badge tone="green">Active</Badge>
                ) : q.status === "ARCHIVED" ? (
                  <Badge tone="slate">Inactive</Badge>
                ) : (
                  <Badge tone="amber">{titleCase(q.status)}</Badge>
                )}
              </TD>
              <TD className="text-right">
                <span className="inline-flex flex-wrap items-center justify-end gap-1">
                  <Link href={`/console/questions/${q.id}`} className={`${small} inline-flex items-center gap-1`} title="Open the question to read or edit it">
                    <Pencil className="h-3 w-3" /> Edit
                  </Link>
                {locked ? (
                  <span className="inline-flex items-center gap-1 text-[11px] text-slate-400" title="This test is published, so questions cannot be removed from it. Make a new version of the test to change its questions.">
                    <Lock className="h-3 w-3" /> In live test
                  </span>
                ) : (
                  <>
                    <form action={setQuestionActive.bind(null, q.id, q.status !== "APPROVED")}>
                      <button className={small}>{q.status === "APPROVED" ? "Make inactive" : "Make active"}</button>
                    </form>
                    <form action={removeFromSection.bind(null, testId, sectionId, q.id)}>
                      <button className={small} title="Remove from this section only (stays in the bank)">
                        Remove
                      </button>
                    </form>
                    <form action={deleteOneQuestion.bind(null, q.id)}>
                      <ConfirmButton
                        message={q.used ? "This question was already used in a test, so it will be made inactive instead of deleted. Continue?" : "Delete this question from the bank?"}
                        className="inline-grid h-7 w-7 place-items-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-label="Delete question" />
                      </ConfirmButton>
                    </form>
                  </>
                )}
                </span>
              </TD>
            </TR>
          ))}
        </TBody>
      </Table>
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
        <span>
          Showing {(p - 1) * PER_PAGE + 1}–{Math.min(p * PER_PAGE, rows.length)} of {rows.length}
        </span>
        {(
          <span className="flex items-center gap-1">
            <button type="button" onClick={() => setPage(p - 1)} disabled={p === 1} className="grid h-7 w-7 place-items-center rounded-md hover:bg-white disabled:opacity-40" aria-label="Previous page">
              <ChevronLeft className="h-4 w-4" />
            </button>
            {Array.from({ length: pages }, (_, n) => n + 1).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setPage(n)}
                aria-current={n === p ? "page" : undefined}
                className={n === p ? "h-7 min-w-7 rounded-md bg-ink px-2 font-semibold text-brand-300" : "h-7 min-w-7 rounded-md px-2 hover:bg-white"}
              >
                {n}
              </button>
            ))}
            <button type="button" onClick={() => setPage(p + 1)} disabled={p === pages} className="grid h-7 w-7 place-items-center rounded-md hover:bg-white disabled:opacity-40" aria-label="Next page">
              <ChevronRight className="h-4 w-4" />
            </button>
          </span>
        )}
      </div>
    </div>
  );
}
