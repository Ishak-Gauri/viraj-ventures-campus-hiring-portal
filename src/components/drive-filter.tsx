"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Select } from "@/components/ui/form";

export function DriveFilter({
  drives,
  value,
  param = "drive",
  allLabel = "All drives",
  label = "Filter by drive",
  clear = [],
}: {
  drives: { id: string; name: string }[];
  value?: string;
  param?: string;
  allLabel?: string;
  label?: string;
  /** Other params to reset when this one changes (e.g. role when the drive changes). */
  clear?: string[];
}) {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  return (
    <Select
      aria-label={label}
      className="w-64"
      value={value ?? ""}
      onChange={(e) => {
        const next = new URLSearchParams(sp.toString());
        if (e.target.value) next.set(param, e.target.value);
        else next.delete(param);
        next.delete("page");
        for (const c of clear) next.delete(c);
        router.push(`${pathname}?${next.toString()}`);
      }}
    >
      <option value="">{allLabel}</option>
      {drives.map((d) => (
        <option key={d.id} value={d.id}>
          {d.name}
        </option>
      ))}
    </Select>
  );
}
