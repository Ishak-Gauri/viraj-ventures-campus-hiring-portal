import { ShieldAlert } from "lucide-react";

/**
 * Tab-monitoring warning for the drive page and the registration form, styled like the
 * warning strip in exam apps: "Live monitoring" header with a pinging red dot, a scan line
 * that sweeps across, and a short glow when the page opens. Works in server and client
 * components (no hooks). With "reduce motion" on, it stays still.
 */
export function ProctorNotice({ text, compact = false, className = "" }: { text: string; compact?: boolean; className?: string }) {
  return (
    <div
      role="note"
      className={`proctor-notice relative overflow-hidden rounded-xl border border-red-300 bg-gradient-to-br from-red-50 to-[#fff7f5] ${className}`}
    >
      {/* Scan line */}
      <span aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-1/3 overflow-hidden">
        <span className="proctor-sweep absolute inset-y-0 w-full bg-gradient-to-r from-transparent via-red-500/[0.08] to-transparent motion-reduce:hidden" />
      </span>
      <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-red-600" />

      <div className={`relative flex items-center justify-between gap-3 border-b border-red-200 bg-red-600/[0.06] ${compact ? "px-4 py-2" : "px-5 py-2.5"}`}>
        <span className="flex items-center gap-2 text-xs font-semibold text-red-700">
          <span className="relative flex h-2.5 w-2.5" aria-hidden>
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-60 motion-reduce:animate-none" />
            <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-600" />
          </span>
          Live monitoring on
        </span>
        <span className="text-xs font-medium text-red-700/70">Proctored test</span>
      </div>
      <p className={`relative flex gap-3 font-medium leading-relaxed text-red-900 ${compact ? "px-4 py-3 text-[13px]" : "px-5 py-4 text-sm"}`}>
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden />
        <span>{text}</span>
      </p>
    </div>
  );
}
