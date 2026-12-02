import { PublicShell } from "@/components/public-shell";
import { LinkButton } from "@/components/ui/button";

export default function NotFound() {
  return (
    <PublicShell>
      <div className="mx-auto max-w-md px-4 py-24 text-center">
        <p className="text-sm font-semibold text-brand-700">404</p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-900">Page not found</h1>
        <p className="mt-2 text-sm text-slate-600">The drive or page you are looking for does not exist or is no longer available.</p>
        <LinkButton href="/" className="mt-6">Go to home</LinkButton>
      </div>
    </PublicShell>
  );
}
