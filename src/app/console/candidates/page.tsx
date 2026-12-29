import Link from "next/link";
import { Download, FileSpreadsheet } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { can } from "@/lib/permissions";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/form";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination, pageOf } from "@/components/pagination";
import {
  candidateOrder,
  candidateWhere,
  type CandidateFilterParams,
} from "@/lib/candidate-filters";
import { cn, formatDateTime, pct } from "@/lib/utils";
import { DecisionSelect } from "./decision-select";
import { BulkBar } from "./bulk-bar";
import { bulkDecision, bulkDeleteCandidates } from "./actions";
import { SelectAll } from "@/components/select-all";
import { AutoSubmit } from "@/components/auto-submit";

export const metadata = { title: "Candidates" };
const PAGE_SIZE = 10;

const DECISION_TABS = [
  { key: "", label: "All" },
  { key: "UNDECIDED", label: "Undecided" },
  { key: "SELECTED", label: "Selected" },
  { key: "CONDITIONALLY_SELECTED", label: "Conditional" },
  { key: "ON_HOLD", label: "On hold" },
  { key: "REJECTED", label: "Rejected" },
];

export default async function CandidatesPage({
  searchParams,
}: {
  searchParams: Promise<CandidateFilterParams & { page?: string }>;
}) {
  const user = await requireStaff("candidates.view");
  const sp = await searchParams;
  const page = pageOf(sp.page);
  const where = candidateWhere(sp);
  const whereNoDecision = candidateWhere({ ...sp, decision: undefined });

  const [drives, rows, total, decisionCounts] = await Promise.all([
    prisma.drive.findMany({
      select: { id: true, name: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.candidate.findMany({
      where,
      orderBy: candidateOrder(sp.sort),
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: {
        id: true,
        fullName: true,
        rollNumber: true,
        candidateCode: true,
        college: true,
        course: true,
        drive: { select: { name: true } },
        role: { select: { title: true } },
        attempt: {
          select: {
            id: true,
            state: true,
            percentage: true,
            totalScore: true,
            maxScore: true,
            recommendation: true,
            hrDecision: true,
            submittedAt: true,
            tabSwitchCount: true,
          },
        },
      },
    }),
    prisma.candidate.count({ where }),
    prisma.attempt.groupBy({
      by: ["hrDecision"],
      where: { candidate: whereNoDecision },
      _count: { _all: true },
    }),
  ]);

  const dc = Object.fromEntries(
    decisionCounts.map((d) => [d.hrDecision, d._count._all]),
  ) as Record<string, number>;
  const allCount = Object.values(dc).reduce((a, b) => a + b, 0);
  const qs = (extra: Record<string, string | undefined>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...sp, ...extra }))
      if (v && k !== "page") p.set(k, v);
    return p.toString();
  };
  const exportQs = qs({});
  const canExport = can(user.role, "candidates.export");
  const canDecide = can(user.role, "candidates.decide");
  const canDelete = can(user.role, "candidates.delete");

  return (
    <>
      <PageHeader
        title="Candidates"
        description={`${total} candidate(s) match the current filters.`}
        actions={
          canExport && (
            <>
              <a
                href={`/api/export/candidates/xlsx?${exportQs}`}
                className="bg-gold-gradient inline-flex h-10 items-center gap-2 rounded-lg px-4 text-sm font-semibold text-ink shadow-sm hover:brightness-105"
              >
                <FileSpreadsheet className="h-4 w-4" /> Download Excel
              </a>
              <a
                href={`/api/export/candidates?${exportQs}`}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50"
              >
                <Download className="h-4 w-4" /> CSV
              </a>
            </>
          )
        }
      />

      {/* Decision tabs */}
      <div
        className="mb-4 flex flex-wrap gap-2"
        role="tablist"
        aria-label="Filter by HR decision"
      >
        {DECISION_TABS.map((t) => {
          const active = (sp.decision ?? "") === t.key;
          const n = t.key ? (dc[t.key] ?? 0) : allCount;
          return (
            <Link
              key={t.key || "all"}
              role="tab"
              aria-selected={active}
              href={`/console/candidates?${qs({ decision: t.key || undefined })}`}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium ring-1 transition",
                active
                  ? "bg-ink text-brand-300 ring-ink"
                  : "bg-white text-slate-600 ring-slate-200 hover:bg-slate-50",
              )}
            >
              {t.label}
              <span
                className={cn(
                  "rounded-md px-1.5 text-xs tabular-nums",
                  active
                    ? "bg-brand-500/20 text-brand-200"
                    : "bg-slate-100 text-slate-600",
                )}
              >
                {n}
              </span>
            </Link>
          );
        })}
      </div>

      <Card className="mb-4 p-4">
        <form
          method="get"
          className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4"
          key={JSON.stringify(sp)}
        >
          <AutoSubmit />
          {sp.decision && (
            <input type="hidden" name="decision" value={sp.decision} />
          )}
          <Input
            name="q"
            placeholder="Search name, Candidate ID, exact roll no., email or mobile"
            defaultValue={sp.q}
            className="lg:col-span-2"
            aria-label="Search"
          />
          <Select name="drive" defaultValue={sp.drive ?? ""} aria-label="Drive">
            <option value="">All drives</option>
            {drives.map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}
              </option>
            ))}
          </Select>
          <Input
            name="role"
            placeholder="Job role"
            defaultValue={sp.role}
            aria-label="Job role"
          />
          <Input
            name="college"
            placeholder="College"
            defaultValue={sp.college}
            aria-label="College"
          />
          <Input
            name="course"
            placeholder="Course"
            defaultValue={sp.course}
            aria-label="Course"
          />
          <Select
            name="state"
            defaultValue={sp.state ?? ""}
            aria-label="Test status"
          >
            <option value="">Test status: any</option>
            <option value="REGISTERED">Registered, not started</option>
            <option value="IN_PROGRESS">In progress</option>
            <option value="COMPLETED">Completed (any)</option>
            <option value="EVALUATING">Evaluating</option>
            <option value="EVALUATED">Evaluated</option>
            <option value="PENDING">Result pending review</option>
          </Select>
          {sp.rec && <input type="hidden" name="rec" value={sp.rec} />}
          <div className="grid grid-cols-2 gap-3">
            <Input
              name="min"
              type="number"
              min={0}
              max={100}
              placeholder="Min %"
              defaultValue={sp.min}
              aria-label="Minimum percentage"
            />
            <Input
              name="max"
              type="number"
              min={0}
              max={100}
              placeholder="Max %"
              defaultValue={sp.max}
              aria-label="Maximum percentage"
            />
          </div>
          <Select name="sort" defaultValue={sp.sort ?? ""} aria-label="Sort">
            <option value="">Sort: highest score</option>
            <option value="submitted">Sort: latest submitted</option>
            <option value="recent">Sort: latest registered</option>
            <option value="name">Sort: name A–Z</option>
          </Select>
          <div className="flex gap-2 lg:col-span-2 lg:justify-end">
            <Link
              href="/console/candidates"
              className="inline-flex h-10 items-center rounded-lg px-4 text-sm text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            >
              Reset
            </Link>
            <Button type="submit" variant="secondary" className="px-6">
              Apply filters
            </Button>
          </div>
        </form>
      </Card>

      <Card>
        {rows.length === 0 ? (
          <EmptyState
            title="No candidates match"
            description="Change the filters or decision tab."
          />
        ) : (
          <form>
            {(canDecide || canExport || canDelete) && (
              <BulkBar
                action={bulkDecision}
                canDecide={canDecide}
                canExport={canExport}
                deleteAction={bulkDeleteCandidates}
                canDelete={canDelete}
                total={total}
                filters={
                  Object.fromEntries(
                    Object.entries(sp).filter(
                      ([k, v]) =>
                        k !== "page" && typeof v === "string" && v !== "",
                    ),
                  ) as Record<string, string>
                }
              />
            )}
            <Table className="min-w-[1000px]">
              <THead>
                <tr>
                  <TH className="w-10 text-center">
                    <SelectAll label="Select all on this page" />
                  </TH>
                  <TH>Candidate</TH>
                  <TH>College / course</TH>
                  <TH>Test status</TH>
                  <TH className="text-right">Score</TH>
                  <TH>HR decision</TH>
                </tr>
              </THead>
              <TBody>
                {rows.map((c) => (
                  <TR key={c.id}>
                    <TD className="text-center">
                      <input
                        type="checkbox"
                        name="ids"
                        value={c.id}
                        aria-label={`Select ${c.fullName}`}
                        className="h-4 w-4 accent-brand-600"
                      />
                    </TD>
                    <TD>
                      <Link
                        href={`/console/candidates/${c.id}`}
                        className="font-medium text-slate-900 hover:text-brand-700"
                      >
                        {c.fullName}
                      </Link>
                      <p className="text-xs text-slate-500">
                        <span className="font-mono font-semibold text-slate-700">
                          {c.candidateCode ?? "—"}
                        </span>{" "}
                        · Roll {c.rollNumber} · {c.drive.name}
                      </p>
                      {c.role && (
                        <p className="mt-0.5 text-xs font-medium text-brand-700">
                          {c.role.title}
                        </p>
                      )}
                      <div className="mt-1.5 flex flex-wrap gap-3 text-xs">
                        <Link
                          href={`/console/candidates/${c.id}`}
                          className="font-medium text-slate-600 underline-offset-2 hover:text-brand-700 hover:underline"
                        >
                          View answers
                        </Link>
                        {c.attempt &&
                          !["REGISTERED", "IN_PROGRESS"].includes(
                            c.attempt.state,
                          ) && (
                            <>
                              <Link
                                href={`/console/candidates/${c.id}/sheet`}
                                className="font-medium text-slate-600 underline-offset-2 hover:text-brand-700 hover:underline"
                              >
                                Answer sheet
                              </Link>
                              <a
                                href={`/api/export/candidates/${c.id}/pdf`}
                                className="font-medium text-brand-700 underline-offset-2 hover:underline"
                              >
                                PDF
                              </a>
                            </>
                          )}
                      </div>
                    </TD>
                    <TD className="text-sm">
                      {c.college}
                      <p className="text-xs text-slate-500">{c.course}</p>
                    </TD>
                    <TD>
                      <StatusBadge status={c.attempt?.state} />
                      {c.attempt?.submittedAt && (
                        <p className="mt-1 text-xs text-slate-500">
                          {formatDateTime(c.attempt.submittedAt)}
                        </p>
                      )}
                      {!!c.attempt?.tabSwitchCount && (
                        <p className="mt-0.5 text-[11px] font-medium text-red-600">
                          {c.attempt.tabSwitchCount} tab switch(es)
                        </p>
                      )}
                    </TD>
                    <TD className="text-right tabular-nums">
                      {c.attempt?.percentage != null ? (
                        <>
                          <span className="font-semibold text-slate-900">
                            {pct(c.attempt.percentage)}
                          </span>
                          <p className="text-xs text-slate-500">
                            {c.attempt.totalScore}/{c.attempt.maxScore}
                          </p>
                        </>
                      ) : (
                        "—"
                      )}
                    </TD>
                    <TD>
                      {c.attempt && canDecide ? (
                        <DecisionSelect
                          attemptId={c.attempt.id}
                          candidateId={c.id}
                          current={c.attempt.hrDecision}
                          disabled={c.attempt.state !== "EVALUATED"}
                        />
                      ) : (
                        <StatusBadge status={c.attempt?.hrDecision} />
                      )}
                    </TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </form>
        )}
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={total}
          params={{ ...sp, page: undefined }}
        />
      </Card>
    </>
  );
}
