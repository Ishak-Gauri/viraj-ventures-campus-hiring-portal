"use client";

import { useEffect, useRef, useState } from "react";
import { ImageIcon, Link2, Loader2, UploadCloud, Video } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { sanitizeHtml, videoEmbed } from "@/lib/rich-html";

export type MediaKind = "image" | "video" | "link";
const LIMIT_TEXT = { image: "PNG, JPG, GIF or WebP · up to 5 MB", video: "MP4 or WebM · up to 50 MB" };
const ACCEPT = { image: "image/png,image/jpeg,image/gif,image/webp", video: "video/mp4,video/webm" };

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/**
 * Dialog for the rich text editor: upload an image / video from the computer (with a progress bar)
 * or paste a link. Calls `onInsert` with clean HTML. Replaces the browser's plain prompt box.
 */
export function MediaDialog({
  kind,
  open,
  onClose,
  onInsert,
  selectedText = "",
}: {
  kind: MediaKind;
  open: boolean;
  onClose: () => void;
  onInsert: (html: string, opts?: { asLink?: string }) => void;
  selectedText?: string;
}) {
  const [tab, setTab] = useState<"upload" | "link">(kind === "link" ? "link" : "upload");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [alt, setAlt] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [drag, setDrag] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const xhr = useRef<XMLHttpRequest | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(kind === "link" ? "link" : "upload");
    setUrl("");
    setText(selectedText);
    setAlt("");
    setError(null);
    setProgress(null);
  }, [open, kind, selectedText]);

  const close = () => {
    xhr.current?.abort();
    onClose();
  };

  function upload(file: File) {
    if (kind === "link") return;
    setError(null);
    const max = kind === "image" ? 5 : 50;
    if (file.size > max * 1024 * 1024) return setError(`This file is ${(file.size / 1024 / 1024).toFixed(1)} MB. ${kind === "image" ? "Images" : "Videos"} can be up to ${max} MB.`);
    const fd = new FormData();
    fd.append("file", file);
    const req = new XMLHttpRequest();
    xhr.current = req;
    req.open("POST", "/api/console/media");
    req.upload.onprogress = (e) => e.lengthComputable && setProgress(Math.round((e.loaded / e.total) * 100));
    req.onload = () => {
      setProgress(null);
      let body: { url?: string; kind?: string; error?: string } = {};
      try {
        body = JSON.parse(req.responseText);
      } catch {}
      if (req.status === 413) return setError(body.error ?? "The file is too big for the server.");
      if (req.status >= 400 || !body.url) return setError(body.error ?? "Upload failed. Try again.");
      if (body.kind !== kind) return setError(kind === "image" ? "That file is a video. Use the video button for videos." : "That file is an image. Use the image button for images.");
      const src = esc(body.url);
      onInsert(kind === "image" ? `<img src="${src}" alt="${esc(alt || file.name.replace(/\.[^.]+$/, ""))}">` : `<video src="${src}" width="640"></video><p><br></p>`);
      onClose();
    };
    req.onerror = () => {
      setProgress(null);
      setError("Upload failed. Check your connection and try again.");
    };
    setProgress(0);
    req.send(fd);
  }

  function insertLink() {
    const u = url.trim();
    if (!u) return setError("Paste an address first.");
    if (kind === "image") {
      const h = sanitizeHtml(`<img src="${esc(u)}" alt="${esc(alt)}">`);
      if (!/src=/.test(h)) return setError("Use an image address that starts with https://");
      onInsert(h);
    } else if (kind === "video") {
      const h = videoEmbed(u);
      if (!h) return setError("This video link is not supported. Use YouTube, Vimeo, Loom, Google Drive or a direct .mp4 / .webm link.");
      onInsert(`${h}<p><br></p>`);
    } else {
      const clean = sanitizeHtml(`<a href="${esc(u)}">x</a>`);
      if (!/href=/.test(clean)) return setError("That link is not allowed. Use an https://, mailto: or tel: address, or a page like /help.");
      onInsert(`<a href="${esc(u)}">${esc(text.trim() || u)}</a>`, { asLink: text.trim() === selectedText.trim() && selectedText ? u : undefined });
    }
    onClose();
  }

  const title = kind === "image" ? "Add image" : kind === "video" ? "Add video" : "Add link";
  const Icon = kind === "image" ? ImageIcon : kind === "video" ? Video : Link2;
  const tabCls = (on: boolean) => `inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium ${on ? "bg-white text-slate-900 shadow-sm ring-1 ring-slate-200" : "text-slate-600 hover:text-slate-900"}`;
  const input = "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20";

  return (
    <Modal
      open={open}
      onClose={close}
      title={title}
      size="md"
      footer={
        <>
          <button type="button" onClick={close} className="h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">
            Cancel
          </button>
          {tab === "link" && (
            <button type="button" onClick={insertLink} className="h-10 rounded-lg bg-ink px-4 text-sm font-semibold text-brand-300 hover:bg-[#1f1d1a]">
              Insert
            </button>
          )}
        </>
      }
    >
      {kind !== "link" && (
        <div className="mb-4 flex rounded-lg bg-slate-100 p-1" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "upload"} onClick={() => { setTab("upload"); setError(null); }} className={tabCls(tab === "upload")}>
            <UploadCloud className="h-4 w-4" aria-hidden /> Upload
          </button>
          <button type="button" role="tab" aria-selected={tab === "link"} onClick={() => { setTab("link"); setError(null); }} className={tabCls(tab === "link")}>
            <Link2 className="h-4 w-4" aria-hidden /> Link
          </button>
        </div>
      )}

      {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200" role="alert">{error}</p>}

      {tab === "upload" && kind !== "link" ? (
        <div className="space-y-3">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDrag(true);
            }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrag(false);
              const f = e.dataTransfer.files?.[0];
              if (f) upload(f);
            }}
            className={`flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-8 text-center transition-colors ${drag ? "border-brand-500 bg-brand-50" : "border-slate-300 bg-slate-50/60"}`}
          >
            {progress == null ? (
              <>
                <Icon className="h-8 w-8 text-slate-400" aria-hidden />
                <p className="mt-2 text-sm text-slate-700">
                  Drag a file here, or{" "}
                  <button type="button" onClick={() => fileRef.current?.click()} className="font-semibold text-brand-700 hover:underline">
                    choose from your computer
                  </button>
                </p>
                <p className="mt-1 text-xs text-slate-500">{LIMIT_TEXT[kind]}</p>
              </>
            ) : (
              <div className="w-full max-w-xs">
                <p className="flex items-center justify-center gap-2 text-sm text-slate-700">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Uploading… {progress}%
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200">
                  <div className="bg-gold-gradient h-full transition-all" style={{ width: `${progress}%` }} />
                </div>
              </div>
            )}
            <input
              ref={fileRef}
              type="file"
              accept={ACCEPT[kind]}
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) upload(f);
                e.target.value = "";
              }}
            />
          </div>
          {kind === "image" && (
            <label className="block text-sm font-medium text-slate-700">
              Description (alt text)
              <input value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={150} placeholder="e.g. Our Gurugram office" className={`${input} mt-1.5 font-normal`} />
            </label>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          <label className="block text-sm font-medium text-slate-700">
            {kind === "image" ? "Image address" : kind === "video" ? "Video link" : "Link address"}
            <input
              autoFocus
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  insertLink();
                }
              }}
              placeholder={kind === "image" ? "https://…/photo.jpg" : kind === "video" ? "https://youtube.com/watch?v=…" : "https://… , mailto:… or /help"}
              className={`${input} mt-1.5 font-normal`}
            />
          </label>
          {kind === "video" && <p className="text-xs text-slate-500">YouTube, Vimeo, Loom, Google Drive (shared “Anyone with the link”) or a direct .mp4 / .webm file.</p>}
          {kind === "image" && (
            <label className="block text-sm font-medium text-slate-700">
              Description (alt text)
              <input value={alt} onChange={(e) => setAlt(e.target.value)} maxLength={150} className={`${input} mt-1.5 font-normal`} />
            </label>
          )}
          {kind === "link" && (
            <label className="block text-sm font-medium text-slate-700">
              Text to show
              <input value={text} onChange={(e) => setText(e.target.value)} maxLength={200} placeholder="Leave empty to show the address" className={`${input} mt-1.5 font-normal`} />
            </label>
          )}
        </div>
      )}
    </Modal>
  );
}
