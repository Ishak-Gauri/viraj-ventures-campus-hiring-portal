import { cn } from "@/lib/utils";

/**
 * Enterprise data table: full grid lines (rows + columns), sticky-looking header,
 * zebra rows, horizontal scroll on small screens. Text wraps, never truncates.
 */
export function Table({ className, ...props }: React.TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="scroll-x w-full overflow-x-auto overscroll-x-contain">
      <table className={cn("w-full min-w-[720px] border-collapse text-left text-sm", className)} {...props} />
    </div>
  );
}

export function THead(props: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className="border-b-2 border-slate-300 bg-slate-100 text-xs uppercase tracking-wide text-slate-600" {...props} />;
}

export function TH({ className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return (
    <th
      scope="col"
      className={cn("whitespace-nowrap border-r border-slate-200 px-4 py-3 font-semibold last:border-r-0", className)}
      {...props}
    />
  );
}

export function TBody(props: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className="divide-y divide-slate-200 [&>tr:nth-child(even)]:bg-slate-50/70" {...props} />;
}

export function TR({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("transition-colors hover:bg-brand-50/50", className)} {...props} />;
}

export function TD({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("break-words border-r border-slate-200 px-4 py-3 align-top text-slate-700 last:border-r-0", className)} {...props} />;
}
