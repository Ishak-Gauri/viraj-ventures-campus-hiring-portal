"use server";

import { requireStaff } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { getSettings } from "@/lib/settings";
import { mailConfigured } from "@/lib/mail/mailer";
import { queueDriveReportMail } from "@/lib/mail/notify";
import { parseEmails } from "@/lib/mail/templates";
import type { ActionState } from "@/lib/action-state";

/** Queue the drive analytics e-mail to the recruitment team (Settings → E-mail). */
export async function emailDriveReport(driveId: string, _: ActionState): Promise<ActionState> {
  const user = await requireStaff("candidates.export");
  if (!mailConfigured()) return { error: "E-mail is not set up yet (Settings → E-mail notifications)." };
  const to = parseEmails((await getSettings()).teamEmails);
  if (!to.length) return { error: "Add the recruitment team e-mails in Settings → E-mail notifications first." };
  await queueDriveReportMail(driveId, to);
  await audit({ type: "STAFF", id: user.id }, "mail.drive_report_queued", { type: "Drive", id: driveId }, { to });
  return { ok: true, message: `Report is on its way to ${to.length} address(es).` };
}
