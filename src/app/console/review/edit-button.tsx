"use client";

import { Pencil } from "lucide-react";

/** Opens the answer card, scrolls to the review form and puts the cursor in the score box. */
export function EditReviewButton({ targetId }: { targetId: string }) {
  return (
    <button
      type="button"
      onClick={() => {
        const card = document.getElementById(targetId) as HTMLDetailsElement | null;
        if (!card) return;
        card.open = true;
        requestAnimationFrame(() => {
          const input = card.querySelector<HTMLInputElement>('input[name="score"]');
          (input ?? card).scrollIntoView({ behavior: "smooth", block: "center" });
          input?.focus({ preventScroll: true });
          input?.select();
        });
      }}
      className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
    >
      <Pencil className="h-3.5 w-3.5" aria-hidden /> Edit score
    </button>
  );
}
