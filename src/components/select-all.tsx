"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Header checkbox: selects/clears every `input[name=ids]` that belongs to the same form —
 * including boxes placed outside the <form> tag with a `form="…"` attribute (pass the same `form` id here).
 */
export function SelectAll({ name = "ids", label = "Select all on this page", form: formId }: { name?: string; label?: string; form?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const [state, setState] = useState<"none" | "some" | "all">("none");
  const boxes = (form: HTMLFormElement) =>
    [...form.elements].filter((el): el is HTMLInputElement => el instanceof HTMLInputElement && el.type === "checkbox" && el.name === name);

  useEffect(() => {
    const form = ref.current?.form;
    if (!form) return;
    const sync = () => {
      const all = boxes(form);
      const n = all.filter((b) => b.checked).length;
      setState(n === 0 ? "none" : n === all.length ? "all" : "some");
    };
    const onChange = (e: Event) => {
      const t = e.target as HTMLInputElement | null;
      if (e.target === form || t?.form === form) sync();
    };
    document.addEventListener("change", onChange);
    sync();
    return () => document.removeEventListener("change", onChange);
  }, [name]);

  useEffect(() => {
    if (ref.current) ref.current.indeterminate = state === "some";
  }, [state]);

  return (
    <input
      ref={ref}
      type="checkbox"
      form={formId}
      aria-label={label}
      title={label}
      checked={state === "all"}
      onChange={(e) => {
        const form = e.currentTarget.form;
        if (!form) return;
        const on = e.currentTarget.checked;
        boxes(form).forEach((b) => (b.checked = on));
        form.dispatchEvent(new Event("change", { bubbles: true }));
      }}
      className="h-4 w-4 accent-brand-600"
    />
  );
}
