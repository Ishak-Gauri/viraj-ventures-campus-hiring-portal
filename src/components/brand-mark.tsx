import { site } from "@/lib/site";

/** Company logo + product name. Safe for client and server components. */
export function BrandMark({ compact = false, dark = true }: { compact?: boolean; dark?: boolean }) {
  return (
    <span className="flex items-center gap-3">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={site.logo} alt="Viraaj Ventures" width={280} height={61} decoding="async" className={compact ? "h-8 w-auto max-w-[150px] object-contain" : "h-10 w-auto max-w-[190px] object-contain"} />
      {!compact && (
        <span
          className={
            dark
              ? "hidden whitespace-nowrap border-l border-brand-500/30 pl-3 text-xs font-medium uppercase tracking-[0.18em] text-brand-300 sm:block"
              : "hidden whitespace-nowrap border-l border-slate-200 pl-3 text-xs font-medium uppercase tracking-[0.18em] text-brand-700 sm:block"
          }
        >
          {site.product}
        </span>
      )}
    </span>
  );
}