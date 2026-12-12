import { CalendarCheck2, ClipboardList, PhoneCall, Trophy } from "lucide-react";
import { getSettings } from "@/lib/settings";
import {
  HrContactCard,
  PUBLIC_CONTAINER,
  PublicShell,
} from "@/components/public-shell";
import { CampusRequestForm } from "./campus-request-form";

export const dynamic = "force-dynamic";
export const metadata = { title: "Request a campus drive" };

const STEPS = [
  {
    icon: ClipboardList,
    title: "Send this form",
    text: "Tell us about your college, courses and batch.",
  },
  {
    icon: PhoneCall,
    title: "We call you",
    text: "Our HR team contacts you within 2 working days.",
  },
  {
    icon: CalendarCheck2,
    title: "Drive is scheduled",
    text: "You get one registration link for all your students.",
  },
  {
    icon: Trophy,
    title: "Results",
    text: "Online test, instant evaluation, shortlist shared with you.",
  },
];

export default async function CampusDriveRequestPage() {
  const s = await getSettings();
  return (
    <PublicShell>
      <section className="relative overflow-hidden bg-ink">
        <div
          className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-brand-500/20 blur-3xl"
          aria-hidden
        />
        <div className={`${PUBLIC_CONTAINER} relative py-10 sm:py-12`}>
          <p className="text-xs font-semibold uppercase tracking-[0.22em] text-brand-400">
            For colleges & placement cells
          </p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Request a campus drive
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Invite {s.companyName} to hire from your campus. Share a few details
            and our recruitment team will get in touch to plan the drive.
          </p>
          <div
            className="bg-gold-gradient mt-6 h-0.75 w-16 rounded-full"
            aria-hidden
          />
        </div>
      </section>

      {/* `items-start` keeps the right column as tall as its own content (not stretched to the form's
          height), which is what lets `sticky` work: only the form on the left scrolls. */}
      <div
        className={`${PUBLIC_CONTAINER} grid items-start gap-8 py-10 lg:grid-cols-[minmax(0,1fr)_380px]`}
      >
        <div className="min-w-0">
          {s.campusRequestsEnabled ? (
            <CampusRequestForm year={new Date().getFullYear()} />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-700">
              We are not taking new campus drive requests right now. Please
              contact the recruitment team directly.
            </div>
          )}
        </div>
        {/* The site header is 64px tall and sticky, so the right column sticks 96px from the top
            (header + a 32px gap). Before it was 24px, which hid the top of the card under the header. */}
        <aside className="space-y-5 lg:sticky lg:top-24">
          <HrContactCard title="HR contact" tone="light" />
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-slate-500">
              What happens next
            </p>
            <ol className="mt-4 space-y-4">
              {STEPS.map((st, i) => (
                <li key={st.title} className="flex gap-3">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ink text-xs font-bold text-brand-300">
                    {i + 1}
                  </span>
                  <span className="min-w-0 text-sm">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <st.icon className="h-4 w-4 text-brand-700" aria-hidden />{" "}
                      {st.title}
                    </span>
                    <span className="block text-slate-600">{st.text}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </aside>
      </div>
    </PublicShell>
  );
}
