const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");

const root = join(__dirname, "..");
const core = require(join(root, "content", "youtube-timedtext-core.js"));
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));

test("parses YouTube JSON3 events into a sorted cue timeline", () => {
  const cues = core.parseJson3({ events: [
    { tStartMs: 1200, dDurationMs: 800, segs: [{ utf8: "world" }] },
    { tStartMs: 0, dDurationMs: 1000, segs: [{ utf8: "Hello" }, { utf8: "!" }] },
    { tStartMs: 999, dDurationMs: 1 },
  ] });
  assert.deepEqual(cues, [
    { startMs: 0, durationMs: 1000, endMs: 1000, text: "Hello!" },
    { startMs: 1200, durationMs: 800, endMs: 2000, text: "world" },
  ]);
});

test("builds translated JSON3 URLs without dropping signed track parameters", () => {
  const url = core.buildTlangUrl("https://www.youtube.com/api/timedtext?v=abc&lang=en&sig=xyz", "zh-Hans");
  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get("v"), "abc");
  assert.equal(parsed.searchParams.get("sig"), "xyz");
  assert.equal(parsed.searchParams.get("fmt"), "json3");
  assert.equal(parsed.searchParams.get("tlang"), "zh-Hans");
});

test("merges adjacent cues and finds the active cue", () => {
  const cues = core.mergeCues([
    { startMs: 0, endMs: 500, durationMs: 500, text: "one" },
    { startMs: 550, endMs: 1000, durationMs: 450, text: "two" },
    { startMs: 1600, endMs: 2000, durationMs: 400, text: "three" },
  ]);
  assert.equal(cues.length, 2);
  assert.equal(cues[0].text, "one two");
  assert.equal(core.cueAt(cues, 800)?.text, "one two");
  assert.equal(core.cueAt(cues, 1200), null);
});

test("selects the smallest directly downloadable YouTube audio format", () => {
  const selected = core.selectAudioSource([
    {
      itag: 251,
      mimeType: "audio/webm; codecs=\"opus\"",
      bitrate: 128000,
      contentLength: "12000000",
      approxDurationMs: "60000",
      url: "https://rr1.googlevideo.com/high",
    },
    {
      itag: 249,
      mimeType: "audio/webm; codecs=\"opus\"",
      bitrate: 50000,
      contentLength: "5000000",
      approxDurationMs: "60000",
      url: "https://rr1.googlevideo.com/low",
    },
    {
      itag: 140,
      mimeType: "audio/mp4",
      bitrate: 48000,
      signatureCipher: "url=missing-direct-url",
    },
    {
      itag: 18,
      mimeType: "video/mp4",
      contentLength: "1000",
      url: "https://rr1.googlevideo.com/video",
    },
  ]);
  assert.deepEqual(selected, {
    itag: 249,
    mimeType: "audio/webm",
    bitrate: 50000,
    contentLength: 5000000,
    durationMs: 60000,
    url: "https://rr1.googlevideo.com/low",
  });
});

test("installs the timedtext hook in MAIN world at document_start", () => {
  const entry = manifest.content_scripts.find((item) => item.js.includes("content/youtube-timedtext-main.js"));
  assert.equal(entry.world, "MAIN");
  assert.equal(entry.run_at, "document_start");
  assert.ok(entry.js.indexOf("content/youtube-timedtext-core.js") < entry.js.indexOf("content/youtube-timedtext-main.js"));
  assert.ok(manifest.content_scripts.some((item) => item.js.includes("content/youtube-timedtext.js")));
});
