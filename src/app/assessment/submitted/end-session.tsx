"use client";

import { useEffect } from "react";

/** Logs the candidate out once the confirmation page has loaded. */
export function EndSession() {
  useEffect(() => {
    try {
      Object.keys(localStorage).filter((k) => k.startsWith("cr:")).forEach((k) => localStorage.removeItem(k));
      Object.keys(sessionStorage).filter((k) => k.startsWith("cr:")).forEach((k) => sessionStorage.removeItem(k));
    } catch {}
    void fetch("/api/candidate/logout", { method: "POST" });
  }, []);
  return null;
}