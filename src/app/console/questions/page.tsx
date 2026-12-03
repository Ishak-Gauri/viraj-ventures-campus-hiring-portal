import Link from "next/link";
import type { Difficulty, Prisma, QuestionSource, QuestionStatus, QuestionType } from "@prisma/client";
import { Flag, Plus, Sparkles } from "lucide-react";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Button, LinkButton } from "@/components/ui/button";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Input, Select } from "@/components/ui/form";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { Pagination, pageOf } from "@/components/pagination";
import { titleCase } from "@/lib/utils";
import { bulkStatusAction } from "./actions";
import { SelectAll } from "@/components/select-all";
import { ConfirmButton } from "@/components/confirm-button";
import { stripMarkdown } from "@/components/rich-text";
import { QuestionTabs } from "@/components/question-tabs";

export const metadata = { title: "Question bank" };
const PAGE_SIZE = 25;

const TYPES = ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SUBJECTIVE"];
const DIFFS = ["EASY", "MEDIUM", "HARD"];
const STATUSES = ["DRAFT", "APPROVED", "REJECTED", "ARCHIVED"];
const SOURCES = ["MANUAL", "AI", "IMPORT"];
const oneOf = (v: string | undefined, list: string[]) => !!v && list.includes(v);

type SP = { role?: string; q?: string; subject?: string; type?: string; difficulty?: string; status?: string; source?: string; flagged?: string; page?: string };

