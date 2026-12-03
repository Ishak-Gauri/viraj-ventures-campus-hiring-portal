"use client";

import { useEffect, useRef } from "react";

/**
 * Rendered inside an error alert. When a form comes back with an error, take the user
 * straight to the first wrong field (or to the message itself) and put the cursor there.
 */
export function ScrollToError({ signature }: { signature: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const anchor = ref.current;
    if (!anchor) return;
    const form = anchor.closest("form") ?? document;
    const field = form.querySelector<HTMLElement>("[data-field-error]");
    const target = field ?? anchor.parentElement;
    if (!target) return;
    // Mark invalid inputs so they turn red, then focus the first one.
    form.querySelectorAll<HTMLElement>("[data-field-error] :is(input,select,textarea)").forEach((el) => el.setAttribute("aria-invalid", "true"));
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    const input = field?.querySelector<HTMLElement>("input:not([type=hidden]),select,textarea");
    setTimeout(() => input?.focus({ preventScroll: true }), 350);
  }, [signature]);
  return <span ref={ref} hidden />;
}
