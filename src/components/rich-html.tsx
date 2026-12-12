import { looksLikeHtml, sanitizeHtml } from "@/lib/rich-html";

/** Shows a drive description: rich HTML (cleaned again, just in case) or old plain text with line breaks. */
export function RichHtml({ value, className = "" }: { value: string | null | undefined; className?: string }) {
  if (!value) return null;
  if (!looksLikeHtml(value)) return <div className={`whitespace-pre-line ${className}`}>{value}</div>;
  return <div className={`rich-content ${className}`} dangerouslySetInnerHTML={{ __html: sanitizeHtml(value) }} />;
}
