"use client";

import { useEffect, useRef, useState } from "react";

/** Header checkbox: selects/clears every `input[name=ids]` in the same form. */
export function SelectAll({ name = "ids", label = "Select all on this page" }: { name?: string; label?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"none" | "some" | "all">("none");

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const sync = () => {
      const boxes = [...form.querySelectorAll<HTMLInputElement>(`input[type=checkbox][name="${name}"]`)];
      const n = boxes.filter((b) => b.checked).length;
      setState(n === 0 ? "none" : n === boxes.length ? "all" : "some");
    };
    form.addEventListener("change", sync);
    sync();
    return () => form.removeEventListener("change", sync);
  }, [name]);

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = state === "some";
  }, [state]);

  return (
    <input
      ref={ref}
      type="checkbox"
      aria-label={label}
      title={label}
      checked={state === "all"}
      onChange={(e) => {
        const form = e.currentTarget.form;
        if (!form) return;
        const on = e.currentTarget.checked;
        form.querySelectorAll<HTMLInputElement>(`input[type=checkbox][name="${name}"]`).forEach((b) => (b.checked = on));
        form.dispatchEvent(new Event("change", { bubbles: true }));
      }}
      className="h-4 w-4 accent-brand-600"
    />
  );
}
