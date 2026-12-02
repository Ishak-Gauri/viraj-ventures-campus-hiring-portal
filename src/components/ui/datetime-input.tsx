"use client";

import { useState } from "react";
import { Input } from "./form";

function toLocal(iso?: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

/** Shows a local datetime picker but submits an unambiguous ISO (UTC) value. */
export function DateTimeInput({ name, id, defaultValue }: { name: string; id?: string; defaultValue?: string | null }) {
  const [local, setLocal] = useState(toLocal(defaultValue));
  const iso = local ? new Date(local).toISOString() : "";
  return (
    <>
      <Input id={id} type="datetime-local" value={local} onChange={(e) => setLocal(e.target.value)} />
      <input type="hidden" name={name} value={iso} />
    </>
  );
}
