import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
import { periodStartsIST } from "@/lib/ai/usage";
import { priceFor } from "@/lib/ai/pricing";
import { viaGateway } from "@/lib/ai/openai";
import { Card, CardHeader, PageHeader, StatCard } from "@/components/ui/card";
import { Badge, type Tone } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { formatDateTime } from "@/lib/utils";
import { Pagination, pageOf } from "@/components/pagination";
import { SelectAll } from "@/components/select-all";
import { ConfirmButton } from "@/components/confirm-button";
import { Trash2 } from "lucide-react";
import { deleteAiEvent, deleteAiEvents } from "./actions";

export const dynamic = "force-dynamic";
export const metadata = { title: "AI usage & cost" };

const usd = (n: number) => (n >= 1 ? `$${n.toFixed(2)}` : `$${n.toFixed(4)}`);
const int = (n: number) => n.toLocaleString("en-IN");
const OP_LABEL: Record<string, string> = { QUESTION_GENERATION: "Question generation", ANSWER_EVALUATION: "Written-answer marking" };
const PAGE_SIZE = 10;
const STATUS_TONE: Record<string, Tone> = { OK: "green", ERROR: "red", RESERVED: "amber", SKIPPED: "brand", BLOCKED_BUDGET: "red", BLOCKED_DUPLICATE: "amber" };

