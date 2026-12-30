"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Eraser,
  LayoutGrid,
  Loader2,
  Check,
  Send,
  Timer,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { BrandMark } from "@/components/brand-mark";
import { cn } from "@/lib/utils";
import { RichText } from "@/components/rich-text";
import type { CandidateQuestionView } from "@/lib/types";
import type { CandidatePaths } from "@/lib/candidate-urls";

export interface ExamInitial {
  attemptId: string;
  state: string;
  candidateName: string;
  rollNumber: string;
  candidateCode: string;
  driveName: string;
  assessmentTitle: string;
  startedAt: string | null;
  expiresAt: string | null;
  serverNow: string;
  questions: CandidateQuestionView[];
}

export interface ProctorConfig {
  policy: "OFF" | "WARN" | "SUBMIT";
  rule: string | null;
  /** Also count clicking outside the browser window (not only tab switch / minimise). */
  strictFocus?: boolean;
  /** Warnings allowed before the test is submitted (0 for strict). */
  warnings?: number;
  /** Leaves the server has already counted for this attempt. */
  count?: number;
}

type Q = CandidateQuestionView;
type SaveState = "saved" | "pending" | "saving" | "offline";
interface PendingItem {
  id: string;
  seq: number;
  answerOptionIds?: string[];
  answerText?: string;
  markedForReview?: boolean;
  visited?: boolean;
}

const OBJECTIVE_DELAY = 300;
const TEXT_DELAY = 2500;
const VISIT_DELAY = 4000;
const LETTERS = "ABCDEFGHIJ";

/**
 * Same page width as the home page and the rest of the candidate side
 * (keep in sync with PUBLIC_CONTAINER in components/public-shell.tsx).
 * Hard-coded here because this is a client component and public-shell is a server component.
 */
const CONTAINER = "mx-auto w-full max-w-[1440px] px-4 sm:px-8 lg:px-10";

const lsKey = (id: string) => `cr:pending:${id}`;
const isAnswered = (q: Q) =>
  q.type === "SUBJECTIVE"
    ? q.answerText.trim().length > 0
    : q.answerOptionIds.length > 0;
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const withStatus = (q: Q): Q => ({
  ...q,
  status: isAnswered(q)
    ? "ANSWERED"
    : q.status === "NOT_VISITED"
      ? "NOT_VISITED"
      : "NOT_ANSWERED",
});

