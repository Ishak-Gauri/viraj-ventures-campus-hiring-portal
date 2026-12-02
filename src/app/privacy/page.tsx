import { PublicShell } from "@/components/public-shell";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Privacy notice" };

// NOTE: Draft text — must be reviewed and approved by Legal/HR before production (SRD §9.4, §13.3).
export default function PrivacyPage() {
  return (
    <PublicShell>
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <h1 className="text-2xl font-semibold text-slate-900">Candidate privacy notice</h1>
        <Card className="mt-6 space-y-5 p-6 text-sm leading-relaxed text-slate-700">
          <section>
            <h2 className="font-semibold text-slate-900">What we collect</h2>
            <p>Your name, roll number, college, course, specialization, graduation year, email, mobile number, and your assessment responses and timings.</p>
          </section>
          <section>
            <h2 className="font-semibold text-slate-900">Why we collect it</h2>
            <p>Only to run this recruitment drive: verify eligibility, conduct and evaluate the assessment, and contact you about your recruitment status.</p>
          </section>
          <section>
            <h2 className="font-semibold text-slate-900">AI-assisted evaluation</h2>
            <p>
              Objective questions are scored automatically against a fixed answer key. Written answers may be scored by an AI model
              against a rubric. Only the question and your answer text are sent to the AI provider — not your name or contact details.
              AI scores are recommendations: qualified reviewers can check and change them, and every final recruitment decision is made by our HR team.
            </p>
          </section>
          <section>
            <h2 className="font-semibold text-slate-900">Who can see it</h2>
            <p>Authorized recruitment, HR and evaluation staff only. Access is role-based and logged.</p>
          </section>
          <section>
            <h2 className="font-semibold text-slate-900">Retention</h2>
            <p>Your data is retained for the period defined in our recruitment data policy and then deleted or anonymized.</p>
          </section>
          <section>
            <h2 className="font-semibold text-slate-900">Contact</h2>
            <p>For questions or requests about your data, contact the recruitment team at the address in your registration email.</p>
          </section>
        </Card>
      </div>
    </PublicShell>
  );
}
