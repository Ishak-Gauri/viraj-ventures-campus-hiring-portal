import Link from "next/link";
import {
  Building2,
  CalendarDays,
  Check,
  ExternalLink,
  Eye,
  FileSearch,
  GraduationCap,
  Mail,
  Phone,
  PlusCircle,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import { requireStaff } from "@/lib/auth";
import { Card, EmptyState, PageHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Pagination, pageOf } from "@/components/pagination";
import { SearchBar } from "@/components/search-bar";
import { ConfirmButton } from "@/components/confirm-button";
import { cn, formatDateTime } from "@/lib/utils";
import { CAMPUS_STATUSES, modeLabel, statusLabel } from "@/lib/campus-request";
import { deleteCampusRequest, resendCampusAckMail, resendCampusDriveMail, updateCampusRequest } from "./actions";
import { mailConfigured } from "@/lib/mail/mailer";

export const metadata = { title: "Campus requests" };
export const dynamic = "force-dynamic";

const PAGE_SIZE = 10;
const TONE: Record<string, "amber" | "violet" | "green" | "slate" | "red"> = {
  NEW: "amber",
  CONTACTED: "violet",
  SCHEDULED: "green",
  CLOSED: "slate",
  DECLINED: "red",
};
const LIVE = ["PUBLISHED", "ACTIVE"];

interface DriveInfo {
  id: string;
  name: string;
  status: string;
  startsAt: Date | null;
  endsAt: Date | null;
  assessment: { status: string } | null;
  roles: { assessment: { status: string } }[];
  _count: { candidates: number };
}

const driveSelect = {
  id: true,
  name: true,
  status: true,
  startsAt: true,
  endsAt: true,
  assessment: { select: { status: true } },
  roles: { select: { assessment: { select: { status: true } } } },
  _count: { select: { candidates: true } },
} satisfies Prisma.DriveSelect;

/** Registration is over: the drive was closed / archived, or its closing time has passed. */
const isFinished = (d: DriveInfo, now: Date) =>
  d.status === "CLOSED" ||
  d.status === "ARCHIVED" ||
  (!!d.endsAt && d.endsAt <= now);
/** Every step is done: open, not ended, and at least one live test — students can register. */
const isLive = (d: DriveInfo, now: Date) =>
  d.status === "OPEN" &&
  (!d.endsAt || d.endsAt > now) &&
  (d.roles.some((r) => LIVE.includes(r.assessment.status)) ||
    LIVE.includes(d.assessment?.status ?? ""));

export default async function CampusRequestsPage({
  searchParams,
}: {
  searchParams: Promise<{
    status?: string;
    q?: string;
    page?: string;
    open?: string;
  }>;
}) {
  await requireStaff("drives.manage");
  const now = new Date();
  const mailOn = mailConfigured();

  // A request whose drive has finished registration becomes "Closed" by itself (also when the closing time passes).
  const scheduled = await prisma.campusRequest.findMany({
    where: { status: "SCHEDULED", driveId: { not: null } },
    select: { id: true, driveId: true },
  });
  if (scheduled.length) {
    const ds = await prisma.drive.findMany({
      where: { id: { in: scheduled.map((r) => r.driveId as string) } },
      select: driveSelect,
    });
    const done = new Set(ds.filter((d) => isFinished(d, now)).map((d) => d.id));
    const closeIds = scheduled
      .filter((r) => done.has(r.driveId as string))
      .map((r) => r.id);
    if (closeIds.length)
      await prisma.campusRequest.updateMany({
        where: { id: { in: closeIds } },
        data: { status: "CLOSED" },
      });
  }

  const sp = await searchParams;
  const page = pageOf(sp.page);
  const status = CAMPUS_STATUSES.some((s) => s.value === sp.status)
    ? sp.status
    : undefined;
  const q = (sp.q ?? "").trim();
  const where: Prisma.CampusRequestWhereInput = {
    ...(status ? { status } : {}),
    ...(q
      ? {
          OR: [
            { collegeName: { contains: q, mode: "insensitive" } },
            { city: { contains: q, mode: "insensitive" } },
            { state: { contains: q, mode: "insensitive" } },
            { coordinatorName: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
            { phone: { contains: q } },
          ],
        }
      : {}),
  };
  const [counts, total, rows] = await Promise.all([
    prisma.campusRequest.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.campusRequest.count({ where }),
    prisma.campusRequest.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
  ]);
  // The drives made from these requests (to show "See full report" instead of "Create drive")
  const driveIds = rows.map((r) => r.driveId).filter((x): x is string => !!x);
  const drives = driveIds.length
    ? await prisma.drive.findMany({
        where: { id: { in: driveIds } },
        select: driveSelect,
      })
    : [];
  const driveOf = new Map(drives.map((d) => [d.id, d]));

  const countOf = (s?: string) =>
    s
      ? (counts.find((c) => c.status === s)?._count._all ?? 0)
      : counts.reduce((a, c) => a + c._count._all, 0);
  const tabHref = (s?: string) => {
    const p = new URLSearchParams();
    if (s) p.set("status", s);
    if (q) p.set("q", q);
    return `?${p.toString()}`;
  };

  return (
    <>
      <PageHeader
        title="Campus requests"
        description="Colleges that asked for a campus drive from the public form. Call the coordinator, update the status, and create the drive in one click."
        actions={
          <a
            href="/campus-drive-request"
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <ExternalLink className="h-4 w-4" /> Open public form
          </a>
        }
      />

      <div
        className="mb-4 flex flex-wrap gap-2"
        role="tablist"
        aria-label="Status"
      >
        {[{ value: undefined, label: "All" }, ...CAMPUS_STATUSES].map((t) => {
          const active = status === t.value;
          return (
            <Link
              key={t.label}
              role="tab"
              aria-selected={active}
              href={tabHref(t.value)}
              className={cn(
                "inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium",
                active
                  ? "bg-slate-900 text-white"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50",
              )}
            >
              {t.label}
              <span
                className={cn(
                  "rounded-md px-1.5 text-xs tabular-nums",
                  active ? "bg-white/20" : "bg-slate-100",
                )}
              >
                {countOf(t.value)}
              </span>
            </Link>
          );
        })}
      </div>
      <div className="mb-4 max-w-xl">
        <SearchBar
          placeholder="Search college, city, coordinator, e-mail or phone"
          value={q}
        />
      </div>

      <Card>
        {rows.length === 0 ? (
          <EmptyState
            title={
              q || status ? "No matching requests" : "No campus requests yet"
            }
            description={
              q || status
                ? undefined
                : "When a placement coordinator fills the public form, it shows up here and is e-mailed to the recruitment team."
            }
          />
        ) : (
          <div className="max-h-[70vh] divide-y divide-slate-200 overflow-y-auto overscroll-contain">
            {rows.map((r) => {
              const drive = r.driveId ? driveOf.get(r.driveId) : undefined;
              const finished = !!drive && isFinished(drive, now);
              const live = !!drive && isLive(drive, now);
              return (
                <details key={r.id} open={sp.open === r.id} className="group">
                  <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2 px-5 py-4 hover:bg-slate-50 marker:hidden">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-brand-50 ring-1 ring-brand-200">
                      <Building2
                        className="h-5 w-5 text-brand-700"
                        aria-hidden
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold text-slate-900">
                        {r.collegeName}
                      </span>
                      <span className="block truncate text-xs text-slate-500">
                        {r.city}, {r.state} · {r.coordinatorName} (
                        {r.designation}) · {formatDateTime(r.createdAt)}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1 text-sm tabular-nums text-slate-700">
                      <Users className="h-4 w-4 text-slate-400" aria-hidden />{" "}
                      {r.studentsCount}
                    </span>
                    <span className="hidden items-center gap-1 sm:inline-flex" aria-label="E-mails sent to the coordinator">
                      <MailDot on={!!r.ackMailSentAt} label={r.ackMailSentAt ? "Confirmation e-mail sent" : "Confirmation e-mail not recorded"} n={1} />
                      <MailDot on={!!r.driveMailSentAt} label={r.driveMailSentAt ? "Drive link e-mail sent" : "Drive link e-mail not sent yet"} n={2} />
                    </span>
                    <Badge tone={TONE[r.status] ?? "slate"}>
                      {statusLabel(r.status)}
                    </Badge>
                    <span className="font-mono text-xs text-slate-400">
                      #{r.id.slice(-6).toUpperCase()}
                    </span>
                  </summary>

                  <div className="grid gap-6 border-t border-slate-100 bg-slate-50/60 px-5 py-5 lg:grid-cols-[minmax(0,1fr)_340px]">
                    <div className="space-y-4 text-sm">
                      <div className="flex flex-wrap gap-2">
                        <a
                          href={`tel:${r.phone}`}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-ink px-3 text-xs font-semibold text-brand-300 hover:brightness-125"
                        >
                          <Phone className="h-3.5 w-3.5" /> {r.phone}
                        </a>
                        <a
                          href={`mailto:${r.email}`}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Mail className="h-3.5 w-3.5" /> {r.email}
                        </a>
                        {r.website && (
                          <a
                            href={r.website}
                            target="_blank"
                            rel="noreferrer noopener"
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <ExternalLink className="h-3.5 w-3.5" /> Website
                          </a>
                        )}
                      </div>

                      {/* E-mails to the coordinator */}
                      <MailTimeline
                        mailOn={mailOn}
                        now={now}
                        email={r.email}
                        requestId={r.id}
                        createdAt={r.createdAt}
                        ackAt={r.ackMailSentAt}
                        driveAt={r.driveMailSentAt}
                        drive={drive ? { id: drive.id, name: drive.name, status: drive.status, startsAt: drive.startsAt } : null}
                      />
                      <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
                        {[
                          [GraduationCap, "Courses", r.courses],
                          [
                            CalendarDays,
                            "Passing-out year(s)",
                            r.graduationYears,
                          ],
                          [
                            CalendarDays,
                            "Preferred dates",
                            r.preferredDates ?? "—",
                          ],
                          [Building2, "Drive mode", modeLabel(r.mode)],
                          [
                            Users,
                            "Roles of interest",
                            r.rolesInterested ?? "—",
                          ],
                        ].map(([Icon, k, v]) => {
                          const I = Icon as typeof Building2;
                          return (
                            <div key={k as string}>
                              <dt className="flex items-center gap-1.5 text-xs font-medium uppercase tracking-wide text-slate-500">
                                <I className="h-3.5 w-3.5" aria-hidden />{" "}
                                {k as string}
                              </dt>
                              <dd className="mt-0.5 break-words text-slate-800">
                                {v as string}
                              </dd>
                            </div>
                          );
                        })}
                      </dl>
                      {r.message && (
                        <div>
                          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
                            Message
                          </p>
                          <p className="mt-1 whitespace-pre-line rounded-lg border border-slate-200 bg-white p-3 text-slate-800">
                            {r.message}
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="space-y-3">
                      <form
                        action={updateCampusRequest.bind(null, r.id)}
                        className="space-y-3 rounded-xl border border-slate-200 bg-white p-4"
                      >
                        <label
                          className="block text-xs font-medium uppercase tracking-wide text-slate-500"
                          htmlFor={`st-${r.id}`}
                        >
                          Status
                        </label>
                        <select
                          id={`st-${r.id}`}
                          name="status"
                          defaultValue={r.status}
                          className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm"
                        >
                          {CAMPUS_STATUSES.map((s) => (
                            <option key={s.value} value={s.value}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                        {r.status !== "DECLINED" && (
                          <p className="text-xs text-slate-500">
                            Saving as <b>Not accepted</b> e-mails {r.coordinatorName} that the request was not accepted.
                          </p>
                        )}
                        <label
                          className="block text-xs font-medium uppercase tracking-wide text-slate-500"
                          htmlFor={`nt-${r.id}`}
                        >
                          Private note
                        </label>
                        <textarea
                          id={`nt-${r.id}`}
                          name="adminNote"
                          rows={3}
                          defaultValue={r.adminNote ?? ""}
                          placeholder="e.g. Called on 9 Dec, drive fixed for 15 Jan"
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                        <button className="h-9 w-full rounded-lg bg-slate-900 text-sm font-semibold text-white hover:bg-slate-800">
                          Save
                        </button>
                        <p className="text-xs text-slate-500">
                          Saving a note on a <b>New</b> request marks it{" "}
                          <b>Contacted</b>. Creating a drive marks it{" "}
                          <b>Drive scheduled</b>; when that drive&apos;s
                          registration closes it becomes <b>Closed</b>.
                        </p>
                      </form>

                      {drive && (
                        <p className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-600">
                          Drive: <b className="text-slate-900">{drive.name}</b>{" "}
                          · {drive._count.candidates} registered ·{" "}
                          <span
                            className={
                              finished
                                ? "font-medium text-slate-700"
                                : live
                                  ? "font-medium text-emerald-700"
                                  : "font-medium text-amber-700"
                            }
                          >
                            {finished
                              ? "Registration closed"
                              : live
                                ? "Live"
                                : "Setup not finished"}
                          </span>
                        </p>
                      )}

                      {/* No drive yet → "Create drive". Drive created → "View drive" (opens it). Drive live, or registration over → "See full report". */}
                      {!drive ? (
                        <Link
                          href={`/console/drives/new?from=${r.id}`}
                          className="bg-gold-gradient flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold text-ink shadow-sm hover:brightness-105"
                        >
                          <PlusCircle className="h-4 w-4" /> Create drive for
                          this college
                        </Link>
                      ) : live || finished ? (
                        <Link
                          href={`/console/reports/${drive.id}`}
                          className="bg-gold-gradient flex h-10 items-center justify-center gap-2 rounded-lg text-sm font-semibold text-ink shadow-sm hover:brightness-105"
                        >
                          <FileSearch className="h-4 w-4" /> See full report
                        </Link>
                      ) : (
                        <Link
                          href={`/console/drives/${drive.id}`}
                          className="flex h-10 items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50"
                        >
                          <Eye className="h-4 w-4" /> View drive
                        </Link>
                      )}

                      <form action={deleteCampusRequest.bind(null, r.id)}>
                        <ConfirmButton
                          message={
                            !r.driveId && (r.status === "NEW" || r.status === "CONTACTED")
                              ? `Delete the request from ${r.collegeName}? ${r.coordinatorName} (${r.email}) will get an e-mail that the request was not accepted. This cannot be undone.`
                              : `Delete the request from ${r.collegeName}? This cannot be undone.`
                          }
                          className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-red-200 bg-white text-xs font-medium text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Delete request
                        </ConfirmButton>
                      </form>
                    </div>
                  </div>
                </details>
              );
            })}
          </div>
        )}
        <Pagination
          page={page}
          pageSize={PAGE_SIZE}
          total={total}
          params={{ status, q: q || undefined }}
        />
      </Card>
    </>
  );
}

/** Small numbered mail marker in the list row: filled = sent. */
function MailDot({ on, label, n }: { on: boolean; label: string; n: number }) {
  return (
    <span
      title={label}
      className={cn(
        "inline-flex h-6 items-center gap-0.5 rounded-full px-1.5 text-[11px] font-semibold",
        on ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200" : "bg-slate-100 text-slate-400 ring-1 ring-slate-200",
      )}
    >
      <Mail className="h-3 w-3" aria-hidden />
      {n}
    </span>
  );
}

/** What the college coordinator has been e-mailed: 1) request received, 2) drive link when the drive opens. */
function MailTimeline({
  mailOn,
  now,
  email,
  requestId,
  createdAt,
  ackAt,
  driveAt,
  drive,
}: {
  mailOn: boolean;
  now: Date;
  email: string;
  requestId: string;
  createdAt: Date;
  ackAt: Date | null;
  driveAt: Date | null;
  drive: { id: string; name: string; status: string; startsAt: Date | null } | null;
}) {
  const recent = now.getTime() - createdAt.getTime() < 10 * 60_000;
  const opensLater = !!drive?.startsAt && drive.startsAt > now;
  const driveOpen = drive?.status === "OPEN";
  const steps: { title: string; done: boolean; text: React.ReactNode; action?: React.ReactNode }[] = [
    {
      title: "Request received",
      done: true,
      text: formatDateTime(createdAt),
    },
    {
      title: "Confirmation e-mail",
      done: !!ackAt,
      text: ackAt ? (
        <>Sent to {email} on {formatDateTime(ackAt)}</>
      ) : !mailOn ? (
        "E-mail is not set up on the server, so nothing was sent."
      ) : recent ? (
        "Sending…"
      ) : (
        "Not recorded (sent before tracking started, or it failed)."
      ),
      action: mailOn ? (
        <form action={resendCampusAckMail.bind(null, requestId)}>
          <ConfirmButton message={`Send the "request received" e-mail to ${email} again?`} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
            <Send className="h-3 w-3" aria-hidden /> {ackAt ? "Send again" : "Send now"}
          </ConfirmButton>
        </form>
      ) : undefined,
    },
    {
      title: "Drive created",
      done: !!drive,
      text: drive ? (
        <Link href={`/console/drives/${drive.id}`} className="text-brand-700 hover:underline">{drive.name}</Link>
      ) : (
        "Not yet — use “Create drive for this college”."
      ),
    },
    {
      title: "Drive link e-mail",
      done: !!driveAt,
      text: driveAt ? (
        <>Sent to {email} on {formatDateTime(driveAt)}</>
      ) : !drive ? (
        "Goes out when the drive opens."
      ) : !mailOn ? (
        "E-mail is not set up on the server, so it will not be sent."
      ) : !driveOpen ? (
        "Goes out when you open the drive."
      ) : opensLater ? (
        <>Scheduled for {formatDateTime(drive.startsAt!)}, when registration opens</>
      ) : (
        "Sending…"
      ),
      action:
        mailOn && drive && driveOpen && !opensLater ? (
          <form action={resendCampusDriveMail.bind(null, requestId)}>
            <ConfirmButton message={`Send the drive link and details to ${email}${driveAt ? " again" : " now"}?`} className="inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:underline">
              <Send className="h-3 w-3" aria-hidden /> {driveAt ? "Send again" : "Send now"}
            </ConfirmButton>
          </form>
        ) : undefined,
    },
  ];
  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
        <Mail className="h-4 w-4 text-slate-400" aria-hidden /> E-mails to the coordinator
      </h3>
      <ol className="mt-3 space-y-0">
        {steps.map((st, i) => (
          <li key={st.title} className="relative flex gap-3 pb-4 last:pb-0">
            {i < steps.length - 1 && <span className={cn("absolute left-[11px] top-6 h-[calc(100%-1.25rem)] w-px", st.done ? "bg-emerald-300" : "bg-slate-200")} aria-hidden />}
            <span
              className={cn(
                "relative z-10 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-bold",
                st.done ? "bg-emerald-600 text-white" : "bg-slate-100 text-slate-500 ring-1 ring-slate-200",
              )}
            >
              {st.done ? <Check className="h-3.5 w-3.5" aria-hidden /> : i + 1}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm font-medium text-slate-900">{st.title}</p>
                {st.action}
              </div>
              <p className="text-xs text-slate-600">{st.text}</p>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
