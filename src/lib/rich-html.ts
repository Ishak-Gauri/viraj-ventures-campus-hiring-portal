// Rich text for drive descriptions: a strict allow-list HTML sanitizer, a plain-text version,
// and video embeds. Pure functions (no DOM, no server imports): used by the editor in the
// browser, by the server action before saving, and by the pages before showing the HTML.
import { MEDIA_URL } from "./media";

/** Tags kept as they are. Everything else is removed (its text stays, unless listed in DROP_WITH_CONTENT). */
const TAGS = new Set([
  "p", "br", "div", "span", "h2", "h3", "h4", "strong", "b", "em", "i", "u", "s", "mark", "small", "sub", "sup",
  "ul", "ol", "li", "blockquote", "a", "hr", "code", "pre", "img", "iframe", "video", "source", "figure", "figcaption",
  "table", "thead", "tbody", "tr", "th", "td",
]);
const VOID = new Set(["br", "hr", "img", "source"]);
/** Removed together with everything inside them. */
const DROP_WITH_CONTENT = new Set(["script", "style", "noscript", "template", "textarea", "title", "head", "object", "embed", "svg", "math", "form", "select", "button"]);
const ATTRS: Record<string, string[]> = {
  a: ["href", "title"],
  img: ["src", "alt", "width", "height", "title"],
  iframe: ["src", "width", "height", "title"],
  video: ["src", "width", "height", "poster"],
  source: ["src", "type"],
  td: ["colspan", "rowspan"],
  th: ["colspan", "rowspan"],
  ol: ["start"],
};
const URL_ATTRS = new Set(["href", "src", "poster"]);
/** Only these sites may be shown in an iframe (video players). */
const IFRAME_HOSTS = [
  /^https:\/\/(www\.)?youtube\.com\/embed\/[\w-]+/,
  /^https:\/\/(www\.)?youtube-nocookie\.com\/embed\/[\w-]+/,
  /^https:\/\/player\.vimeo\.com\/video\/\d+/,
  /^https:\/\/(www\.)?loom\.com\/embed\/[\w-]+/,
  /^https:\/\/drive\.google\.com\/file\/d\/[\w-]+\/preview/,
];

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", colon: ":", tab: "\t", newline: "\n" };

