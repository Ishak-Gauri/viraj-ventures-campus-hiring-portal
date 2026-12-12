import { test } from "node:test";
import assert from "node:assert/strict";
import { htmlToText, looksLikeHtml, sanitizeHtml, videoEmbed } from "../rich-html";

test("rich html: keeps formatting", () => {
  const html = '<h2>About</h2><p><strong>Bold</strong> and <em>italic</em> <u>u</u></p><ul><li>One</li></ul><a href="https://x.com/a?b=1&amp;c=2">link</a>';
  const out = sanitizeHtml(html);
  assert.match(out, /<h2>About<\/h2>/);
  assert.match(out, /<strong>Bold<\/strong>/);
  assert.match(out, /<li>One<\/li>/);
  assert.match(out, /href="https:\/\/x\.com\/a\?b=1&amp;c=2"/);
  assert.match(out, /rel="noopener noreferrer nofollow"/);
});

test("rich html: removes scripts, handlers and javascript: links", () => {
  const bad = [
    '<script>alert(1)</script>',
    '<img src=x onerror=alert(1)>',
    '<a href="javascript:alert(1)">x</a>',
    '<a href="jav&#x09;ascript:alert(1)">x</a>',
    '<a href="&#106;avascript:alert(1)">x</a>',
    '<a href=" JAVASCRIPT:alert(1)">x</a>',
    '<a href="data:text/html;base64,PHNjcmlwdD4=">x</a>',
    '<iframe src="https://evil.com/x"></iframe>',
    '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
    '<div style="background:url(javascript:alert(1))" onclick="x()">t</div>',
    '<svg onload=alert(1)><circle/></svg>',
    '<p title="x" onmouseover="alert(1)">a</p>',
    '<a href="//evil.com">x</a>',
    '<img src="javascript:alert(1)">',
    '<scr<script>ipt>alert(1)</script>',
    '<video poster="javascript:alert(1)" src="https://a.com/v.mp4"></video>',
    "<a href='https://ok.com' onclick='alert(1)'>ok</a>",
    '<p a="1"onclick="alert(1)">b</p>',
  ];
  for (const b of bad) {
    const out = sanitizeHtml(b);
    assert.doesNotMatch(out, /<script|onerror|onclick|onload|onmouseover|javascript:|srcdoc|style=|evil\.com|data:text/i, `${b} -> ${out}`);
  }
});

test("rich html: video players from known sites only", () => {
  assert.match(videoEmbed("https://www.youtube.com/watch?v=dQw4w9WgXcQ") ?? "", /youtube-nocookie\.com\/embed\/dQw4w9WgXcQ/);
  assert.match(videoEmbed("https://youtu.be/dQw4w9WgXcQ") ?? "", /embed\/dQw4w9WgXcQ/);
  assert.match(videoEmbed("https://vimeo.com/123456") ?? "", /player\.vimeo\.com\/video\/123456/);
  assert.match(videoEmbed("https://cdn.example.com/intro.mp4") ?? "", /<video/);
  assert.equal(videoEmbed("https://evil.com/page"), null);
  const kept = sanitizeHtml(videoEmbed("https://youtu.be/dQw4w9WgXcQ")!);
  assert.match(kept, /<iframe src="https:\/\/www\.youtube-nocookie\.com\/embed\/dQw4w9WgXcQ"/);
  assert.match(kept, /sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"/);
});

test("rich html: plain text and detection", () => {
  assert.equal(looksLikeHtml("Just text\nwith lines"), false);
  assert.equal(looksLikeHtml("<p>Hi</p>"), true);
  assert.equal(htmlToText("<h2>Title</h2><p>One &amp; two</p><ul><li>A</li><li>B</li></ul>"), "Title\nOne & two\n• A\n• B");
  assert.equal(htmlToText("Old plain text"), "Old plain text");
});
