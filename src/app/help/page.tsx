import { PublicShell, SupportContact } from "@/components/public-shell";
import { Card } from "@/components/ui/card";

export const metadata = { title: "Help & support" };

const FAQ = [
  ["My internet disconnected during the test. What now?", "Keep the test tab open — answers are kept on your device and saved automatically when the connection returns. The timer keeps running."],
  ["What happens if I switch tabs or minimise the browser?", "The test window is monitored. Depending on the drive rules you either get a warning or your test is submitted immediately and you are logged out. Stay on the test page until you submit."],
  ["Can I change an answer?", "Yes, any time before you submit. Use the question palette or the review screen to go back to any question."],
  ["What happens when time runs out?", "Your saved answers are submitted automatically. You do not need to do anything."],
  ["Can I take the test again?", "No. Each candidate gets one attempt per drive. Contact the recruitment team if you faced a technical problem."],
  ["Which browsers are supported?", "Current versions of Chrome, Edge, Firefox and Safari on a laptop or desktop. Phones and tablets work, but a larger screen is recommended."],
  ["I made a mistake in my registration details.", "Contact your placement cell or the recruitment team; they can correct it for you."],
];

export default function HelpPage() {
  return (
    <PublicShell>
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <h1 className="text-2xl font-semibold text-slate-900">Help &amp; support</h1>
        <p className="mt-2 text-sm text-slate-600">For technical issues during the assessment, contact the on-site coordinator or your placement cell.</p>
        <Card className="mt-6 border-brand-200 bg-brand-50/50 p-5">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-brand-800">Recruitment team contact</p>
          <SupportContact />
        </Card>
        <Card className="mt-6 divide-y divide-slate-100">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group p-5">
              <summary className="cursor-pointer list-none font-medium text-slate-900 marker:hidden">
                <span className="mr-2 inline-block text-brand-600 transition group-open:rotate-90">›</span>
                {q}
              </summary>
              <p className="mt-2 pl-5 text-sm text-slate-600">{a}</p>
            </details>
          ))}
        </Card>
      </div>
    </PublicShell>
  );
}