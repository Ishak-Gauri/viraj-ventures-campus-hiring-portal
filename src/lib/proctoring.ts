import type { AppSettings } from "./settings";

/** Human-readable tab-switch rule shown to candidates (disclosed before they start). */
export function tabRuleText(s: Pick<AppSettings, "tabSwitchPolicy" | "tabSwitchWarnings">): string | null {
  if (s.tabSwitchPolicy === "OFF") return null;
  if (s.tabSwitchPolicy === "SUBMIT" || s.tabSwitchWarnings <= 0)
    return "This test is monitored. Switching tabs, minimising the browser or leaving the test window will immediately submit your test and log you out.";
  return `This test is monitored. You will get ${s.tabSwitchWarnings} warning(s) for switching tabs or leaving the test window; after that your test is submitted automatically and you are logged out.`;
}