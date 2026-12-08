import { ShieldCheck } from "lucide-react";
import { PublicShell, PUBLIC_CONTAINER } from "@/components/public-shell";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Privacy notice" };

// NOTE: Draft text — must be reviewed and approved by Legal/HR before production (SRD §9.4, §13.3).
export default function PrivacyPage() {
  return (
    <PublicShell>
      {/* Same page width and the same text sizes as the home page */}
      <div className={`${PUBLIC_CONTAINER} py-10`}>
        {/* Heading block: same style as the section headings on the home page */}
        <div className="flex items-center gap-4">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-brand-100/80 text-brand-700 ring-1 ring-brand-200">
            <ShieldCheck className="h-6 w-6" aria-hidden />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-semibold text-slate-900">
              Candidate privacy notice
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              How your details and assessment responses are used and protected.
            </p>
          </div>
        </div>

        {/* Two columns on large screens so lines stay easy to read on the wider page */}
        <Card className="mt-6 grid gap-x-12 gap-y-6 p-6 sm:p-8 lg:grid-cols-2">
          <section>
            <h2 className="text-[15px] font-semibold text-slate-900">
              What we collect
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              Your name, roll number, college, course, specialization,
              graduation year, email, mobile number, and your assessment
              responses and timings.
            </p>
          </section>
          <section>
            <h2 className="text-[15px] font-semibold text-slate-900">
              Why we collect it
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              Only to run this recruitment drive: verify eligibility, conduct
              and evaluate the assessment, and contact you about your
              recruitment status.
            </p>
          </section>
          <section>
            <h2 className="text-[15px] font-semibold text-slate-900">
              AI-assisted evaluation
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              Objective questions are scored automatically against a fixed
              answer key. Written answers may be scored by an AI model against a
              rubric. Only the question and your answer text are sent to the AI
              provider — not your name or contact details. AI scores are
              recommendations: qualified reviewers can check and change them,
              and every final recruitment decision is made by our HR team.
            </p>
          </section>
          <section>
            <h2 className="text-[15px] font-semibold text-slate-900">
              Who can see it
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              Authorized recruitment, HR and evaluation staff only. Access is
              role-based and logged.
            </p>
          </section>
          <section>
            <h2 className="text-[15px] font-semibold text-slate-900">
              Retention
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              Your data is retained for the period defined in our recruitment
              data policy and then deleted or anonymized.
            </p>
          </section>
          <section>
            <h2 className="text-[15px] font-semibold text-slate-900">
              Contact
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-slate-500">
              For questions or requests about your data, contact the recruitment
              team at the address in your registration email.
            </p>
          </section>
        </Card>
      </div>
    </PublicShell>
  );
}
