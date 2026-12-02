import { Fragment } from "react";

/**
 * Safe mini-Markdown renderer (no HTML injection): **bold**, *italic*, `code`,
 * ```code blocks```, "- " bullet lists, "1. " numbered lists, line breaks.
 * Works in server and client components.
 */
export function RichText({ text, className }: { text: string; className?: string }) {
  const blocks: React.ReactNode[] = [];
  const parts = (text ?? "").replace(/\r/g, "").split(/```/);
  parts.forEach((part, i) => {
    if (i % 2 === 1) {
      const code = part.replace(/^[a-zA-Z0-9+#-]*\n/, "");
      blocks.push(
        <pre key={`c${i}`} className="my-2 overflow-x-auto rounded-lg bg-ink px-4 py-3 font-mono text-[13px] leading-relaxed text-brand-100">
          <code>{code.replace(/\n$/, "")}</code>
        </pre>,
      );
      return;
    }
    const lines = part.split("\n");
    let list = null as { ordered: boolean; items: string[] } | null;
    let para: string[] = [];
    const flushPara = () => {
      if (para.length) {
        blocks.push(
          <p key={`p${blocks.length}`} className="my-1 whitespace-pre-wrap">
            {para.map((l, k) => (
              <Fragment key={k}>
                {k > 0 && <br />}
                {inline(l)}
              </Fragment>
            ))}
          </p>,
        );
        para = [];
      }
    };
    const flushList = () => {
      if (list) {
        const L = list.ordered ? "ol" : "ul";
        blocks.push(
          <L key={`l${blocks.length}`} className={list.ordered ? "my-1 list-decimal pl-6" : "my-1 list-disc pl-6"}>
            {list.items.map((it, k) => <li key={k}>{inline(it)}</li>)}
          </L>,
        );
        list = null;
      }
    };
    for (const line of lines) {
      const ul = line.match(/^\s*[-*•]\s+(.*)$/);
      const ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
      if (ul || ol) {
        flushPara();
        const ordered = !!ol;
        if (!list || list.ordered !== ordered) {
          flushList();
          list = { ordered, items: [] };
        }
        list.items.push((ul ?? ol)![1]);
      } else if (line.trim() === "") {
        flushList();
        flushPara();
      } else {
        flushList();
        para.push(line);
      }
    }
    flushList();
    flushPara();
  });
  return <div className={className}>{blocks}</div>;
}

function inline(s: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*\s][^*]*\*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("`")) out.push(<code key={k++} className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.9em] text-slate-800">{t.slice(1, -1)}</code>);
    else if (t.startsWith("**")) out.push(<strong key={k++}>{t.slice(2, -2)}</strong>);
    else out.push(<em key={k++}>{t.slice(1, -1)}</em>);
    last = m.index + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

/** Plain text (for PDFs / one-line previews). */
export function stripMarkdown(s: string) {
  return (s ?? "").replace(/```[a-zA-Z0-9+#-]*\n?/g, "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/\*([^*]+)\*/g, "$1");
}