export default async function QuestionsPage({ searchParams }: { searchParams: Promise<SP> }) {
  await requireStaff("questions.manage");
  const sp = await searchParams;
  const page = pageOf(sp.page);

  const where: Prisma.QuestionWhereInput = {
    ...(sp.role === "none" ? { jobRoleId: null } : sp.role ? { jobRoleId: sp.role } : {}),
    ...(sp.q
      ? { OR: [{ stem: { contains: sp.q, mode: "insensitive" } }, { topic: { contains: sp.q, mode: "insensitive" } }, { tags: { has: sp.q.trim().toLowerCase() } }] }
      : {}),
    ...(sp.subject ? { subject: sp.subject } : {}),
    ...(oneOf(sp.type, TYPES) ? { type: sp.type as QuestionType } : {}),
    ...(oneOf(sp.difficulty, DIFFS) ? { difficulty: sp.difficulty as Difficulty } : {}),
    ...(oneOf(sp.status, STATUSES) ? { status: sp.status as QuestionStatus } : { status: { not: "ARCHIVED" } }),
    ...(oneOf(sp.source, SOURCES) ? { source: sp.source as QuestionSource } : {}),
    ...(sp.flagged ? { NOT: { flags: { isEmpty: true } } } : {}),
  };

  const roles = await prisma.jobRole.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true } });
  const [rows, total, subjects, statusCounts] = await Promise.all([
    prisma.question.findMany({
      where,
      orderBy: { updatedAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
      select: { id: true, stem: true, type: true, difficulty: true, topic: true, subject: true, marks: true, status: true, source: true, flags: true, version: true, jobRole: { select: { name: true } } },
    }),
    prisma.question.count({ where }),
    prisma.question.findMany({ where: { subject: { not: null } }, distinct: ["subject"], select: { subject: true }, take: 100 }),
    prisma.question.groupBy({ by: ["status"], _count: { _all: true } }),
  ]);
  const counts = Object.fromEntries(statusCounts.map((s) => [s.status, s._count._all]));

  return (
    <>
      <PageHeader
        title="Question bank"
        description={`${counts.APPROVED ?? 0} approved · ${counts.DRAFT ?? 0} awaiting review · ${counts.ARCHIVED ?? 0} archived`}
        actions={
          <>
            <LinkButton href="/console/generate" variant="outline">
              <Sparkles className="h-4 w-4" /> Generate with AI
            </LinkButton>
            <LinkButton href="/console/questions/new">
              <Plus className="h-4 w-4" /> New question
            </LinkButton>
          </>
        }
      />

      <QuestionTabs active="list" />
      <Card className="mb-4 p-4">
        <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" method="get">
          <Select name="role" defaultValue={sp.role ?? ""} aria-label="Job role">
            <option value="">Job role: all banks</option>
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            <option value="none">Unassigned (no role)</option>
          </Select>
          <Input name="q" placeholder="Search text or topic…" defaultValue={sp.q} aria-label="Search" />
          <Select name="subject" defaultValue={sp.subject ?? ""} aria-label="Subject">
            <option value="">Subject: all</option>
            {subjects.map((s) => (
              <option key={s.subject!} value={s.subject!}>
                {s.subject}
              </option>
            ))}
          </Select>
          <Select name="type" defaultValue={sp.type ?? ""} aria-label="Type">
            <option value="">Type: all</option>
            {["SINGLE_CHOICE", "MULTIPLE_CHOICE", "TRUE_FALSE", "SUBJECTIVE"].map((t) => (
              <option key={t} value={t}>{titleCase(t)}</option>
            ))}
          </Select>
          <Select name="difficulty" defaultValue={sp.difficulty ?? ""} aria-label="Difficulty">
            <option value="">Difficulty: any</option>
            {["EASY", "MEDIUM", "HARD"].map((t) => (
              <option key={t} value={t}>{titleCase(t)}</option>
            ))}
          </Select>
          <Select name="status" defaultValue={sp.status ?? ""} aria-label="Status">
            <option value="">Status: active (not archived)</option>
            {["DRAFT", "APPROVED", "REJECTED", "ARCHIVED"].map((t) => (
              <option key={t} value={t}>{titleCase(t)}</option>
            ))}
          </Select>
          <Select name="source" defaultValue={sp.source ?? ""} aria-label="Source">
            <option value="">Source: any</option>
            <option value="MANUAL">Manual</option>
            <option value="AI">AI generated</option>
            <option value="IMPORT">Imported</option>
          </Select>
          <div className="flex gap-2">
            <Link href="/console/questions" className="inline-flex h-10 items-center rounded-lg px-3 text-sm text-slate-500 hover:bg-slate-100">Reset</Link>
            <Button type="submit" variant="secondary" className="flex-1">Apply filters</Button>
          </div>
        </form>
      </Card>

      <Card>
        {rows.length === 0 ? (
          <EmptyState title="No questions match" description="Adjust the filters or add new questions." />
        ) : (
          <form action={bulkStatusAction}>
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 px-4 py-2.5 text-sm">
              <span className="text-slate-500">With selected:</span>
              <Button type="submit" name="status" value="APPROVED" size="sm" variant="success">Approve</Button>
              <Button type="submit" name="status" value="REJECTED" size="sm" variant="outline">Reject</Button>
              <Button type="submit" name="status" value="ARCHIVED" size="sm" variant="ghost">Archive</Button>
                  <ConfirmButton
                    name="status"
                    value="DELETE"
                    message="Delete the selected questions? Questions already used in a test are archived instead (results stay intact)."
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                  >
                    Delete
                  </ConfirmButton>
            </div>
            <Table>
              <THead>
                <tr>
                  <TH className="w-10 text-center"><SelectAll /></TH>
                  <TH>Question</TH>
                  <TH>Type</TH>
                  <TH>Difficulty</TH>
                  <TH>Marks</TH>
                  <TH>Status</TH>
                </tr>
              </THead>
              <TBody>
                {rows.map((q) => (
                  <TR key={q.id}>
                    <TD>
                      <input type="checkbox" name="ids" value={q.id} aria-label="Select question" className="h-4 w-4 accent-brand-700" />
                    </TD>
                    <TD className="max-w-xl">
                      <Link href={`/console/questions/${q.id}`} className="break-words font-medium text-slate-900 hover:text-brand-700">
                        {stripMarkdown(q.stem)}
                      </Link>
                      <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        {q.jobRole ? <Badge tone="brand">{q.jobRole.name}</Badge> : <Badge tone="red">No role</Badge>}
                        {q.subject && <span>{q.subject} ·</span>} {q.topic} · v{q.version}
                        {q.source === "AI" && <Badge tone="violet">AI</Badge>}
                        {q.flags.length > 0 && (
                          <Badge tone="amber">
                            <Flag className="h-3 w-3" /> {q.flags.map(titleCase).join(", ")}
                          </Badge>
                        )}
                      </p>
                    </TD>
                    <TD className="text-xs">{titleCase(q.type)}</TD>
                    <TD><Badge tone={q.difficulty === "EASY" ? "green" : q.difficulty === "HARD" ? "red" : "amber"}>{titleCase(q.difficulty)}</Badge></TD>
                    <TD className="tabular-nums">{q.marks}</TD>
                    <TD><StatusBadge status={q.status} /></TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </form>
        )}
        <Pagination page={page} pageSize={PAGE_SIZE} total={total} params={{ ...sp, page: undefined }} />
      </Card>
    </>
  );
}