function fmt(ms: number) {
  const t = Math.ceil(ms / 1000);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function ExamClient({
  initial,
  proctor,
  paths,
  initialWarning = null,
}: {
  initial: ExamInitial;
  proctor: ProctorConfig;
  paths: CandidatePaths;
  /** Shown on load when the test was closed and opened again (counted as leaving). */
  initialWarning?: string | null;
}) {
  const router = useRouter();
  const [questions, setQuestions] = useState<Q[]>(initial.questions);
  const [idx, setIdx] = useState(0);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [online, setOnline] = useState(true);
  const [fatal, setFatal] = useState<{ title: string; message: string } | null>(
    null,
  );
  const [reviewOpen, setReviewOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [tabWarning, setTabWarning] = useState<string | null>(initialWarning);
  const lastViolation = useRef(0);
  // Leaving the test while offline locks the screen here at once; the server submits on reconnect.
  const [locked, setLockedState] = useState(false);
  const lockedRef = useRef(false);
  const setLocked = useCallback((v: boolean) => {
    lockedRef.current = v;
    setLockedState(v);
    if (v && document.activeElement instanceof HTMLElement)
      document.activeElement.blur();
  }, []);

  const pending = useRef(new Map<string, PendingItem>());
  const seqs = useRef(new Map(initial.questions.map((q) => [q.id, q.saveSeq])));
  const flushTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flushDue = useRef(Number.POSITIVE_INFINITY);
  const inflight = useRef<Promise<void> | null>(null);
  const again = useRef(false);
  const retryDelay = useRef(2000);
  const done = useRef(false);
  const submittingRef = useRef(false);
  const warned = useRef({ five: false, one: false });
  const questionTop = useRef<HTMLDivElement>(null);

  // ─── Server-authoritative clock ────────────────────────────────────
  const offset = useRef(new Date(initial.serverNow).getTime() - Date.now());
  const expiresAt = initial.expiresAt
    ? new Date(initial.expiresAt).getTime()
    : Date.now();
  const [now, setNow] = useState(() => Date.now() + offset.current);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + offset.current), 1000);
    return () => clearInterval(t);
  }, []);
  const remainingMs = Math.max(0, expiresAt - now);
  // Count-up clock: time used since the test started, out of the total allowed.
  const startedAtMs = initial.startedAt
    ? new Date(initial.startedAt).getTime()
    : expiresAt;
  const totalMs = Math.max(0, expiresAt - startedAtMs);
  const elapsedMs = Math.min(totalMs, Math.max(0, now - startedAtMs));
  const leaving = useRef(false); // true while the page is reloading / closing — never a violation
  const mountedAt = useRef(Date.now());

  // ─── Persistence helpers ───────────────────────────────────────────
  const persist = useCallback(() => {
    try {
      if (pending.current.size)
        localStorage.setItem(
          lsKey(initial.attemptId),
          JSON.stringify([...pending.current.values()]),
        );
      else localStorage.removeItem(lsKey(initial.attemptId));
    } catch {
      /* storage unavailable — server save still works */
    }
  }, [initial.attemptId]);

  const clearLocal = useCallback(() => {
    try {
      localStorage.removeItem(lsKey(initial.attemptId));
      sessionStorage.removeItem(`cr:idx:${initial.attemptId}`);
    } catch {}
  }, [initial.attemptId]);

  const handleCode = useCallback(
    (code: string | undefined, message: string | undefined) => {
      if (code === "EXPIRED" || code === "ALREADY_SUBMITTED") {
        done.current = true;
        clearLocal();
        router.replace(paths.submitted);
        return true;
      }
      if (
        code === "SESSION_REPLACED" ||
        code === "NO_SESSION" ||
        code === "NOT_FOUND"
      ) {
        done.current = true;
        setFatal({
          title:
            code === "SESSION_REPLACED"
              ? "Session opened elsewhere"
              : "Session expired",
          message:
            message ?? "Please resume your assessment from the drive page.",
        });
        return true;
      }
      return false;
    },
    [clearLocal, router],
  );

  // ─── Autosave engine ───────────────────────────────────────────────
  const flushRef = useRef<() => Promise<void>>(async () => {});

  const schedule = useCallback((ms: number) => {
    const due = Date.now() + ms;
    if (flushTimer.current && flushDue.current <= due) return;
    if (flushTimer.current) clearTimeout(flushTimer.current);
    flushDue.current = due;
    flushTimer.current = setTimeout(() => {
      flushTimer.current = null;
      flushDue.current = Number.POSITIVE_INFINITY;
      void flushRef.current();
    }, ms);
  }, []);

  flushRef.current = async () => {
    if (done.current) return;
    if (inflight.current) {
      again.current = true;
      return inflight.current;
    }
    if (flushTimer.current) {
      clearTimeout(flushTimer.current);
      flushTimer.current = null;
      flushDue.current = Number.POSITIVE_INFINITY;
    }
    const items = [...pending.current.values()];
    if (!items.length) {
      setSaveState("saved");
      return;
    }
    setSaveState("saving");
    const run = (async () => {
      try {
        const res = await fetch("/api/attempt/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          for (const it of items)
            if (pending.current.get(it.id)?.seq === it.seq)
              pending.current.delete(it.id);
          persist();
          retryDelay.current = 2000;
          if (typeof data.serverNow === "string") {
            const o = new Date(data.serverNow).getTime() - Date.now();
            if (Math.abs(o - offset.current) > 2000) offset.current = o; // correct large clock drift only
          }
          setSaveState(pending.current.size ? "pending" : "saved");
        } else if (!handleCode(data.code, data.error)) {
          throw new Error(`HTTP ${res.status}`);
        }
      } catch {
        if (done.current) return;
        setSaveState("offline");
        const d = retryDelay.current;
        retryDelay.current = Math.min(15000, d * 2);
        schedule(d);
      }
    })();
    inflight.current = run;
    await run;
    inflight.current = null;
    if (again.current) {
      again.current = false;
      if (pending.current.size && !done.current) await flushRef.current();
    }
  };

  const queue = useCallback(
    (id: string, patch: Omit<PendingItem, "id" | "seq">, delay: number) => {
      if (done.current || lockedRef.current) return; // no answers after the test was stopped
      const seq = (seqs.current.get(id) ?? 0) + 1;
      seqs.current.set(id, seq);
      pending.current.set(id, {
        ...(pending.current.get(id) ?? {}),
        ...patch,
        id,
        seq,
      });
      persist();
      setSaveState((s) => (s === "offline" ? s : "pending"));
      schedule(delay);
    },
    [persist, schedule],
  );

  const update = useCallback((id: string, fn: (q: Q) => Q) => {
    setQuestions((qs) => qs.map((q) => (q.id === id ? withStatus(fn(q)) : q)));
  }, []);

  // ─── Recovery: restore unsent local answers after refresh ─────────
  useEffect(() => {
    try {
      const savedIdx = Number(
        sessionStorage.getItem(`cr:idx:${initial.attemptId}`),
      );
      if (
        Number.isInteger(savedIdx) &&
        savedIdx > 0 &&
        savedIdx < initial.questions.length
      )
        setIdx(savedIdx);
      const raw = localStorage.getItem(lsKey(initial.attemptId));
      if (!raw) return;
      const byId = new Map(initial.questions.map((q) => [q.id, q]));
      const restore = (JSON.parse(raw) as PendingItem[]).filter(
        (it) => byId.has(it.id) && it.seq > byId.get(it.id)!.saveSeq,
      );
      if (!restore.length)
        return localStorage.removeItem(lsKey(initial.attemptId));
      for (const it of restore) {
        pending.current.set(it.id, it);
        seqs.current.set(it.id, it.seq);
      }
      setQuestions((qs) =>
        qs.map((q) => {
          const it = pending.current.get(q.id);
          if (!it) return q;
          return withStatus({
            ...q,
            status: q.status === "NOT_VISITED" ? "NOT_ANSWERED" : q.status,
            answerOptionIds: it.answerOptionIds ?? q.answerOptionIds,
            answerText: it.answerText ?? q.answerText,
            markedForReview: it.markedForReview ?? q.markedForReview,
          });
        }),
      );
      void flushRef.current();
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ─── Connectivity & page lifecycle ─────────────────────────────────
  useEffect(() => {
    const on = () => {
      setOnline(true);
      retryDelay.current = 2000;
      void flushRef.current();
    };
    const off = () => setOnline(false);
    const beforeUnload = (e: BeforeUnloadEvent) => {
      leaving.current = true; // refresh / close: do not treat the hidden page as a tab switch
      if (pending.current.size && !done.current) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const pageHide = () => {
      if (!pending.current.size || done.current) return;
      const blob = new Blob(
        [JSON.stringify({ items: [...pending.current.values()] })],
        { type: "application/json" },
      );
      navigator.sendBeacon?.("/api/attempt/save", blob);
    };
    setOnline(navigator.onLine);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    window.addEventListener("beforeunload", beforeUnload);
    window.addEventListener("pagehide", pageHide);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
      window.removeEventListener("beforeunload", beforeUnload);
      window.removeEventListener("pagehide", pageHide);
    };
  }, []);

  // ─── Back button: the candidate stays on the test ──────────────────
  // An extra history entry for this page means "Back" lands on the test again instead of the drive
  // page; the press is reported as leaving the test (drive rule: strict = submit, warn = warning).
  useEffect(() => {
    const here = window.location.href;
    window.history.pushState({ examGuard: true }, "", here);
    const onPop = () => {
      if (done.current) return;
      window.history.pushState({ examGuard: true }, "", here);
      window.dispatchEvent(new Event("exam:back"));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // ─── Proctoring: tab switch / leaving the window ───────────────────
  useEffect(() => {
    if (proctor.policy === "OFF") return;
    let blurTimer: ReturnType<typeof setTimeout> | null = null;

    // Each "leave" gets an id that is stored on the device first. Mobile browsers often freeze the
    // page the moment it is hidden, so the report goes out with sendBeacon (survives backgrounding)
    // and is sent again when the candidate returns (or reloads). The server counts each id once.
    // Every "leave" is queued on the device first (id + time + kind), so nothing is lost while the
    // candidate is offline or the browser freezes the page. Mobile browsers often freeze a hidden
    // page, so the first report goes out with sendBeacon; the queue is re-sent on return / reconnect
    // and the server counts each id only once.
    const OLD_KEY = `cr:viol:${initial.attemptId}`;
    const QKEY = `cr:vq:${initial.attemptId}`;
    type Leave = { vid: string; at: number; kind: "switch" | "back" | "reopen" };
    const newId = () =>
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    const readQ = (): Leave[] => {
      try {
        const q = JSON.parse(localStorage.getItem(QKEY) || "[]");
        const list: Leave[] = Array.isArray(q)
          ? q.filter((x) => x && typeof x.vid === "string")
          : [];
        const old = localStorage.getItem(OLD_KEY); // a leave stored by the previous version
        if (old) {
          if (!list.some((x) => x.vid === old))
            list.unshift({
              vid: old,
              at: Date.now(),
              kind: old.startsWith("back-") ? "back" : "switch",
            });
          localStorage.removeItem(OLD_KEY);
          localStorage.setItem(QKEY, JSON.stringify(list));
        }
        return list;
      } catch {
        return [];
      }
    };
    const writeQ = (q: Leave[]) => {
      try {
        if (q.length) localStorage.setItem(QKEY, JSON.stringify(q));
        else localStorage.removeItem(QKEY);
      } catch {}
    };

    // What the device knows: leaves the server already counted + leaves not yet sent.
    const allowed =
      proctor.policy === "WARN" ? Math.max(0, proctor.warnings ?? 0) : 0;
    const serverCount = { n: proctor.count ?? 0 };
    const enforceLocally = () => {
      const total = serverCount.n + readQ().length;
      if (total > allowed) {
        setLocked(true); // stop answering now; the server submits as soon as the queue reaches it
        setTabWarning(null);
      } else if (total > 0 && readQ().length) {
        const remaining = allowed - total;
        setTabWarning(
          remaining > 0
            ? `You left the test window (warning ${total}). ${remaining} warning(s) left — next time after that, your test will be submitted automatically.`
            : `You left the test window (warning ${total}). This was your last warning — leaving again will submit your test.`,
        );
      }
    };

    const handle = (
      data: { action?: string; count?: number; remaining?: number },
      items: { id: string; seq: number }[],
    ) => {
      if (data.action === "SESSION_ELSEWHERE") {
        done.current = true;
        window.location.replace(paths.home);
        return true;
      }
      if (data.action === "SUBMITTED") {
        done.current = true;
        writeQ([]);
        clearLocal();
        window.location.replace(`${paths.submitted}?reason=tab`);
        return true;
      }
      if (data.action === "WARN") {
        if (typeof data.count === "number") serverCount.n = data.count;
        for (const it of items)
          if (pending.current.get(it.id)?.seq === it.seq)
            pending.current.delete(it.id);
        persist();
        setTabWarning(
          (data.remaining ?? 0) > 0
            ? `You left the test window (warning ${data.count}). ${data.remaining} warning(s) left — next time after that, your test will be submitted automatically.`
            : `You left the test window (warning ${data.count}). This was your last warning — leaving again will submit your test.`,
        );
      }
      return false;
    };

    /** Is the test still open on the server? (A test submitted elsewhere stops this page.) */
    const checkServer = async () => {
      if (done.current) return;
      try {
        const res = await fetch("/api/attempt/ping", {
          method: "POST",
          keepalive: true,
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        if (data && data.ok === false) {
          done.current = true;
          writeQ([]);
          clearLocal();
          window.location.replace(paths.submitted);
        }
      } catch {}
    };

    /** Send every stored leave, oldest first, and act on each answer. */
    let sending = false;
    const reconcile = async () => {
      if (sending || done.current) return;
      sending = true;
      try {
        for (;;) {
          const q = readQ();
          if (!q.length || done.current) break;
          const leave = q[0];
          const items = [...pending.current.values()];
          let res: Response;
          try {
            res = await fetch("/api/attempt/violation", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ items, vid: leave.vid, at: leave.at }),
              keepalive: true,
            });
          } catch {
            break; // offline: stays queued and is sent when back online / on next return
          }
          if (!res.ok) break; // keep it queued; try again shortly
          const data = await res.json().catch(() => ({}));
          writeQ(readQ().filter((x) => x.vid !== leave.vid));
          if (handle(data, items)) return;
        }
      } finally {
        sending = false;
      }
    };

    const trigger = (hidden: boolean, kind: "switch" | "back" = "switch") => {
      if (done.current || submittingRef.current || leaving.current) return;
      if (Date.now() - mountedAt.current < 3000) return; // page just loaded
      if (Date.now() - lastViolation.current < 4000) return; // one event per leave (blur + hidden fire together)
      lastViolation.current = Date.now();
      const leave: Leave = {
        vid: (kind === "back" ? "back-" : "") + newId(),
        at: Date.now(),
        kind,
      };
      writeQ([...readQ(), leave]);
      // Act on the device straight away — the server may be unreachable right now.
      enforceLocally();
      if (
        hidden &&
        typeof navigator !== "undefined" &&
        typeof navigator.sendBeacon === "function"
      ) {
        const items = [...pending.current.values()];
        const sent = navigator.sendBeacon(
          "/api/attempt/violation",
          new Blob([JSON.stringify({ items, vid: leave.vid, at: leave.at })], {
            type: "application/json",
          }),
        );
        if (sent) return; // the answer is collected by reconcile() when the page is visible again
      }
      void reconcile();
    };

    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        // beforeunload fires before visibilitychange on refresh/close, so `leaving` is already set then.
        if (!leaving.current) trigger(true);
      } else {
        leaving.current = false; // user cancelled a leave prompt or came back
        setTimeout(() => void reconcile(), 1200); // give an in-flight beacon time to arrive first
      }
    };
    // Window blur = the candidate clicked into another app while the test stays visible (for
    // example a floating ChatGPT window over the browser). Strict tests always count it; warning
    // tests count it when Settings → "Also count clicking outside the browser" is on.
    // Counted after 1.5 s outside, so a stray click or a browser pop-up that closes at once is ignored.
    const countBlur = proctor.policy === "SUBMIT" || !!proctor.strictFocus;
    const onBlur = () => {
      if (!countBlur) return;
      if (blurTimer) clearTimeout(blurTimer);
      blurTimer = setTimeout(() => {
        // Focus inside an embedded frame on this page (e.g. a video in a question) is not leaving.
        if (document.activeElement instanceof HTMLIFrameElement) return;
        if (!document.hasFocus() && document.visibilityState === "visible")
          trigger(false);
      }, 1500);
    };
    const onFocus = () => {
      leaving.current = false;
      if (blurTimer) clearTimeout(blurTimer);
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    const onOnline = () => {
      void reconcile();
      void checkServer();
    };
    window.addEventListener("online", onOnline);
    // Leaves still queued (server unreachable) are retried every few seconds.
    const retry = setInterval(() => {
      if (readQ().length && navigator.onLine) void reconcile();
    }, 5000);
    // Browser Back during the test (see the history guard below) counts as leaving the test.
    const onBack = () => trigger(false, "back");
    window.addEventListener("exam:back", onBack);
    // A leave stored before a reload / the browser discarding the tab (common on phones).
    // Opened in a NEW tab or window (the test was closed and opened again from a copied link)?
    // This tab remembers the test in sessionStorage — a refresh keeps it, a new tab / window does not.
    // The Start button marks the tab that starts the test, so the first open is never counted.
    const TAB_KEY = `cr:tab:${initial.attemptId}`;
    let reopened = false;
    try {
      if (!sessionStorage.getItem(TAB_KEY)) {
        const nav = performance.getEntriesByType?.("navigation")[0] as PerformanceNavigationTiming | undefined;
        if (sessionStorage.getItem("cr:tab:fresh")) sessionStorage.removeItem("cr:tab:fresh");
        else if (nav?.type !== "reload") reopened = true;
        sessionStorage.setItem(TAB_KEY, "1");
      }
    } catch {}
    if (reopened && !done.current) {
      lastViolation.current = Date.now();
      writeQ([...readQ(), { vid: `reopen-${newId()}`, at: Date.now(), kind: "reopen" }]);
    }

    const startup = setTimeout(() => {
      enforceLocally(); // queued leaves from before a reload lock the page again at once
      void reconcile();
    }, reopened ? 0 : 1500);
    // Heartbeat while the page is open and visible: lets the server notice a closed test page.
    const ping = () => {
      if (done.current || document.visibilityState !== "visible") return;
      void fetch("/api/attempt/ping", {
        method: "POST",
        keepalive: true,
      }).catch(() => undefined);
    };
    const beat = setInterval(ping, 20_000);
    const onVisiblePing = () => {
      if (document.visibilityState === "visible") ping();
    };
    document.addEventListener("visibilitychange", onVisiblePing);
    return () => {
      clearTimeout(startup);
      clearInterval(retry);
      clearInterval(beat);
      document.removeEventListener("visibilitychange", onVisiblePing);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("exam:back", onBack);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
      if (blurTimer) clearTimeout(blurTimer);
    };
  }, [
    proctor.policy,
    proctor.strictFocus,
    proctor.warnings,
    proctor.count,
    setLocked,
    clearLocal,
    persist,
    initial.attemptId,
    paths.home,
    paths.submitted,
  ]);

  // ─── Navigation ────────────────────────────────────────────────────
  const current = questions[idx];

  useEffect(() => {
    try {
      sessionStorage.setItem(`cr:idx:${initial.attemptId}`, String(idx));
    } catch {}
    const q = questions[idx];
    if (q && q.status === "NOT_VISITED") {
      update(q.id, (x) => ({ ...x, status: "NOT_ANSWERED" }));
      queue(q.id, { visited: true }, VISIT_DELAY);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx]);

  const goTo = useCallback(
    (i: number) => {
      if (i < 0 || i >= questions.length) return;
      if (pending.current.size) void flushRef.current(); // save before moving on
      setIdx(i);
      setPaletteOpen(false);
      setReviewOpen(false);
      questionTop.current?.scrollIntoView({
        block: "start",
        behavior: "smooth",
      });
    },
    [questions.length],
  );

  // ─── Answer handlers ───────────────────────────────────────────────
  const selectOption = (q: Q, optId: string) => {
    const next =
      q.type === "MULTIPLE_CHOICE"
        ? q.answerOptionIds.includes(optId)
          ? q.answerOptionIds.filter((x) => x !== optId)
          : [...q.answerOptionIds, optId]
        : [optId];
    update(q.id, (x) => ({ ...x, answerOptionIds: next }));
    queue(q.id, { answerOptionIds: next }, OBJECTIVE_DELAY);
  };
  const setText = (q: Q, text: string) => {
    update(q.id, (x) => ({ ...x, answerText: text }));
    queue(q.id, { answerText: text }, TEXT_DELAY);
  };
  const toggleMark = (q: Q) => {
    update(q.id, (x) => ({ ...x, markedForReview: !x.markedForReview }));
    queue(q.id, { markedForReview: !q.markedForReview }, OBJECTIVE_DELAY);
  };
  const clearResponse = (q: Q) => {
    if (q.type === "SUBJECTIVE") setText(q, "");
    else {
      update(q.id, (x) => ({ ...x, answerOptionIds: [] }));
      queue(q.id, { answerOptionIds: [] }, OBJECTIVE_DELAY);
    }
  };

  // ─── Submission ────────────────────────────────────────────────────
  const submit = useCallback(
    async (reason: "CANDIDATE" | "TIMER_CLIENT") => {
      if (submittingRef.current || done.current) return;
      submittingRef.current = true;
      setSubmitting(true);
      setSubmitError(null);
      for (let i = 0; i < 3 && pending.current.size && !done.current; i++)
        await flushRef.current();
      if (done.current) return;
      try {
        const res = await fetch("/api/attempt/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
          done.current = true;
          clearLocal();
          router.replace(paths.submitted);
          return;
        }
        if (handleCode(data.code, data.error)) return;
        throw new Error(data.error ?? `HTTP ${res.status}`);
      } catch {
        if (reason === "TIMER_CLIENT") {
          // The server timer will auto-submit the saved answers.
          done.current = true;
          router.replace(paths.submitted);
          return;
        }
        setSubmitError(
          "Could not submit. Check your connection and try again — your saved answers are safe.",
        );
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [clearLocal, handleCode, router],
  );

  useEffect(() => {
    if (remainingMs <= 0) void submit("TIMER_CLIENT");
    else if (remainingMs <= 60_000 && !warned.current.one) {
      warned.current.one = true;
      setWarning(
        "1 minute remaining. Your answers will be submitted automatically when time runs out.",
      );
    } else if (remainingMs <= 5 * 60_000 && !warned.current.five) {
      warned.current.five = true;
      setWarning("5 minutes remaining.");
    }
  }, [remainingMs, submit]);

  // ─── Derived ───────────────────────────────────────────────────────
  const counts = useMemo(() => {
    const c = {
      total: questions.length,
      answered: 0,
      notAnswered: 0,
      notVisited: 0,
      marked: 0,
    };
    for (const q of questions) {
      if (q.status === "ANSWERED") c.answered++;
      else if (q.status === "NOT_VISITED") c.notVisited++;
      else c.notAnswered++;
      if (q.markedForReview) c.marked++;
    }
    return c;
  }, [questions]);

  const sections = useMemo(() => {
    const out: { id: string; title: string; items: { q: Q; i: number }[] }[] =
      [];
    questions.forEach((q, i) => {
      let s = out.find((x) => x.id === q.sectionId);
      if (!s)
        out.push((s = { id: q.sectionId, title: q.sectionTitle, items: [] }));
      s.items.push({ q, i });
    });
    return out;
  }, [questions]);

  if (!current) return null;
  const isLast = idx === questions.length - 1;
  const low = remainingMs <= 5 * 60_000;

  const palette = (
    <Palette
      sections={sections}
      currentIdx={idx}
      onSelect={goTo}
      counts={counts}
    />
  );

  return (
    <div className="ui-warm min-h-dvh bg-[#f4eee2]">
      {/* Header */}
      <header className="sticky top-0 z-30 bg-ink text-white shadow-[0_8px_24px_-16px_rgba(11,11,12,0.6)]">
        <div
          className={`${CONTAINER} flex min-h-16 items-center gap-2 py-2 sm:gap-3`}
        >
          <div className="min-w-0 shrink">
            <BrandMark compact />
          </div>
          <div className="hidden min-w-0 flex-1 sm:block">
            <p className="break-words text-sm font-semibold text-white">
              {initial.assessmentTitle}
            </p>
            <p className="break-words text-xs text-slate-400">
              {initial.candidateName} · {initial.rollNumber}
              {initial.candidateCode ? ` · ID ${initial.candidateCode}` : ""}
            </p>
          </div>
          <div className="ml-auto flex shrink-0 items-center gap-2 sm:gap-3">
            <SaveIndicator state={online ? saveState : "offline"} />
            <div
              role="timer"
              aria-live="off"
              aria-label={`Time used ${fmt(elapsedMs)} of ${fmt(totalMs)}, ${fmt(remainingMs)} remaining`}
              title={`${fmt(remainingMs)} remaining`}
              className={cn(
                "flex shrink-0 items-center gap-1 whitespace-nowrap rounded-lg px-2 py-1.5 font-mono text-xs font-semibold tabular-nums sm:gap-1.5 sm:px-3 sm:text-sm",
                low
                  ? "bg-red-600 text-white ring-1 ring-red-400 animate-pulse"
                  : "bg-white/[0.06] text-brand-200 ring-1 ring-brand-300/30",
              )}
            >
              <Timer
                className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4"
                aria-hidden
              />
              <span>{fmt(elapsedMs)}</span>
              {/* total time is hidden only on very narrow phones (< 360px) so the timer never wraps */}
              <span
                className={cn(
                  "max-[359px]:hidden",
                  low ? "text-white/80" : "text-slate-400",
                )}
              >
                / {fmt(totalMs)}
              </span>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="shrink-0 whitespace-nowrap lg:hidden ring-1 ring-brand-500/30"
              onClick={() => setPaletteOpen(true)}
              aria-label="Open question palette"
            >
              <LayoutGrid className="h-4 w-4" />
              <span className="tabular-nums">
                {counts.answered}/{counts.total}
              </span>
            </Button>
          </div>
        </div>
        {/* Progress: share of questions answered */}
        <div
          className="h-1 bg-white/[0.06]"
          role="progressbar"
          aria-label="Questions answered"
          aria-valuemin={0}
          aria-valuemax={counts.total}
          aria-valuenow={counts.answered}
        >
          <div
            className="bg-gold-gradient h-full transition-[width] duration-500 ease-out motion-reduce:transition-none"
            style={{
              width: `${counts.total ? (counts.answered / counts.total) * 100 : 0}%`,
            }}
          />
        </div>
        {(!online || saveState === "offline") && (
          <div className="flex items-center justify-center gap-2 bg-amber-50 px-4 py-1.5 text-xs font-medium text-amber-900">
            <CloudOff className="h-3.5 w-3.5" aria-hidden /> Connection lost —
            keep answering; your answers are kept on this device and will be
            saved when you reconnect. The timer keeps running.
          </div>
        )}
      </header>

      {proctor.rule && (
        <div
          role="note"
          className="attention-once overflow-hidden border-b border-red-200 bg-red-50"
        >
          <div className={`${CONTAINER} flex items-center gap-3 py-2`}>
            {/* Fixed Live Monitoring Badge */}
            <span className="flex shrink-0 items-center gap-2 rounded-full bg-red-600 px-2.5 py-1 text-xs font-semibold text-white">
              <span className="relative flex h-2 w-2" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75 motion-reduce:animate-none" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
              </span>
              Live monitoring
            </span>

            {/* Warning Message */}
            <div className="min-w-0 flex-1 overflow-hidden">
              {/* Desktop: Static Text */}
              <p className="proctor-static text-xs leading-relaxed text-red-900">
                {proctor.rule}
              </p>

              {/* Mobile + Tablet + iPad: Scrolling Text */}
              <div className="proctor-marquee-container w-full overflow-hidden">
                <div className="proctor-marquee-track">
                  <span>{proctor.rule}</span>
                  <span aria-hidden="true">{proctor.rule}</span>
                </div>
              </div>
            </div>
          </div>

          <style jsx>{`
            .proctor-static {
              display: none;
            }

            .proctor-marquee-container {
              display: block;
            }

            .proctor-marquee-track {
              display: flex;
              width: max-content;
              animation: proctor-marquee 45s linear infinite;
              will-change: transform;
            }

            .proctor-marquee-track span {
              flex-shrink: 0;
              padding-right: 48px;
              white-space: nowrap;
              font-size: 12px;
              line-height: 1.6;
              font-weight: 500;
              color: #7f1d1d;
            }

            @keyframes proctor-marquee {
              from {
                transform: translateX(0);
              }
              to {
                transform: translateX(-50%);
              }
            }

            /* Only large desktop screens show static text */
            @media (min-width: 1440px) {
              .proctor-static {
                display: block;
              }

              .proctor-marquee-container {
                display: none;
              }
            }

            @media (prefers-reduced-motion: reduce) {
              .proctor-marquee-track {
                animation: none;
                display: block;
                width: 100%;
              }

              .proctor-marquee-track span {
                white-space: normal;
                display: block;
              }

              .proctor-marquee-track span[aria-hidden="true"] {
                display: none;
              }
            }
          `}</style>
        </div>
      )}

      {warning && (
        <div
          role="alert"
          className={`${CONTAINER} mt-3 flex items-center justify-between gap-3`}
        >
          <div
            key={warning}
            className="attention-once flex w-full items-center justify-between rounded-lg border-2 border-amber-400 bg-amber-50 px-4 py-2 text-sm font-medium text-amber-900"
          >
            <span className="flex items-center gap-2">
              <AlertTriangle className="blink-icon h-4 w-4" aria-hidden />{" "}
              {warning}
            </span>
            <button
              onClick={() => setWarning(null)}
              aria-label="Dismiss"
              className="rounded p-1 hover:bg-amber-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div
        className={`${CONTAINER} grid gap-6 py-6 lg:grid-cols-[minmax(0,1fr)_340px] lg:py-8`}
      >
        {/* Question */}
        <section
          ref={questionTop}
          aria-labelledby="q-title"
          className="scroll-mt-24 self-start overflow-hidden rounded-2xl border border-[#e6d9bf] bg-[#fffcf6] shadow-[0_1px_2px_rgba(95,77,49,0.06),0_16px_40px_-28px_rgba(95,77,49,0.35)]"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e6d9bf] bg-[#f8f1e3] px-5 py-3 sm:px-7">
            <div className="flex min-w-0 flex-wrap items-center gap-3 text-sm">
              <span className="grid h-8 min-w-8 place-items-center rounded-lg bg-ink px-2 text-sm font-semibold tabular-nums text-brand-300">
                {idx + 1}
              </span>
              <span className="min-w-0">
                <span id="q-title" className="block font-semibold text-ink">
                  Question {idx + 1} of {questions.length}
                </span>
                <span className="block text-xs text-stone-500">
                  {current.sectionTitle}
                </span>
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs">
              <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-800">
                +{current.marks} {current.marks === 1 ? "mark" : "marks"}
              </span>
              {current.negativeMarks > 0 && current.type !== "SUBJECTIVE" && (
                <span className="rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 font-semibold text-red-700">
                  −{current.negativeMarks} if wrong
                </span>
              )}
              {current.type === "MULTIPLE_CHOICE" && (
                <span className="rounded-full border border-brand-300 bg-brand-50 px-2.5 py-0.5 font-semibold text-brand-800">
                  Select all that apply
                </span>
              )}
            </div>
          </div>

          <div className="px-5 py-7 sm:px-7">
            <RichText
              text={current.stem}
              className="no-select text-[17px] font-medium leading-relaxed text-ink"
            />

            <div className="mt-6">
              {current.type === "SUBJECTIVE" ? (
                <SubjectiveAnswer
                  q={current}
                  onChange={(t) => setText(current, t)}
                  onBlur={() => void flushRef.current()}
                />
              ) : (
                <fieldset>
                  <legend className="sr-only">Answer options</legend>
                  <div className="space-y-3">
                    {current.options.map((o, i) => {
                      const selected = current.answerOptionIds.includes(o.id);
                      return (
                        <label
                          key={o.id}
                          className={cn(
                            "group flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3.5 transition-colors",
                            selected
                              ? "border-ink bg-brand-50 shadow-[inset_4px_0_0_0_#0b0b0c]"
                              : "border-[#e6d9bf] bg-[#fffdf9] hover:border-brand-600 hover:bg-brand-50/60",
                          )}
                        >
                          <input
                            type={
                              current.type === "MULTIPLE_CHOICE"
                                ? "checkbox"
                                : "radio"
                            }
                            name={`q-${current.id}`}
                            checked={selected}
                            onChange={() => selectOption(current, o.id)}
                            className="mt-1 h-4 w-4 shrink-0 accent-[#0b0b0c]"
                          />
                          <span
                            className={cn(
                              "grid h-6 w-6 shrink-0 place-items-center rounded-md border text-xs font-semibold transition-colors",
                              selected
                                ? "border-ink bg-ink text-brand-300"
                                : "border-[#e6d9bf] bg-[#f8f1e3] text-stone-600 group-hover:border-brand-600",
                            )}
                          >
                            {LETTERS[i]}
                          </span>
                          <span className="no-select pt-0.5 text-[15px] leading-relaxed text-stone-800">
                            {o.text}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#e6d9bf] bg-[#f8f1e3] px-5 py-3.5 sm:px-7">
            <div className="flex flex-wrap gap-2">
              <Button
                variant={current.markedForReview ? "secondary" : "outline"}
                size="sm"
                onClick={() => toggleMark(current)}
                aria-pressed={current.markedForReview}
              >
                {current.markedForReview ? (
                  <BookmarkCheck className="h-4 w-4" />
                ) : (
                  <Bookmark className="h-4 w-4" />
                )}
                {current.markedForReview
                  ? "Marked for review"
                  : "Mark for review"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => clearResponse(current)}
                disabled={!isAnswered(current)}
              >
                <Eraser className="h-4 w-4" /> Clear response
              </Button>
            </div>
            <div className="flex gap-2">
              {idx > 0 && (
                <Button variant="outline" onClick={() => goTo(idx - 1)}>
                  <ChevronLeft className="h-4 w-4" /> Previous
                </Button>
              )}
              {isLast ? (
                <Button onClick={() => setReviewOpen(true)}>
                  Review &amp; submit <Send className="h-4 w-4" />
                </Button>
              ) : (
                <Button onClick={() => goTo(idx + 1)}>
                  Next <ChevronRight className="h-4 w-4" />
                </Button>
              )}
            </div>
          </div>
        </section>

        {/* Question palette + Review & submit.
            Desktop (lg+): sticky column on the right.
            Phone / tablet: always visible, directly BELOW the question. */}
        <aside>
          <div className="space-y-4 lg:sticky lg:top-24">
            <div className="overflow-hidden rounded-2xl border border-[#e6d9bf] bg-[#fffcf6] shadow-[0_1px_2px_rgba(95,77,49,0.06),0_16px_40px_-28px_rgba(95,77,49,0.35)]">
              <div className="flex items-baseline justify-between gap-3 border-b border-[#e6d9bf] px-5 py-4">
                <p className="text-base font-semibold tracking-tight text-ink">
                  Question palette
                </p>
                <p className="text-xs tabular-nums text-stone-500">
                  <b className="font-semibold text-ink">{counts.answered}</b> of{" "}
                  {counts.total} answered
                </p>
              </div>
              <div className="p-5">{palette}</div>
            </div>
            <Button
              size="lg"
              className="w-full"
              onClick={() => setReviewOpen(true)}
            >
              Review &amp; submit <Send className="h-4 w-4" />
            </Button>
          </div>
        </aside>
      </div>

      {/* Mobile palette drawer (opened from the button in the header) */}
      {paletteOpen && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Question palette"
        >
          <div
            className="absolute inset-0 bg-slate-900/50"
            onClick={() => setPaletteOpen(false)}
          />
          <div className="absolute inset-y-0 right-0 flex w-[88%] max-w-sm flex-col bg-[#fffcf6] shadow-xl">
            <div className="flex items-center justify-between bg-ink px-4 py-3 text-white">
              <p className="font-semibold">Question palette</p>
              <button
                onClick={() => setPaletteOpen(false)}
                className="rounded-md p-1 text-slate-300 hover:bg-white/10 hover:text-white"
                aria-label="Close"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-4">{palette}</div>
            <div className="border-t border-[#e6d9bf] p-4">
              <Button
                className="w-full"
                onClick={() => {
                  setPaletteOpen(false);
                  setReviewOpen(true);
                }}
              >
                Review &amp; submit
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Review screen */}
      <Modal
        open={reviewOpen}
        onClose={() => setReviewOpen(false)}
        title="Review your answers"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setReviewOpen(false)}>
              Back to questions
            </Button>
            <Button
              onClick={() => {
                setReviewOpen(false);
                setConfirmOpen(true);
              }}
            >
              Submit assessment <Send className="h-4 w-4" />
            </Button>
          </>
        }
      >
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Total" value={counts.total} />
          <Stat label="Answered" value={counts.answered} tone="green" />
          <Stat
            label="Unanswered"
            value={counts.notAnswered + counts.notVisited}
            tone="red"
          />
          <Stat label="Marked for review" value={counts.marked} tone="violet" />
        </dl>
        <p className="mt-5 text-sm text-slate-600">
          Select any question to go back and change your answer.
        </p>
        <div className="mt-3">
          <Palette
            sections={sections}
            currentIdx={idx}
            onSelect={goTo}
            counts={counts}
            hideLegend
          />
        </div>
      </Modal>

      {/* Final confirmation */}
      <Modal
        open={confirmOpen}
        onClose={() => !submitting && setConfirmOpen(false)}
        title="Submit assessment?"
        size="sm"
        dismissible={!submitting}
        footer={
          <>
            <Button
              variant="outline"
              disabled={submitting}
              onClick={() => setConfirmOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="success"
              disabled={submitting}
              onClick={() => void submit("CANDIDATE")}
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              Yes, submit
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-700">
          You have answered <b>{counts.answered}</b> of <b>{counts.total}</b>{" "}
          questions
          {counts.marked > 0 && (
            <>
              {" "}
              and <b>{counts.marked}</b> are marked for review
            </>
          )}
          .
        </p>
        <p className="attention-once mt-3 rounded-lg border-2 border-amber-400 bg-amber-50 p-3 text-sm text-amber-900">
          Once submitted, your responses{" "}
          <b className="mark-hl">cannot be changed</b>.
        </p>
        {submitError && (
          <p className="mt-3 text-sm text-red-700" role="alert">
            {submitError}
          </p>
        )}
      </Modal>

      {/* Fatal: session replaced / expired */}
      <Modal
        open={!!fatal}
        onClose={() => {}}
        title={fatal?.title ?? ""}
        size="sm"
        dismissible={false}
        footer={
          <Button onClick={() => router.replace(paths.home)}>Continue</Button>
        }
      >
        <p className="text-sm text-slate-700">{fatal?.message}</p>
      </Modal>

      {/* Tab-switch warning */}
      <Modal
        open={!!tabWarning}
        onClose={() => setTabWarning(null)}
        title="Stay on the test page"
        size="sm"
        footer={
          <Button onClick={() => setTabWarning(null)}>I understand</Button>
        }
      >
        <p className="attention-once flex gap-2 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-700">
          <AlertTriangle
            className="blink-icon mt-0.5 h-4 w-4 shrink-0"
            aria-hidden
          />
          <span>{tabWarning}</span>
        </p>
      </Modal>

      {/* Left the test while offline (or the server has not answered yet): no more answering. */}
      {locked && (
        <div
          className="fixed inset-0 z-[60] grid place-items-center bg-ink/95 p-6 text-white backdrop-blur"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="exam-locked-title"
        >
          <div className="max-w-md text-center">
            <AlertTriangle
              className="mx-auto h-10 w-10 text-red-400"
              aria-hidden
            />
            <h2 id="exam-locked-title" className="mt-4 text-xl font-semibold">
              Your test has been stopped
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              You left the test window. Under this test&apos;s rules your test
              is submitted and you cannot answer any more questions.
            </p>
            <p className="mt-4 inline-flex items-center gap-2 rounded-lg bg-white/10 px-3 py-2 text-sm text-brand-300">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              {online
                ? "Submitting your test…"
                : "Waiting for the internet — your test will be submitted as soon as you are back online."}
            </p>
          </div>
        </div>
      )}

      {/* Time-up overlay */}
      {submitting && remainingMs <= 0 && (
        <div
          className="fixed inset-0 z-50 grid place-items-center bg-ink/90 text-white backdrop-blur"
          role="alert"
        >
          <div className="text-center">
            <Loader2
              className="mx-auto h-8 w-8 animate-spin text-brand-300"
              aria-hidden
            />
            <p className="mt-3 font-semibold">
              Time is up — submitting your answers…
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Sub-components ──────────────────────────────────────────────────

function SubjectiveAnswer({
  q,
  onChange,
  onBlur,
}: {
  q: Q;
  onChange: (t: string) => void;
  onBlur: () => void;
}) {
  const n = words(q.answerText);
  const over = q.maxWords != null && n > q.maxWords;
  const under = q.minWords != null && n > 0 && n < q.minWords;
  return (
    <div>
      <label
        htmlFor={`ans-${q.id}`}
        className="mb-2 block text-sm font-medium text-slate-700"
      >
        Your answer
      </label>
      <textarea
        id={`ans-${q.id}`}
        value={q.answerText}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        rows={12}
        maxLength={30000}
        spellCheck
        className="block w-full rounded-xl border px-4 py-3 text-[15px] leading-relaxed"
        placeholder="Type your answer here…"
      />
      <div className="mt-2 flex flex-wrap justify-between gap-2 text-xs">
        <span
          className={cn(
            "tabular-nums",
            over ? "text-red-600" : under ? "text-amber-600" : "text-slate-500",
          )}
        >
          {n} word{n === 1 ? "" : "s"}
          {q.minWords || q.maxWords
            ? ` · expected ${q.minWords ?? 0}–${q.maxWords ?? "∞"}`
            : ""}
        </span>
        <span className="text-slate-400">
          Saved automatically while you type
        </span>
      </div>
    </div>
  );
}

function SaveIndicator({ state }: { state: SaveState }) {
  const map = {
    saved: {
      icon: <Check className="h-3.5 w-3.5" />,
      text: "All changes saved",
      cls: "text-emerald-400",
    },
    pending: {
      icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />,
      text: "Saving…",
      cls: "text-slate-400",
    },
    saving: {
      icon: <Loader2 className="h-3.5 w-3.5 animate-spin" />,
      text: "Saving…",
      cls: "text-slate-400",
    },
    offline: {
      icon: <CloudOff className="h-3.5 w-3.5" />,
      text: "Offline — will retry",
      cls: "text-amber-400",
    },
  }[state];
  return (
    <span
      role="status"
      aria-live="polite"
      className={cn(
        "hidden items-center gap-1 text-xs font-medium md:flex",
        map.cls,
      )}
    >
      {map.icon}
      {map.text}
    </span>
  );
}

function Stat({
  label,
  value,
  tone = "slate",
}: {
  label: string;
  value: number;
  tone?: "slate" | "green" | "red" | "violet";
}) {
  const tones = {
    slate: "text-ink",
    green: "text-emerald-700",
    red: "text-red-700",
    violet: "text-violet-700",
  };
  return (
    <div className="rounded-xl border border-[#e6d9bf] bg-[#f8f1e3] p-3">
      <dt className="text-xs text-stone-500">{label}</dt>
      <dd
        className={cn("mt-1 text-2xl font-semibold tabular-nums", tones[tone])}
      >
        {value}
      </dd>
    </div>
  );
}

function Palette({
  sections,
  currentIdx,
  onSelect,
  counts,
  hideLegend,
}: {
  sections: { id: string; title: string; items: { q: Q; i: number }[] }[];
  currentIdx: number;
  onSelect: (i: number) => void;
  counts: {
    answered: number;
    notAnswered: number;
    notVisited: number;
    marked: number;
  };
  hideLegend?: boolean;
}) {
  return (
    <div>
      {!hideLegend && (
        <ul className="mb-5 grid grid-cols-2 gap-x-3 gap-y-2 rounded-xl border border-[#efe5d1] bg-[#f8f1e3] p-3 text-xs text-stone-600">
          <Legend
            cls="bg-emerald-600 border-emerald-600"
            label="Answered"
            n={counts.answered}
          />
          <Legend
            cls="bg-red-50 border-red-300"
            label="Not answered"
            n={counts.notAnswered}
          />
          <Legend
            cls="bg-[#fffdf9] border-[#dccdaf]"
            label="Not visited"
            n={counts.notVisited}
          />
          <Legend
            cls="bg-violet-600 border-violet-600"
            label="For review"
            n={counts.marked}
          />
        </ul>
      )}
      <div className="space-y-4">
        {sections.map((s) => (
          <div key={s.id}>
            <p className="mb-2 text-sm font-semibold text-stone-700">
              {s.title}
            </p>
            <div className="grid grid-cols-6 gap-2 sm:grid-cols-8 lg:grid-cols-6">
              {s.items.map(({ q, i }) => (
                <button
                  key={q.id}
                  onClick={() => onSelect(i)}
                  aria-current={i === currentIdx ? "step" : undefined}
                  aria-label={`Question ${i + 1}: ${q.status.replace("_", " ").toLowerCase()}${q.markedForReview ? ", marked for review" : ""}`}
                  className={cn(
                    "relative grid h-9 place-items-center rounded-lg border text-xs font-semibold tabular-nums transition-colors",
                    q.markedForReview
                      ? "border-violet-600 bg-violet-600 text-white"
                      : q.status === "ANSWERED"
                        ? "border-emerald-600 bg-emerald-600 text-white"
                        : q.status === "NOT_ANSWERED"
                          ? "border-red-300 bg-red-50 text-red-700"
                          : "border-[#dccdaf] bg-[#fffdf9] text-stone-600 hover:border-brand-600 hover:bg-brand-50",
                    i === currentIdx &&
                      "ring-2 ring-ink ring-offset-2 ring-offset-[#fffcf6]",
                  )}
                >
                  {i + 1}
                  {q.markedForReview && q.status === "ANSWERED" && (
                    <span
                      className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500"
                      aria-hidden
                    />
                  )}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function Legend({ cls, label, n }: { cls: string; label: string; n: number }) {
  return (
    <li className="flex items-center gap-2">
      <span className={cn("h-4 w-4 rounded border", cls)} aria-hidden />
      <span>
        {label} <b className="tabular-nums text-ink">{n}</b>
      </span>
    </li>
  );
}