/** Turn &#106; &#x6A; &colon; … into characters (to check URLs safely). */
export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);?/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** A URL is kept only when it starts with an allowed scheme (checked after decoding and removing spaces). */
function safeUrl(raw: string, attr: string, tag: string): string | null {
  const v = decodeEntities(raw).trim();
  const probe = v.replace(/[\s\u0000-\u001f]/g, "").toLowerCase();
  if (tag === "iframe") return IFRAME_HOSTS.some((r) => r.test(v)) ? v : null;
  if (attr === "href") return /^(https?:|mailto:|tel:|#|\/(?!\/))/.test(probe) ? v : null;
  if (MEDIA_URL.test(v)) return v; // our own uploaded images / videos
  return /^https:/.test(probe) || /^http:/.test(probe) ? v : null; // src / poster: web addresses only
}

/**
 * Keep only safe HTML: allowed tags and attributes, web/mail links, video players from known sites.
 * No scripts, styles, event handlers (onclick …) or javascript: links survive.
 */
export function sanitizeHtml(input: string): string {
  const html = String(input ?? "").slice(0, 60_000);
  const out: string[] = [];
  const token = /<!--[\s\S]*?-->|<\/?([a-zA-Z][a-zA-Z0-9-]*)\b((?:[^>"']|"[^"]*"|'[^']*')*)>|[^<]+|</g;
  let m: RegExpExecArray | null;
  let skipUntil: string | null = null;
  while ((m = token.exec(html))) {
    const whole = m[0];
    const name = m[1]?.toLowerCase();
    if (skipUntil) {
      if (name === skipUntil && whole.startsWith("</")) skipUntil = null;
      continue;
    }
    if (whole.startsWith("<!--")) continue;
    if (!name) {
      out.push(whole === "<" ? "&lt;" : whole);
      continue;
    }
    const closing = whole.startsWith("</");
    if (DROP_WITH_CONTENT.has(name)) {
      if (!closing && !/\/>$/.test(whole)) skipUntil = name;
      continue;
    }
    if (!TAGS.has(name)) continue;
    if (closing) {
      if (!VOID.has(name)) out.push(`</${name}>`);
      continue;
    }
    const allowed = ATTRS[name] ?? [];
    const kept: string[] = [];
    const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
    let a: RegExpExecArray | null;
    let hasSrc = false;
    while ((a = attrRe.exec(m[2] ?? ""))) {
      const key = a[1].toLowerCase();
      if (!allowed.includes(key)) continue;
      const raw = a[2] ?? a[3] ?? a[4] ?? "";
      if (URL_ATTRS.has(key)) {
        const url = safeUrl(raw, key, name);
        if (!url) continue;
        if (key === "src") hasSrc = true;
        kept.push(`${key}="${escAttr(url)}"`);
      } else if (key === "width" || key === "height" || key === "colspan" || key === "rowspan" || key === "start") {
        const n = decodeEntities(raw).trim();
        if (/^\d{1,4}%?$/.test(n)) kept.push(`${key}="${n}"`);
      } else {
        kept.push(`${key}="${escAttr(decodeEntities(raw).slice(0, 300))}"`);
      }
    }
    if ((name === "iframe" || name === "img") && !hasSrc) {
      if (name === "iframe") skipUntil = "iframe";
      continue;
    }
    if (name === "a") kept.push('target="_blank"', 'rel="noopener noreferrer nofollow"');
    if (name === "iframe")
      kept.push(
        'loading="lazy"',
        "allowfullscreen",
        'allow="autoplay; encrypted-media; picture-in-picture; fullscreen"',
        'sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"',
        'referrerpolicy="strict-origin-when-cross-origin"',
      );
    if (name === "video") kept.push("controls", 'preload="metadata"');
    if (name === "img") kept.push('loading="lazy"');
    out.push(`<${name}${kept.length ? " " + kept.join(" ") : ""}>`);
  }
  return out.join("").trim();
}

/** True when the text was written with the rich editor (has HTML tags), false for old plain text. */
export function looksLikeHtml(s: string | null | undefined): boolean {
  return !!s && /<(p|br|div|h[2-4]|ul|ol|li|strong|b|em|i|u|a|blockquote|iframe|video|img|table|pre|code|span|hr)\b/i.test(s);
}

/** Plain text of rich HTML (for lists, e-mails and previews). */
export function htmlToText(s: string | null | undefined): string {
  if (!s) return "";
  if (!looksLikeHtml(s)) return s.trim();
  return decodeEntities(
    s
      .replace(/<(script|style)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<(br|\/p|\/div|\/h[2-4]|\/li|\/blockquote|\/tr|hr)[^>]*>/gi, "\n")
      .replace(/<li[^>]*>/gi, "• ")
      .replace(/<[^>]+>/g, ""),
  )
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
}

/** Embed HTML for a video link: YouTube, Vimeo, Loom, Google Drive or a direct .mp4 / .webm file. Null if not supported. */
export function videoEmbed(url: string): string | null {
  const u = url.trim();
  const yt = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/)|youtu\.be\/)([\w-]{6,})/);
  const frame = (src: string) => `<iframe src="${escAttr(src)}" width="640" height="360" title="Video"></iframe>`;
  if (yt) return frame(`https://www.youtube-nocookie.com/embed/${yt[1]}`);
  const vimeo = u.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vimeo) return frame(`https://player.vimeo.com/video/${vimeo[1]}`);
  const loom = u.match(/loom\.com\/(?:share|embed)\/([\w-]+)/);
  if (loom) return frame(`https://www.loom.com/embed/${loom[1]}`);
  const gd = u.match(/drive\.google\.com\/file\/d\/([\w-]+)/);
  if (gd) return frame(`https://drive.google.com/file/d/${gd[1]}/preview`);
  if (/^https?:\/\/\S+\.(mp4|webm|ogg)(\?\S*)?$/i.test(u)) return `<video src="${escAttr(u)}" width="640"></video>`;
  return null;
}
