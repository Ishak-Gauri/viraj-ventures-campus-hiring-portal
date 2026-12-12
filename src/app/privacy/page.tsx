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
  const link = "font-medium text-slate-900 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-900";
  return (
    <PublicShell>
      <PageHeader title="Candidate privacy notice" description="How your details and assessment responses are used and protected." />

      <div className={`${PUBLIC_CONTAINER} grid gap-8 py-10 lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-12 lg:py-12`}>
        {/* Contents: sticks beside the notice on large screens */}
        <nav aria-label="On this page" className="hidden lg:block">
          <div className="sticky top-24">
            <p className="text-sm font-semibold text-slate-900">On this page</p>
            <ul className="mt-3 border-l border-slate-200 text-sm">
              {[...SECTIONS, { id: "contact", title: "Contact" }].map((x) => (
                <li key={x.id}>
                  <a
                    href={`#${x.id}`}
                    className="-ml-px block border-l border-transparent py-1.5 pl-4 text-slate-600 transition-colors hover:border-slate-900 hover:text-slate-900"
                  >
                    {x.title}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        <div className="min-w-0 space-y-6">
          <p className="rounded-xl border border-brand-200 bg-brand-50 px-5 py-4 text-sm leading-relaxed text-slate-700">
            <span className="font-semibold text-slate-900">In short:</span> we use your details only to run the drive you registered for. The AI
            never receives your name or contact details, and HR makes every final decision.
          </p>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
            <dl className="divide-y divide-slate-200">
              {SECTIONS.map((x) => (
                <div key={x.id} id={x.id} className="grid scroll-mt-24 sm:grid-cols-[14rem_minmax(0,1fr)]">
                  <dt className="border-b border-slate-200 bg-slate-50 px-6 py-4 text-sm font-semibold text-slate-900 sm:border-b-0 sm:border-r sm:py-6">
                    {x.title}
                  </dt>
                  <dd className="max-w-3xl px-6 py-5 text-[15px] leading-relaxed text-slate-600 sm:py-6">{x.body}</dd>
                </div>
              ))}
              <div id="contact" className="grid scroll-mt-24 sm:grid-cols-[14rem_minmax(0,1fr)]">
                <dt className="border-b border-slate-200 bg-slate-50 px-6 py-4 text-sm font-semibold text-slate-900 sm:border-b-0 sm:border-r sm:py-6">
                  Contact
                </dt>
                <dd className="max-w-3xl px-6 py-5 text-[15px] leading-relaxed text-slate-600 sm:py-6">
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
