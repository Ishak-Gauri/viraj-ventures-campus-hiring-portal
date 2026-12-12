"use client";

import { useMemo, useRef, useState } from "react";
import {
  Bold,
  Code,
  Eraser,
  Heading2,
  Heading3,
  ImageIcon,
  Italic,
  Link2,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Redo2,
  Strikethrough,
  Underline,
  Undo2,
  Unlink,
  Video,
} from "lucide-react";
import { htmlToText, looksLikeHtml, sanitizeHtml } from "@/lib/rich-html";
import { MediaDialog, type MediaKind } from "@/components/media-dialog";

/** Old plain-text values become paragraphs so they open nicely in the editor. */
function toEditorHtml(v: string): string {
  if (!v) return "";
  if (looksLikeHtml(v)) return sanitizeHtml(v);
  const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return v
    .split(/\n{2,}/)
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

/**
 * Rich text editor (no extra packages): headings, bold / italic / underline / strike, lists, quote,
 * links, images and videos (upload from the computer, or a YouTube / Vimeo / Loom / Google Drive / .mp4 link), divider, undo / redo,
 * and an HTML view for pasting your own code. Everything is cleaned with the same allow-list the
 * server uses, so scripts and unsafe links never get through. Sends the HTML in a hidden input `name`.
 */
export function RichTextEditor({
  name,
  defaultValue = "",
  placeholder = "Start writing…",
  maxChars = 20000,
  id,
}: {
  name: string;
  defaultValue?: string;
  placeholder?: string;
  maxChars?: number;
  id?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState(() => toEditorHtml(defaultValue));
  // What the editable area starts with. Changes only when leaving the HTML view, so React never
  // overwrites what the user is typing.
  const [seed, setSeed] = useState(html);
  // Same object between renders: React 19 re-applies innerHTML whenever this object changes.
  const seedHtml = useMemo(() => ({ __html: seed }), [seed]);
  const [source, setSource] = useState(false);
  const [sourceText, setSourceText] = useState("");
  const [active, setActive] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState<string | null>(null);

  const sync = () => {
    if (!ref.current) return;
    setHtml(ref.current.innerHTML);
    refreshState();
  };
  const refreshState = () => {
    const q = (c: string) => {
      try {
        return document.queryCommandState(c);
      } catch {
        return false;
      }
    };
    let block = "";
    try {
      block = String(document.queryCommandValue("formatBlock") || "").toLowerCase();
    } catch {}
    setActive({
      bold: q("bold"),
      italic: q("italic"),
      underline: q("underline"),
      strikeThrough: q("strikeThrough"),
      insertUnorderedList: q("insertUnorderedList"),
      insertOrderedList: q("insertOrderedList"),
      h2: block === "h2",
      h3: block === "h3",
      blockquote: block === "blockquote",
    });
  };
  const run = (cmd: string, value?: string) => {
    ref.current?.focus();
    document.execCommand(cmd, false, value);
    sync();
  };
  const block = (tag: string) => run("formatBlock", active[tag] ? "<p>" : `<${tag}>`);
  const insertHtml = (h: string) => run("insertHTML", sanitizeHtml(h));

  // Toolbar dialogs (image / video / link). The cursor position is saved so the item lands where you were typing.
  const savedRange = useRef<Range | null>(null);
  const [dialog, setDialog] = useState<MediaKind | null>(null);
  const [selText, setSelText] = useState("");
  const openDialog = (k: MediaKind) => {
    const sel = window.getSelection();
    savedRange.current = sel && sel.rangeCount && ref.current?.contains(sel.anchorNode) ? sel.getRangeAt(0).cloneRange() : null;
    setSelText(sel && !sel.isCollapsed && savedRange.current ? sel.toString() : "");
    setNote(null);
    setDialog(k);
  };
  const restoreRange = () => {
    ref.current?.focus();
    const r = savedRange.current;
    const sel = window.getSelection();
    if (r && sel) {
      sel.removeAllRanges();
      sel.addRange(r);
    } else if (ref.current && sel) {
      // No saved cursor: put it at the end
      const end = document.createRange();
      end.selectNodeContents(ref.current);
      end.collapse(false);
      sel.removeAllRanges();
      sel.addRange(end);
    }
  };
  const insertFromDialog = (h: string, opts?: { asLink?: string }) => {
    // The dialog blocks the page while open, so close it first, then put the cursor back and insert.
    setDialog(null);
    setTimeout(() => {
      restoreRange();
      if (opts?.asLink) run("createLink", opts.asLink);
      else insertHtml(h);
    }, 60);
  };

  const toggleSource = () => {
    if (!source) {
      setSourceText(ref.current?.innerHTML ?? html);
      setSource(true);
    } else {
      const clean = sanitizeHtml(sourceText);
      if (clean.length < sourceText.trim().length - 20) setNote("Some HTML was removed: scripts, styles, event handlers and unsafe links are not allowed.");
      setSource(false);
      setHtml(clean);
      setSeed(clean);
    }
  };

  const value = sanitizeHtml(source ? sourceText : html);
  const chars = htmlToText(value).length;
  const empty = !source && !htmlToText(html).trim() && !/<(img|iframe|video)/i.test(html);

  const tools: ({ key: string; label: string; icon: typeof Bold; on?: boolean; act: () => void } | "|")[] = [
    { key: "p", label: "Normal text", icon: Pilcrow, act: () => run("formatBlock", "<p>") },
    { key: "h2", label: "Heading", icon: Heading2, on: active.h2, act: () => block("h2") },
    { key: "h3", label: "Sub-heading", icon: Heading3, on: active.h3, act: () => block("h3") },
    "|",
    { key: "b", label: "Bold (Ctrl+B)", icon: Bold, on: active.bold, act: () => run("bold") },
    { key: "i", label: "Italic (Ctrl+I)", icon: Italic, on: active.italic, act: () => run("italic") },
    { key: "u", label: "Underline (Ctrl+U)", icon: Underline, on: active.underline, act: () => run("underline") },
    { key: "s", label: "Strikethrough", icon: Strikethrough, on: active.strikeThrough, act: () => run("strikeThrough") },
    "|",
    { key: "ul", label: "Bulleted list", icon: List, on: active.insertUnorderedList, act: () => run("insertUnorderedList") },
    { key: "ol", label: "Numbered list", icon: ListOrdered, on: active.insertOrderedList, act: () => run("insertOrderedList") },
    { key: "q", label: "Quote", icon: Quote, on: active.blockquote, act: () => block("blockquote") },
    { key: "hr", label: "Divider", icon: Minus, act: () => insertHtml("<hr><p><br></p>") },
    "|",
    { key: "link", label: "Add link", icon: Link2, act: () => openDialog("link") },
    { key: "unlink", label: "Remove link", icon: Unlink, act: () => run("unlink") },
    { key: "img", label: "Add image (upload or link)", icon: ImageIcon, act: () => openDialog("image") },
    { key: "video", label: "Add video (upload or link)", icon: Video, act: () => openDialog("video") },
    "|",
    { key: "clear", label: "Clear formatting", icon: Eraser, act: () => run("removeFormat") },
    { key: "undo", label: "Undo (Ctrl+Z)", icon: Undo2, act: () => run("undo") },
    { key: "redo", label: "Redo (Ctrl+Y)", icon: Redo2, act: () => run("redo") },
  ];

  return (
    <div className="overflow-hidden rounded-lg border border-slate-300 bg-white shadow-sm focus-within:border-brand-500 focus-within:ring-2 focus-within:ring-brand-500/20">
      <div role="toolbar" aria-label="Formatting" className="flex flex-wrap items-center gap-0.5 border-b border-slate-200 bg-slate-50 px-1.5 py-1">
        {tools.map((t, i) =>
          t === "|" ? (
            <span key={`sep${i}`} className="mx-1 h-5 w-px bg-slate-200" aria-hidden />
          ) : (
            <button
              key={t.key}
              type="button"
              title={t.label}
              aria-label={t.label}
              aria-pressed={t.on ?? undefined}
              disabled={source}
              onMouseDown={(e) => e.preventDefault()}
              onClick={t.act}
              className={`grid h-8 w-8 place-items-center rounded-md transition-colors disabled:opacity-30 ${
                t.on ? "bg-ink text-brand-300" : "text-slate-600 hover:bg-white hover:text-slate-900"
              }`}
            >
              <t.icon className="h-4 w-4" />
            </button>
          ),
        )}
        <button
          type="button"
          onClick={toggleSource}
          aria-pressed={source}
          title="Edit the HTML code"
          className={`ml-auto inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors ${
            source ? "bg-ink text-brand-300" : "text-slate-600 hover:bg-white hover:text-slate-900"
          }`}
        >
          <Code className="h-4 w-4" aria-hidden /> {source ? "Back to editor" : "HTML"}
        </button>
      </div>

      {source ? (
        <textarea
          value={sourceText}
          onChange={(e) => setSourceText(e.target.value)}
          spellCheck={false}
          aria-label="HTML code"
          className="block min-h-56 w-full resize-y border-0 bg-slate-950 p-4 font-mono text-[13px] leading-relaxed text-slate-100 focus:outline-none"
        />
      ) : (
        <div className="relative">
          {empty && <p className="pointer-events-none absolute left-4 top-3 text-sm text-slate-400">{placeholder}</p>}
          <div
            ref={ref}
            id={id}
            role="textbox"
            aria-multiline="true"
            contentEditable
            suppressContentEditableWarning
            dangerouslySetInnerHTML={seedHtml}
            onInput={sync}
            onKeyUp={refreshState}
            onMouseUp={refreshState}
            onBlur={sync}
            onPaste={(e) => {
              // Pasted text from Word, websites … is cleaned before it goes in.
              const h = e.clipboardData.getData("text/html");
              if (!h) return;
              e.preventDefault();
              insertHtml(h.replace(/<!--StartFragment-->|<!--EndFragment-->/g, ""));
            }}
            className="rich-content min-h-48 px-4 py-3 text-sm text-slate-800 focus:outline-none"
          />
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/60 px-3 py-1.5 text-xs text-slate-500">
        <span className={note ? "text-amber-700" : undefined}>{note ?? "Paste from Word or a website — formatting is kept, unsafe code is removed."}</span>
        <span className={chars > maxChars ? "font-medium text-red-600" : "tabular-nums"}>
          {chars.toLocaleString("en-IN")} / {maxChars.toLocaleString("en-IN")} characters
        </span>
      </div>
      <input type="hidden" name={name} value={value} />
      <MediaDialog kind={dialog ?? "image"} open={dialog != null} onClose={() => setDialog(null)} onInsert={insertFromDialog} selectedText={selText} />
    </div>
  );
}
