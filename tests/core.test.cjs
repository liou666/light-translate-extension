const test = require("node:test");
const assert = require("node:assert/strict");
const Core = require("../content/core.js");

test("normalizeLanguage folds common Chinese locale variants", () => {
  assert.equal(Core.normalizeLanguage("zh-CN"), "zh-Hans");
  assert.equal(Core.normalizeLanguage("zh_Hant"), "zh-Hant");
  assert.equal(Core.normalizeLanguage("ZH-TW"), "zh-Hant");
  assert.equal(Core.normalizeLanguage("en-US"), "en");
});

test("normalizeText removes noisy whitespace without flattening paragraphs", () => {
  assert.equal(Core.normalizeText("  Hello\t world\n\n\nNext  line "), "Hello world\n\nNext line");
});

test("shouldTranslateText rejects URLs and symbol-heavy fragments", () => {
  assert.equal(Core.shouldTranslateText("https://example.com/article"), false);
  assert.equal(Core.shouldTranslateText("--- 1234 ----"), false);
  assert.equal(Core.shouldTranslateText("A useful paragraph worth translating."), true);
  assert.equal(Core.shouldTranslateText("这是一个需要翻译的自然段落。"), true);
});

test("isProbablyTargetLanguage avoids retranslating Chinese, Japanese, and Korean blocks", () => {
  assert.equal(Core.isProbablyTargetLanguage("这是已经翻译好的中文内容。", "zh-Hans"), true);
  assert.equal(Core.isProbablyTargetLanguage("A paragraph that still needs translation.", "zh-Hans"), false);
  assert.equal(Core.isProbablyTargetLanguage("これは日本語の文章です。", "ja"), true);
  assert.equal(Core.isProbablyTargetLanguage("이미 번역된 한국어 문장입니다.", "ko"), true);
});

test("isReliablyTargetLanguage only skips high-confidence target-language blocks", async () => {
  const detect = (language, percentage) => async () => ({ languages: [{ language, percentage }] });

  assert.equal(await Core.isReliablyTargetLanguage("纯中文内容", "zh-Hans", detect("zh-CN", 96)), true);
  assert.equal(await Core.isReliablyTargetLanguage("English content", "zh-Hans", detect("en", 99)), false);
  assert.equal(await Core.isReliablyTargetLanguage(
    "中文内容 mixed with English",
    "zh-Hans",
    detect("zh-CN", 80),
  ), false);
  assert.equal(await Core.isReliablyTargetLanguage("unknown", "en", detect("en", undefined)), false);
  assert.equal(await Core.isReliablyTargetLanguage("繁體中文", "zh-Hant", detect("zh-TW", 93)), true);
});

test("isReliablyTargetLanguage keeps unknown blocks when detection is unavailable", async () => {
  const mixed = "这是一个中文页面中的说明文字，其中包含足够多的中文内容来描述当前功能。This English text needs translation.";
  assert.equal(Core.isProbablyTargetLanguage(mixed, "zh-Hans"), true);
  assert.equal(await Core.isReliablyTargetLanguage("这是中文内容", "zh-Hans"), false);
  assert.equal(await Core.isReliablyTargetLanguage(mixed, "zh-Hans", async () => {
    throw new Error("unavailable");
  }), false);
});

test("splitIntoBatches respects item and character limits", () => {
  const items = [
    { id: "1", text: "a".repeat(6) },
    { id: "2", text: "b".repeat(6) },
    { id: "3", text: "c".repeat(4) },
  ];
  const batches = Core.splitIntoBatches(items, { maxItems: 2, maxChars: 10 });
  assert.deepEqual(batches.map((batch) => batch.map((item) => item.id)), [["1"], ["2", "3"]]);
});

test("mapWithConcurrency preserves order and caps active workers", async () => {
  let active = 0;
  let peak = 0;
  const results = await Core.mapWithConcurrency([1, 2, 3, 4, 5], 2, async (value) => {
    active += 1;
    peak = Math.max(peak, active);
    await new Promise((resolve) => setTimeout(resolve, value % 2 ? 8 : 2));
    active -= 1;
    return value * 10;
  });

  assert.deepEqual(results, [10, 20, 30, 40, 50]);
  assert.equal(peak, 2);
});

test("viewportPriority puts visible content before content below the fold", () => {
  const visible = Core.viewportPriority({ top: 120, bottom: 180 }, 800);
  const below = Core.viewportPriority({ top: 1100, bottom: 1160 }, 800);
  assert.ok(visible < below);
});

test("isNearViewport includes a prefetch margin without treating distant content as visible", () => {
  assert.equal(Core.isNearViewport({ top: 120, bottom: 180 }, 800, 600), true);
  assert.equal(Core.isNearViewport({ top: 1300, bottom: 1380 }, 800, 600), true);
  assert.equal(Core.isNearViewport({ top: 1500, bottom: 1580 }, 800, 600), false);
  assert.equal(Core.isNearViewport({ top: -650, bottom: -610 }, 800, 600), false);
});

test("manga page detection requires a long image or multiple large portrait images", () => {
  const page = (naturalHeight, overrides = {}) => ({
    renderedWidth: 720,
    renderedHeight: 980,
    naturalWidth: 1200,
    naturalHeight,
    viewportWidth: 1440,
    ...overrides,
  });
  assert.equal(Core.isMangaImageCandidate(page(1800)), true);
  assert.equal(Core.isMangaImageCandidate(page(500, { renderedWidth: 80, renderedHeight: 80 })), false);
  assert.equal(Core.shouldOfferMangaTranslation([page(3000)]), true);
  assert.equal(Core.shouldOfferMangaTranslation([page(1800)]), false);
  assert.equal(Core.shouldOfferMangaTranslation([page(1800), page(1700)]), true);
});

test("stableHash is deterministic and changes with text", () => {
  assert.equal(Core.stableHash("same"), Core.stableHash("same"));
  assert.notEqual(Core.stableHash("same"), Core.stableHash("different"));
});
