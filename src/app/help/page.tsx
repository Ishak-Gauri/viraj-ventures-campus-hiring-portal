import {
  HrContactCard,
  PageHeader,
  PublicShell,
  PUBLIC_CONTAINER,
} from "@/components/public-shell";

import FAQAccordion from "./FAQAccordion";

export const metadata = { title: "Help & support" };

export default function HelpPage() {
  return (
    <PublicShell dark>
      <PageHeader
        title="Help & support"
        description="Answers to common questions about registration and the test. For technical issues during the assessment, contact the on-site coordinator or your placement cell."
      />

      <div
        className={`${PUBLIC_CONTAINER} grid gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-10 lg:py-12`}
      >
        <section
          aria-labelledby="faq-title"
          className="min-w-0 overflow-hidden rounded-2xl border border-[#e6d9bf] bg-[#fffcf6]"
        >
          <h2
            id="faq-title"
            className="border-b border-[#e6d9bf] px-6 py-4 text-base font-semibold tracking-tight text-ink"
          >
            Frequently asked questions
          </h2>

          <FAQAccordion />
        </section>

        <aside className="min-w-0 lg:sticky lg:top-24">
          <HrContactCard title="Recruitment team contact" showCampusCta />

          <p className="mt-3 px-1 text-sm text-stone-500">
            Mention your Candidate ID and drive name when you write, so the team
            can find your record quickly.
          </p>
        </aside>
      </div>
    </PublicShell>
  );
}
