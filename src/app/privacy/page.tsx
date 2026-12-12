import Link from "next/link";
import { PageHeader, PublicShell, PUBLIC_CONTAINER } from "@/components/public-shell";
import { getSettings } from "@/lib/settings";

export const metadata = { title: "Privacy notice" };

// NOTE: Draft text — must be reviewed and approved by Legal/HR before production (SRD §9.4, §13.3).
const SECTIONS = [
  {
    id: "collect",
    title: "What we collect",
    body: "Your name, roll number, college, course, specialization, graduation year, e-mail, mobile number, and your assessment responses and timings.",
  },
  {
    id: "why",
    title: "Why we collect it",
    body: "Only to run this recruitment drive: verify eligibility, conduct and evaluate the assessment, and contact you about your recruitment status.",
  },
  {
    id: "ai",
    title: "AI-assisted evaluation",
    body: "Objective questions are scored automatically against a fixed answer key. Written answers may be scored by an AI model against a rubric. Only the question and your answer text are sent to the AI provider — not your name or contact details. AI scores are recommendations: qualified reviewers can check and change them, and every final recruitment decision is made by our HR team.",
  },
  {
    id: "access",
    title: "Who can see it",
    body: "Authorized recruitment, HR and evaluation staff only. Access is role-based and logged.",
  },
  {
    id: "retention",
    title: "Retention",
    body: "Your data is retained for the period defined in our recruitment data policy and then deleted or anonymized.",
  },
] as const;

export default async function PrivacyPage() {
  const s = await getSettings();
  const link = "font-medium text-white underline decoration-white/25 underline-offset-4 hover:text-brand-200 hover:decoration-brand-300";
  return (
    <PublicShell dark>
      <PageHeader title="Candidate privacy notice" description="How your details and assessment responses are used and protected." />

      <div className={`${PUBLIC_CONTAINER} grid gap-8 py-10 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12 lg:py-12`}>
        {/* Contents: sticks beside the notice on large screens */}
        <nav aria-label="On this page" className="hidden lg:block">
          <div className="sticky top-24">
            <p className="text-sm font-semibold text-white">On this page</p>
            <ul className="mt-3 border-l border-white/[0.1] text-sm">
              {[...SECTIONS, { id: "contact", title: "Contact" }].map((x) => (
                <li key={x.id}>
                  <a
                    href={`#${x.id}`}
                    className="-ml-px block border-l border-transparent py-1.5 pl-4 text-slate-400 transition-colors hover:border-brand-300 hover:text-white"
                  >
                    {x.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        <div className="min-w-0 space-y-6">
          <p className="rounded-2xl border border-brand-300/25 bg-gradient-to-br from-brand-300/[0.12] to-brand-300/[0.03] px-5 py-4 text-sm leading-relaxed text-slate-300">
            <span className="font-semibold text-brand-200">In short:</span> we use your details only to run the drive you registered for. The AI
            never receives your name or contact details, and HR makes every final decision.
          </p>

          <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-ink-soft">
            <dl className="divide-y divide-white/[0.07]">
              {SECTIONS.map((x) => (
                <div key={x.id} id={x.id} className="grid scroll-mt-24 sm:grid-cols-[14rem_minmax(0,1fr)]">
                  <dt className="border-b border-white/[0.07] px-6 py-4 text-sm font-semibold text-white sm:border-b-0 sm:border-r sm:bg-white/[0.02] sm:py-6">
                    {x.title}
                  </dt>
                  <dd className="max-w-3xl px-6 py-5 text-[15px] leading-relaxed text-slate-400 sm:py-6">{x.body}</dd>
                </div>
              ))}
              <div id="contact" className="grid scroll-mt-24 sm:grid-cols-[14rem_minmax(0,1fr)]">
                <dt className="border-b border-white/[0.07] px-6 py-4 text-sm font-semibold text-white sm:border-b-0 sm:border-r sm:bg-white/[0.02] sm:py-6">
                  Contact
                </dt>
                <dd className="max-w-3xl px-6 py-5 text-[15px] leading-relaxed text-slate-400 sm:py-6">
                  For questions or requests about your data, contact the recruitment team
                  {s.supportEmail ? (
                    <>
                      {" "}at{" "}
                      <a href={`mailto:${s.supportEmail}`} className={`${link} break-words`}>
                        {s.supportEmail}
                      </a>
                    </>
                  ) : (
                    " at the address in your registration e-mail"
                  )}
                  {s.supportPhone && (
                    <>
                      {" "}or{" "}
                      <a href={`tel:${s.supportPhone.replace(/[^\d+]/g, "")}`} className={`${link} tabular-nums`}>
                        {s.supportPhone}
                      </a>
                    </>
                  )}
                  . More answers are on the{" "}
                  <Link href="/help" className={link}>
                    Help &amp; support
                  </Link>{" "}
                  page.
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
