"use client";

import { useState } from "react";
import Link from "next/link";
import { Trash2 } from "lucide-react";
import { ClientPager } from "@/components/client-pager";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ConfirmButton } from "@/components/confirm-button";
import { titleCase } from "@/lib/utils";
import { removeFromPool } from "../actions";

export interface PoolItem {
  id: string;
  text: string;
  topic: string | null;
  ai: boolean;
  type: string;
  difficulty: string;
  marks: number;
  status: string;
}

const PER_PAGE = 10;

/** A section's question pool: bordered table, 10 per page, remove button while the test is editable. */
export function PoolList({ items, assessmentId, sectionId, editable }: { items: PoolItem[]; assessmentId: string; sectionId: string; editable: boolean }) {
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(items.length / PER_PAGE));
  const p = Math.min(page, pages);
  const view = items.slice((p - 1) * PER_PAGE, p * PER_PAGE);

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <Table className="min-w-[720px]">
        <THead>
          <tr>
            <TH className="w-14 text-center">S.No</TH>
            <TH>Question</TH>
            <TH>Type</TH>
            <TH>Difficulty</TH>
            <TH className="text-right">Marks</TH>
            <TH>Status</TH>
            {editable && <TH className="w-14 text-center">Remove</TH>}
          </tr>
        </THead>
        <TBody>
          {view.map((q, i) => (
            <TR key={q.id}>
              <TD className="text-center tabular-nums text-slate-400">{(p - 1) * PER_PAGE + i + 1}</TD>
              <TD>
                <Link href={`/console/questions/${q.id}`} className="break-words text-slate-900 hover:text-brand-700">
                  {q.text}
                </Link>
                {(q.topic || q.ai) && (
                  <p className="mt-0.5 text-xs text-slate-500">
                    {q.topic}
                    {q.ai ? `${q.topic ? " · " : ""}AI` : ""}
                  </p>
                )}
              </TD>
              <TD className="whitespace-nowrap text-xs">{titleCase(q.type)}</TD>
              <TD>
                <Badge tone={q.difficulty === "EASY" ? "green" : q.difficulty === "HARD" ? "red" : "amber"}>{titleCase(q.difficulty)}</Badge>
              </TD>
              <TD className="text-right tabular-nums">{q.marks}</TD>
              <TD>
                <StatusBadge status={q.status} />
              </TD>
              {editable && (
                <TD className="text-center">
                  <form action={removeFromPool.bind(null, assessmentId, sectionId, q.id)}>
                    <ConfirmButton
                      message="Remove this question from the section? It stays in the role bank."
                      className="inline-grid h-8 w-8 place-items-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" aria-label="Remove from section" />
                    </ConfirmButton>
                  </form>
                </TD>
              )}
            </TR>
          ))}
        </TBody>
      </Table>
      <ClientPager page={p} pages={pages} total={items.length} perPage={PER_PAGE} onPage={setPage} />
    </div>
  );
}
