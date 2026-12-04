import type { AppSettings, TabSwitchPolicy } from "./settings";

export interface ProctorRule {
  policy: TabSwitchPolicy;
  warnings: number;
  strictFocus: boolean;
}

/** Drive-level rule, if the drive has one; otherwise Settings → Test security. */
export function proctorRule(
  s: Pick<AppSettings, "tabSwitchPolicy" | "tabSwitchWarnings" | "tabSwitchStrictFocus">,
  drive?: { tabSwitchPolicy?: string | null; tabSwitchWarnings?: number | null } | null,
): ProctorRule {
  const p = drive?.tabSwitchPolicy;
  if (p === "SUBMIT" || p === "WARN" || p === "OFF") {
    return {
      policy: p,
      warnings: p === "WARN" ? Math.min(5, Math.max(1, drive?.tabSwitchWarnings ?? 1)) : 0,
      strictFocus: s.tabSwitchStrictFocus,
    };
  }
  return { policy: s.tabSwitchPolicy, warnings: s.tabSwitchWarnings, strictFocus: s.tabSwitchStrictFocus };
}

/** Human-readable tab-switch rule shown to candidates (disclosed before they start). */
export function tabRuleText(r: { tabSwitchPolicy: TabSwitchPolicy; tabSwitchWarnings: number } | ProctorRule): string | null {
  const policy = "policy" in r ? r.policy : r.tabSwitchPolicy;
  const warnings = "policy" in r ? r.warnings : r.tabSwitchWarnings;
  if (policy === "OFF") return null;
  const phone = " On a phone, locking the screen, taking a call or opening another app also counts.";
  if (policy === "SUBMIT" || warnings <= 0)
    return `This test is monitored. Switching tabs, minimising the browser or leaving the test window will immediately submit your test and log you out.${phone}`;
  return `This test is monitored. You will get ${warnings} warning${warnings === 1 ? "" : "s"} for switching tabs or leaving the test window; after that your test is submitted automatically and you are logged out.${phone}`;
}

/** Short admin-facing description of the Settings rule (for "Use the default"). */
export function describeDefaultRule(s: Pick<AppSettings, "tabSwitchPolicy" | "tabSwitchWarnings">): string {
  if (s.tabSwitchPolicy === "OFF") return "Settings default: off.";
  if (s.tabSwitchPolicy === "SUBMIT" || s.tabSwitchWarnings <= 0) return "Settings default: strict (submit on first switch).";
  return `Settings default: ${s.tabSwitchWarnings} warning${s.tabSwitchWarnings === 1 ? "" : "s"}, then submit.`;
}
