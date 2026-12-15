// Sends e-mail through any SMTP server — set up for Amazon SES SMTP.
// Settings come from .env (secrets never go in the database or the repo):
//   SMTP_HOST=email-smtp.ap-south-1.amazonaws.com   SMTP_PORT=587
//   SMTP_USER=<SES SMTP username>                   SMTP_PASS=<SES SMTP password>
//   MAIL_FROM="Viraaj Ventures Recruitment <no-reply@viraajventures.com>"   (a verified SES identity)
//   MAIL_REPLY_TO=hr@viraajventures.com   (optional)
import nodemailer, { type Transporter } from "nodemailer";
import type { Mail } from "./templates";

let transport: Transporter | null = null;

export function mailConfig() {
  const host = process.env.SMTP_HOST?.trim() ?? "";
  const port = Number(process.env.SMTP_PORT || 587);
  return {
    host,
    port,
    // 465 = TLS from the start; 587 / 25 / 2587 = STARTTLS (required below)
    secure: process.env.SMTP_SECURE
      ? process.env.SMTP_SECURE === "true"
      : port === 465,
    user: process.env.SMTP_USER?.trim() ?? "",
    pass: process.env.SMTP_PASS ?? "",
    from: process.env.MAIL_FROM?.trim() ?? "",
    replyTo: process.env.MAIL_REPLY_TO?.trim() || undefined,
  };
}

/** True when SMTP host, login and From address are all set. */
export function mailConfigured(): boolean {
  const c = mailConfig();
  return !!(c.host && c.user && c.pass && c.from);
}

function getTransport(): Transporter {
  if (transport) return transport;
  const c = mailConfig();
  transport = nodemailer.createTransport({
    host: c.host,
    port: c.port,
    secure: c.secure,
    requireTLS: !c.secure,
    auth: { user: c.user, pass: c.pass },
    pool: true,
    maxConnections: 3,
    // Stay under SES's default sending rate (starts at 1/s in the sandbox, 14/s in production).
    rateDelta: 1000,
    rateLimit: 10,
    connectionTimeout: 20_000,
    greetingTimeout: 15_000,
    socketTimeout: 30_000,
  });
  return transport;
}

/**
 * Send one message. Throws on SMTP errors so the job queue retries with back-off.
 * `replyTo` overrides MAIL_REPLY_TO for this one mail (e.g. a mail to HR is answered straight to the college coordinator).
 */
export async function sendMail(
  to: string | string[],
  mail: Mail,
  opts: { tag?: string; replyTo?: string } = {},
) {
  const c = mailConfig();
  const list = (Array.isArray(to) ? to : [to]).filter(Boolean);
  if (!list.length) return { skipped: "no recipients" as const };
  const info = await getTransport().sendMail({
    from: c.from,
    to: list,
    replyTo: opts.replyTo ?? c.replyTo,
    subject: mail.subject,
    html: mail.html,
    text: mail.text,
    headers: opts.tag
      ? { "X-SES-MESSAGE-TAGS": `type=${opts.tag}` }
      : undefined,
  });
  return { messageId: info.messageId };
}

/** Quick connection + login check for the Settings page ("Send test e-mail"). */
export async function verifyMail(): Promise<void> {
  await getTransport().verify();
}
