import { test } from "node:test";
import assert from "node:assert/strict";
import { MEDIA_NAME, parseRange, sniffMedia } from "../media";
import { sanitizeHtml } from "../rich-html";

const bytes = (...a: (number | string)[]) => new Uint8Array(a.flatMap((x) => (typeof x === "string" ? [...x].map((c) => c.charCodeAt(0)) : [x])));

test("file type comes from the bytes, not the name", () => {
  assert.equal(sniffMedia(bytes(0x89, "PNG", 0x0d, 0x0a, 0x1a, 0x0a))?.ext, "png");
  assert.equal(sniffMedia(bytes(0xff, 0xd8, 0xff, 0xe0))?.ext, "jpg");
  assert.equal(sniffMedia(bytes("GIF89a"))?.ext, "gif");
  assert.equal(sniffMedia(bytes("RIFF", 0, 0, 0, 0, "WEBP"))?.ext, "webp");
  assert.equal(sniffMedia(bytes(0, 0, 0, 0x20, "ftypisom"))?.kind, "video");
  assert.equal(sniffMedia(bytes(0x1a, 0x45, 0xdf, 0xa3))?.ext, "webm");
  assert.equal(sniffMedia(bytes("<svg onload=alert(1)>")), null);
  assert.equal(sniffMedia(bytes("<html>")), null);
});

test("only random hex names with a known extension are served", () => {
  assert.ok(MEDIA_NAME.test("0123456789abcdef0123456789abcdef.png"));
  assert.ok(!MEDIA_NAME.test("../../etc/passwd"));
  assert.ok(!MEDIA_NAME.test("0123456789abcdef0123456789abcdef.svg"));
  assert.ok(!MEDIA_NAME.test("0123456789abcdef0123456789abcdef.png/../x"));
});

test("range requests for video seeking", () => {
  assert.equal(parseRange(null, 100), null);
  assert.deepEqual(parseRange("bytes=0-", 100), { start: 0, end: 99 });
  assert.deepEqual(parseRange("bytes=10-19", 100), { start: 10, end: 19 });
  assert.deepEqual(parseRange("bytes=-10", 100), { start: 90, end: 99 });
  assert.deepEqual(parseRange("bytes=90-500", 100), { start: 90, end: 99 });
  assert.equal(parseRange("bytes=200-", 100), "bad");
  assert.equal(parseRange("bytes=5-1", 100), "bad");
  assert.equal(parseRange("items=0-1", 100), "bad");
});

test("uploaded files are allowed in rich text, other relative sources are not", () => {
  const name = "0123456789abcdef0123456789abcdef";
  assert.match(sanitizeHtml(`<img src="/api/media/${name}.png">`), new RegExp(`src="/api/media/${name}.png"`));
  assert.match(sanitizeHtml(`<video src="/api/media/${name}.mp4"></video>`), /<video src="\/api\/media\/[a-f0-9]+\.mp4"/);
  assert.doesNotMatch(sanitizeHtml(`<img src="/api/media/../secret.png">`), /src=/);
  assert.doesNotMatch(sanitizeHtml(`<img src="/console/x.png">`), /src=/);
});
