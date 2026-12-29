"use client";

import { useEffect, useRef } from "react";

/**
 * Put inside a GET filter form: changing any dropdown applies the filters at once
 * (no separate "Apply" click needed). Text boxes still apply on Enter.
 */
export function AutoSubmit() {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const form = ref.current?.closest("form");
    if (!form) return;
    const onChange = (e: Event) => {
      if (e.target instanceof HTMLSelectElement) form.requestSubmit();
    };
    form.addEventListener("change", onChange);
    return () => form.removeEventListener("change", onChange);
  }, []);
  return <span ref={ref} hidden />;
}
