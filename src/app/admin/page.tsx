import { BrandMark } from "@/components/public-shell";
import { redirect } from "next/navigation";
import { getStaff } from "@/lib/auth";
import { LoginForm } from "./login-form";

export const metadata = { title: "Admin sign in", robots: { index: false, follow: false } };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  if (await getStaff()) redirect(next && next.startsWith("/console") && !next.startsWith("//") ? next : "/console");
  return (
    <div className="grid min-h-dvh lg:grid-cols-2">
      <div className="relative hidden flex-col justify-between overflow-hidden bg-ink p-12 text-white lg:flex">
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          <div className="absolute -left-32 -top-32 h-96 w-96 rounded-full bg-brand-500/20 blur-3xl" />
          <div className="absolute -bottom-40 right-0 h-[28rem] w-[28rem] rounded-full bg-brand-700/25 blur-3xl" />
          <div className="absolute inset-0 bg-[linear-gradient(rgba(212,175,55,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(212,175,55,0.06)_1px,transparent_1px)] bg-[size:56px_56px]" />
        </div>
        <div className="relative">
          <BrandMark />
        </div>
        <div className="relative">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-brand-400">Recruitment Console</p>
          <h1 className="mt-4 text-4xl font-semibold leading-tight">
            Hire the best talent, <span className="text-gold-gradient">fairly and fast.</span>
          </h1>
          <p className="mt-4 max-w-md text-slate-400">
            Configure drives, manage question banks, review AI-assisted evaluations and make final hiring decisions — with a full audit trail.
          </p>
        </div>
        <p className="relative text-xs text-slate-500">Authorized personnel only. All activity is logged.</p>
      </div>
      <div className="flex items-center justify-center bg-[#f6f4ef] p-6">
        <div className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-8 shadow-xl shadow-black/5">
          <div className="-mx-8 -mt-8 mb-6 rounded-t-2xl bg-ink px-8 py-5 lg:hidden">
            <BrandMark />
          </div>
          <div className="bg-gold-gradient mb-5 h-1 w-12 rounded-full" />
          <h2 className="text-2xl font-semibold text-slate-900">Staff sign in</h2>
          <p className="mt-1 text-sm text-slate-500">Use the account given to you by your System Admin.</p>
          <LoginForm next={next} />
        </div>
      </div>
    </div>
  );
}
