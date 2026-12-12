import { ChevronDown } from "lucide-react";
import { HrContactCard, PageHeader, PublicShell, PUBLIC_CONTAINER } from "@/components/public-shell";

export const metadata = { title: "Help & support" };

const FAQ = [
  [
    "My internet disconnected during the test. What now?",
    "Keep the test tab open — answers are kept on your device and saved automatically when the connection returns. The timer keeps running.",
  ],
  [
    "What happens if I switch tabs or minimise the browser?",
    "The test window is monitored. Depending on the drive rules you either get a warning or your test is submitted immediately and you are logged out. Stay on the test page until you submit.",
  ],
  [
    "Can I change an answer?",
    "Yes, any time before you submit. Use the question palette or the review screen to go back to any question.",
  ],
  [
    "What happens when time runs out?",
    "Your saved answers are submitted automatically. You do not need to do anything.",
  ],
  [
    "Can I take the test again?",
    "No. Each candidate gets one attempt per drive. Contact the recruitment team if you faced a technical problem.",
  ],
  [
    "Which browsers are supported?",
    "Current versions of Chrome, Edge, Firefox and Safari on a laptop or desktop. Phones and tablets work, but a larger screen is recommended.",
  ],
  [
    "I made a mistake in my registration details.",
    "Contact your placement cell or the recruitment team; they can correct it for you.",
  ],
];

export default function HelpPage() {
  return (
    <PublicShell>
      <PageHeader
        title="Help & support"
        description="Answers to common questions about registration and the test. For technical issues during the assessment, contact the on-site coordinator or your placement cell."
      />

      <div className={`${PUBLIC_CONTAINER} grid gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_24rem] lg:items-start lg:gap-10 lg:py-12`}>
        <section aria-labelledby="faq-title" className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
          <h2 id="faq-title" className="border-b border-slate-200 bg-slate-50 px-6 py-3 text-sm font-semibold text-slate-900">
            Frequently asked questions
          </h2>
          <div className="divide-y divide-slate-200">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-6 py-4 text-[15px] font-medium text-slate-900 transition-colors hover:bg-slate-50 focus-visible:bg-slate-50 focus-visible:outline-none group-open:bg-slate-50/60 [&::-webkit-details-marker]:hidden">
                  {q}
                  <ChevronDown
                    className="h-4 w-4 shrink-0 text-slate-400 transition-transform duration-200 group-open:rotate-180 group-open:text-slate-900 motion-reduce:transition-none"
                    aria-hidden
                  />
                </summary>
                <p className="max-w-3xl px-6 pb-5 pt-1 text-sm leading-relaxed text-slate-600">{a}</p>
              </details>
            ))}
          </div>
        </section>

        <aside className="min-w-0 lg:sticky lg:top-24">
          <HrContactCard title="Recruitment team contact" showCampusCta />
          <p className="mt-3 px-1 text-sm text-slate-500">Mention your Candidate ID and drive name when you write, so the team can find your record quickly.</p>
        </aside>
      </div>
    </PublicShell>
  );
}
