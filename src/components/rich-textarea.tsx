"use client";

import { useRef, useState } from "react";
import { Bold, Code, Eye, Italic, List, ListOrdered, Pencil, SquareCode } from "lucide-react";
import { cn } from "@/lib/utils";
import { RichText } from "./rich-text";

/** Textarea with a formatting toolbar (stores mini-Markdown) and a live preview tab. */
export function RichTextarea({
  id,
  value,
  onChange,
  rows = 6,
  placeholder,
  invalid,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
  rows?: number;
  placeholder?: string;
  invalid?: boolean;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [tab, setTab] = useState<"write" | "preview">("write");

  const wrap = (before: string, after = before, placeholderText = "text") => {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    const sel = value.slice(a, b) || placeholderText;
    const next = value.slice(0, a) + before + sel + after + value.slice(b);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + before.length, a + before.length + sel.length);
    });
  };
  const prefixLines = (mk: (i: number) => string) => {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    const start = value.lastIndexOf("\n", a - 1) + 1;
    const block = value.slice(start, b) || "item";
    const next = value.slice(0, start) + block.split("\n").map((l, i) => mk(i) + l).join("\n") + value.slice(b);
    onChange(next);
    requestAnimationFrame(() => el.focus());
  };

  const tools = [
    { icon: Bold, label: "Bold", run: () => wrap("**") },
    { icon: Italic, label: "Italic", run: () => wrap("*") },
    { icon: Code, label: "Inline code", run: () => wrap("`", "`", "code") },
    { icon: SquareCode, label: "Code block", run: () => wrap("\n```\n", "\n```\n", "// code") },
    { icon: List, label: "Bullet list", run: () => prefixLines(() => "- ") },
    { icon: ListOrdered, label: "Numbered list", run: () => prefixLines((i) => `${i + 1}. `) },
  ];

  return (
    <div className={cn("overflow-hidden rounded-lg border bg-white shadow-sm focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20", invalid ? "border-red-500" : "border-slate-300")}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-2 py-1.5">
        <div className="flex flex-wrap items-center gap-0.5">
          {tools.map((t) => (
            <button
              key={t.label}
              type="button"
              title={t.label}
              aria-label={t.label}
              disabled={tab === "preview"}
              onClick={t.run}
              className="rounded-md p-1.5 text-slate-600 hover:bg-white hover:text-ink disabled:opacity-40"
            >
              <t.icon className="h-4 w-4" />
            </button>
          ))}
        </div>
        <div className="flex rounded-md bg-white p-0.5 ring-1 ring-slate-200">
          {(["write", "preview"] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={cn("flex items-center gap-1 rounded px-2.5 py-1 text-xs font-medium", tab === k ? "bg-ink text-brand-300" : "text-slate-600")}
            >
              {k === "write" ? <Pencil className="h-3 w-3" /> : <Eye className="h-3 w-3" />} {k === "write" ? "Write" : "Preview"}
            </button>
          ))}
        </div>
      </div>
      {tab === "write" ? (
        <textarea
          id={id}
          ref={ref}
          rows={rows}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className="block w-full resize-y border-0 px-3 py-2.5 font-[inherit] text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none"
        />
      ) : (
        <div className="min-h-[8rem] px-4 py-3 text-sm leading-relaxed text-slate-900">
          {value.trim() ? <RichText text={value} /> : <p className="text-slate-400">Nothing to preview.</p>}
        </div>
      )}
      <p className="border-t border-slate-100 bg-slate-50/60 px-3 py-1 text-[11px] text-slate-500">
        **bold** · *italic* · `code` · ``` code block ``` · “- ” bullets
      </p>
    </div>
  );
}