export default async function AiUsagePage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  await requireStaff("ai.usage.view");
  const page = pageOf((await searchParams).page);
  const settings = await getSettings();
  const { day, month } = periodStartsIST();

  const [monthGroups, todayAgg, statusCounts, recent, questionsServed, bankTotals, events, eventTotal] = await Promise.all([
    prisma.aiUsage.groupBy({
      by: ["operation", "model"],
      where: { createdAt: { gte: month }, status: { in: ["OK", "ERROR"] } },
      _count: { _all: true },
      _sum: { inputTokens: true, cachedInputTokens: true, outputTokens: true, costUsd: true },
    }),
    prisma.aiUsage.aggregate({ where: { createdAt: { gte: day }, status: { in: ["OK", "ERROR"] } }, _sum: { costUsd: true }, _count: { _all: true } }),
    prisma.aiUsage.groupBy({ by: ["operation", "status"], where: { createdAt: { gte: month } }, _count: { _all: true } }),
    prisma.aiUsage.findMany({ orderBy: { createdAt: "desc" }, take: 25, select: { gatewayCache: true } }),
    prisma.attemptQuestion.count({ where: { attempt: { startedAt: { gte: month } } } }),
    prisma.question.groupBy({ by: ["source"], where: { status: "APPROVED" }, _count: { _all: true } }),
    prisma.aiUsage.findMany({ orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.aiUsage.count(),
  ]);

  const count = (op: string, status: string) => statusCounts.find((s) => s.operation === op && s.status === status)?._count._all ?? 0;
  const monthCost = monthGroups.reduce((a, g) => a + (g._sum.costUsd ?? 0), 0);
  const monthCalls = monthGroups.reduce((a, g) => a + g._count._all, 0);
  const inputTokens = monthGroups.reduce((a, g) => a + (g._sum.inputTokens ?? 0), 0);
  const cachedTokens = monthGroups.reduce((a, g) => a + (g._sum.cachedInputTokens ?? 0), 0);
  const outputTokens = monthGroups.reduce((a, g) => a + (g._sum.outputTokens ?? 0), 0);

  // Average real cost of one call per operation this month → used to price the calls we avoided.
  const avgCost = (op: string) => {
    const gs = monthGroups.filter((g) => g.operation === op);
    const calls = gs.reduce((a, g) => a + g._count._all, 0);
    return calls ? gs.reduce((a, g) => a + (g._sum.costUsd ?? 0), 0) / calls : 0;
  };
  const skippedEval = count("ANSWER_EVALUATION", "SKIPPED");
  const skippedGen = count("QUESTION_GENERATION", "SKIPPED");
  const blockedBudget = count("QUESTION_GENERATION", "BLOCKED_BUDGET") + count("ANSWER_EVALUATION", "BLOCKED_BUDGET");
  const blockedDup = count("QUESTION_GENERATION", "BLOCKED_DUPLICATE");
  const estSaved = skippedEval * avgCost("ANSWER_EVALUATION") + (skippedGen + blockedDup) * avgCost("QUESTION_GENERATION");
  const cacheSaved = monthGroups.reduce((a, g) => {
    const p = priceFor(g.model).price;
    return a + ((g._sum.cachedInputTokens ?? 0) * (p.input - p.cachedInput)) / 1_000_000;
  }, 0);
  const gatewayHits = recent.filter((r) => r.gatewayCache === "HIT").length;
  const approvedAi = bankTotals.find((b) => b.source === "AI")?._count._all ?? 0;
  const approvedAll = bankTotals.reduce((a, b) => a + b._count._all, 0);

  const budgetHint = (limit: number, spent: number) => (limit > 0 ? `${Math.round((spent / limit) * 100)}% of ${usd(limit)} budget` : "No budget set (Settings → AI)");

  return (
    <>
      <PageHeader
        title="AI usage & cost"
        description="Every OpenAI call made by this app: tokens, cost estimate from list prices, and the calls the app avoided. Your OpenAI invoice is the final figure."
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Spent today" value={usd(todayAgg._sum.costUsd ?? 0)} hint={budgetHint(settings.aiDailyBudgetUsd, todayAgg._sum.costUsd ?? 0)} />
        <StatCard label="Spent this month" value={usd(monthCost)} hint={budgetHint(settings.aiMonthlyBudgetUsd, monthCost)} />
        <StatCard label="AI calls this month" value={int(monthCalls)} hint={`${int(todayAgg._count._all)} today · ${count("QUESTION_GENERATION", "ERROR") + count("ANSWER_EVALUATION", "ERROR")} failed`} />
        <StatCard label="Estimated saving this month" value={usd(estSaved + cacheSaved)} hint="Avoided calls × average call cost + prompt-cache discount" tone="green" />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Tokens in / out" value={`${int(inputTokens)} / ${int(outputTokens)}`} hint={`${int(cachedTokens)} input tokens served from OpenAI's prompt cache`} />
        <StatCard label="AI calls avoided" value={int(skippedEval + skippedGen + blockedDup)} hint={`${skippedEval} blank answers · ${skippedGen} bank reuses · ${blockedDup} duplicate clicks`} />
        <StatCard label="Questions served in tests" value={int(questionsServed)} hint="This month, all from the question banks — no AI used" />
        <StatCard
          label="Blocked by budget"
          value={int(blockedBudget)}
          hint={viaGateway() ? `Cloudflare AI Gateway: on · ${gatewayHits} cache hits in last 25 calls` : "Cloudflare AI Gateway: off (AI_GATEWAY_URL not set)"}
          tone={blockedBudget ? "red" : "slate"}
        />
      </div>

      <Card className="mt-6">
        <CardHeader title="This month by task and model" description={`Approved questions in banks: ${int(approvedAll)} (${int(approvedAi)} made by AI). Month and day start at midnight India time.`} />
        <Table>
          <THead>
            <TR>
              <TH>Task</TH>
              <TH>Model</TH>
              <TH className="text-right">Calls</TH>
              <TH className="text-right">Input tokens</TH>
              <TH className="text-right">Cached</TH>
              <TH className="text-right">Output tokens</TH>
              <TH className="text-right">Cost</TH>
              <TH className="text-right">Avg / call</TH>
            </TR>
          </THead>
          <TBody>
            {monthGroups.length === 0 && (
              <TR>
                <TD colSpan={8} className="text-center text-slate-500">No AI calls this month yet.</TD>
              </TR>
            )}
            {monthGroups.map((g) => (
              <TR key={`${g.operation}-${g.model}`}>
                <TD>{OP_LABEL[g.operation] ?? g.operation}</TD>
                <TD>
                  {g.model}
                  {!priceFor(g.model).known && <Badge tone="amber" className="ml-2">price unknown</Badge>}
                </TD>
                <TD className="text-right tabular-nums">{int(g._count._all)}</TD>
                <TD className="text-right tabular-nums">{int(g._sum.inputTokens ?? 0)}</TD>
                <TD className="text-right tabular-nums">{int(g._sum.cachedInputTokens ?? 0)}</TD>
                <TD className="text-right tabular-nums">{int(g._sum.outputTokens ?? 0)}</TD>
                <TD className="text-right tabular-nums">{usd(g._sum.costUsd ?? 0)}</TD>
                <TD className="text-right tabular-nums">{usd((g._sum.costUsd ?? 0) / Math.max(1, g._count._all))}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>

      <Card className="mt-6">
        <CardHeader
          title={`AI events (${int(eventTotal)})`}
          description="Newest first, 10 per page. Includes avoided (SKIPPED) and blocked calls. Candidate answers are never stored here. Deleting an event also removes its cost from the totals above."
        />
        <form action={deleteAiEvents}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3 text-sm">
            <span className="text-slate-500">Tick events, then delete them together — or use the bin on a row.</span>
            <ConfirmButton
              message="Delete the ticked AI events? Their cost will no longer count in today's and this month's totals."
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-sm font-medium text-red-700 hover:bg-red-50"
            >
              <Trash2 className="h-4 w-4" aria-hidden /> Delete selected
            </ConfirmButton>
          </div>
          <div className="max-h-[60vh] overflow-auto overscroll-contain">
            <table className="w-full min-w-[980px] border-collapse text-left text-sm">
              <thead className="sticky top-0 z-10 border-b-2 border-slate-300 bg-slate-100 text-xs uppercase tracking-wide text-slate-600">
                <tr>
                  <TH className="w-10 text-center"><SelectAll label="Select all on this page" /></TH>
                  <TH>Time</TH>
                  <TH>Task</TH>
                  <TH>Status</TH>
                  <TH>Model</TH>
                  <TH className="text-right">Tokens in / cached / out</TH>
                  <TH className="text-right">Cost</TH>
                  <TH className="text-right">Time</TH>
                  <TH>Note</TH>
                  <TH className="w-16 text-center">Delete</TH>
                </tr>
              </thead>
              <TBody>
                {events.length === 0 && (
                  <TR>
                    <TD colSpan={10} className="py-8 text-center text-slate-500">No AI events yet.</TD>
                  </TR>
                )}
                {events.map((r) => {
                  const running = r.status === "RESERVED";
                  return (
                    <TR key={r.id}>
                      <TD className="text-center">
                        <input
                          type="checkbox"
                          name="ids"
                          value={r.id}
                          disabled={running}
                          aria-label={`Select event from ${formatDateTime(r.createdAt)}`}
                          className="h-4 w-4 accent-brand-600"
                        />
                      </TD>
                      <TD className="whitespace-nowrap">{formatDateTime(r.createdAt)}</TD>
                      <TD className="whitespace-nowrap">{OP_LABEL[r.operation] ?? r.operation}</TD>
                      <TD className="whitespace-nowrap">
                        <Badge tone={STATUS_TONE[r.status] ?? "slate"}>{r.status.replace("_", " ")}</Badge>
                        {r.gatewayCache && <Badge tone="violet" className="ml-1">CF {r.gatewayCache}</Badge>}
                      </TD>
                      <TD className="whitespace-nowrap font-mono text-xs">{r.model}</TD>
                      <TD className="whitespace-nowrap text-right tabular-nums">
                        {int(r.inputTokens)} / {int(r.cachedInputTokens)} / {int(r.outputTokens)}
                      </TD>
                      <TD className="text-right tabular-nums">{usd(r.costUsd)}</TD>
                      <TD className="text-right tabular-nums">{r.durationMs != null ? `${(r.durationMs / 1000).toFixed(1)}s` : "—"}</TD>
                      <TD className="max-w-xs truncate text-slate-500" title={r.note ?? ""}>{r.note ?? ""}</TD>
                      <TD className="text-center">
                        {running ? (
                          <span className="text-xs text-slate-400" title="Call still running">—</span>
                        ) : (
                          <ConfirmButton
                            formAction={deleteAiEvent.bind(null, r.id)}
                            message={`Delete this ${OP_LABEL[r.operation] ?? r.operation} event (${usd(r.costUsd)})? Its cost will no longer count in the totals.`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-red-200 bg-white text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden />
                            <span className="sr-only">Delete</span>
                          </ConfirmButton>
                        )}
                      </TD>
                    </TR>
                  );
                })}
              </TBody>
            </table>
          </div>
        </form>
        <Pagination page={page} pageSize={PAGE_SIZE} total={eventTotal} params={{}} />
      </Card>
    </>
  );
}
