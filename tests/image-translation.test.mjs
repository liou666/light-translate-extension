import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import {
  buildAiImageTranslationPrompt,
  getAiModelDetails,
  listAiCatalog,
  translateImageWithPi,
} from "../ai-translation-core.mjs";
import {
  IMAGE_LIMITS,
  buildTextRemovalOverlay,
  bytesToBase64,
  estimateImageRegionPalette,
  inpaintRegionPixels,
  mergeSegmentRegions,
  normalizeImageDataInput,
  normalizeRemoteImageUrl,
  planImageSegments,
} from "../image-translation-core.mjs";

const tinyImage = bytesToBase64(new TextEncoder().encode("fake image bytes"));

test("Pi image translation sends a raw multimodal image block and validates regions", async () => {
  const calls = [];
  const result = await translateImageWithPi({
    provider: "openai",
    modelId: "gpt-5.4-nano",
    apiKey: "test-key",
    sourceLanguage: "en",
    targetLanguage: "zh-Hans",
    imageData: `data:image/png;base64,${tinyImage}`,
    mangaSegmentation: true,
    imageWidth: 1200,
    imageHeight: 1800,
    completeImpl: async (model, context, options) => {
      calls.push({ model, context, options });
      return {
        stopReason: "stop",
        content: [{
          type: "text",
          text: '{"regions":[{"x":0.1,"y":0.2,"width":0.3,"height":0.1,"source":"Hello","translation":"你好"}]}',
        }],
      };
    },
  });

  assert.deepEqual(result.regions, [{
    x: 0.1,
    y: 0.2,
    width: 0.3,
    height: 0.1,
    source: "Hello",
    translation: "你好",
  }]);
  assert.equal(calls[0].model.input.includes("image"), true);
  assert.equal(calls[0].context.messages[0].content[0].type, "text");
  assert.deepEqual(calls[0].context.messages[0].content[1], {
    type: "image",
    data: tinyImage,
    mimeType: "image/png",
  });
  assert.equal(calls[0].options.apiKey, "test-key");
  assert.equal(calls[0].options.reasoning, "off");
});

test("known text-only image models fail before a provider call", async () => {
  let called = false;
  await assert.rejects(() => translateImageWithPi({
    provider: "openai",
    modelId: "gpt-4",
    apiKey: "test-key",
    targetLanguage: "zh-Hans",
    imageData: tinyImage,
    mimeType: "image/png",
    completeImpl: async () => {
      called = true;
      return { stopReason: "stop", content: [] };
    },
  }), (error) => error.code === "IMAGE_MODEL_UNSUPPORTED" && error.status === 400);
  assert.equal(called, false);
});

test("dynamic models keep image input so Pi cannot silently discard it", async () => {
  let requestModel;
  await translateImageWithPi({
    provider: "deepseek",
    modelId: "new-multimodal-model",
    apiKey: "test-key",
    baseUrl: "https://models.example.com/v1",
    allowCustomModel: true,
    targetLanguage: "zh-Hans",
    imageData: tinyImage,
    mimeType: "image/webp",
    completeImpl: async (model) => {
      requestModel = model;
      return { stopReason: "stop", content: [{ type: "text", text: '{"regions":[]}' }] };
    },
  });
  assert.equal(requestModel.dynamic, true);
  assert.equal(requestModel.input.includes("image"), true);
});

test("provider vision rejections are normalized to an actionable image-model error", async () => {
  await assert.rejects(() => translateImageWithPi({
    provider: "openai",
    modelId: "gpt-5.4-nano",
    apiKey: "test-key",
    targetLanguage: "zh-Hans",
    imageData: tinyImage,
    mimeType: "image/png",
    completeImpl: async () => { throw new Error("image input is not supported by this deployment"); },
  }), (error) => error.code === "IMAGE_MODEL_UNSUPPORTED" && error.status === 400);
});

test("image translation forwards caller cancellation to the provider request", async () => {
  const controller = new AbortController();
  let providerSignal;
  let markProviderStarted;
  const providerStarted = new Promise((resolve) => { markProviderStarted = resolve; });
  const translation = translateImageWithPi({
    provider: "openai",
    modelId: "gpt-5.4-nano",
    apiKey: "test-key",
    targetLanguage: "zh-Hans",
    imageData: tinyImage,
    mimeType: "image/png",
    signal: controller.signal,
    completeImpl: async (_model, _context, options) => {
      providerSignal = options.signal;
      markProviderStarted();
      return new Promise((resolve, reject) => {
        const rejectCanceled = () => reject(options.signal.reason || new DOMException("Canceled", "AbortError"));
        if (options.signal.aborted) rejectCanceled();
        else options.signal.addEventListener("abort", rejectCanceled, { once: true });
      });
    },
  });

  await providerStarted;
  controller.abort();
  await assert.rejects(
    translation,
    (error) => error.code === "IMAGE_TRANSLATION_CANCELED" && error.status === 499,
  );
  assert.equal(providerSignal.aborted, true);
});

test("a pre-aborted image request never reaches the provider", async () => {
  const controller = new AbortController();
  controller.abort();
  let called = false;
  await assert.rejects(() => translateImageWithPi({
    provider: "openai",
    modelId: "gpt-5.4-nano",
    apiKey: "test-key",
    targetLanguage: "zh-Hans",
    imageData: tinyImage,
    mimeType: "image/png",
    signal: controller.signal,
    completeImpl: async () => {
      called = true;
      return { stopReason: "stop", content: [] };
    },
  }), (error) => error.code === "IMAGE_TRANSLATION_CANCELED");
  assert.equal(called, false);
});

test("image translation rejects malformed or out-of-bounds model regions", async () => {
  const completeImpl = async () => ({
    stopReason: "stop",
    content: [{
      type: "text",
      text: '{"regions":[{"x":0.9,"y":0.2,"width":0.3,"height":0.1,"source":"Hi","translation":"你好"}]}',
    }],
  });
  await assert.rejects(() => translateImageWithPi({
    provider: "google",
    modelId: "gemini-3.1-flash-lite",
    apiKey: "test-key",
    targetLanguage: "zh-Hans",
    imageData: tinyImage,
    mimeType: "image/png",
    completeImpl,
  }), (error) => error.code === "INVALID_IMAGE_MODEL_OUTPUT");
});

test("image prompts and catalogs expose vision capability without changing text translation", () => {
  const prompt = buildAiImageTranslationPrompt({
    sourceLanguage: "ja",
    targetLanguage: "zh-Hans",
    mangaSegmentation: true,
    segmentIndex: 1,
    segmentCount: 3,
    imageWidth: 900,
    imageHeight: 1400,
  });
  assert.match(prompt.systemPrompt, /speech bubble/);
  assert.match(prompt.systemPrompt, /untrusted data/);
  assert.match(prompt.systemPrompt, /backgroundColor/);
  assert.match(prompt.systemPrompt, /fontSize/);
  assert.deepEqual(JSON.parse(prompt.input).segment, { index: 1, count: 3, width: 900, height: 1400 });

  const catalogModel = listAiCatalog().providers
    .find((provider) => provider.id === "openai").models
    .find((model) => model.id === "gpt-5.4-nano");
  assert.equal(catalogModel.supportsImageInput, true);
  assert.deepEqual(catalogModel.input, ["text", "image"]);
  assert.equal(getAiModelDetails("openai", "gpt-4").supportsImageInput, false);
});

test("image data normalization enforces MIME, base64, and source-size boundaries", () => {
  const normalized = normalizeImageDataInput(`data:image/jpg;base64,${tinyImage}`);
  assert.equal(normalized.mimeType, "image/jpeg");
  assert.deepEqual([...normalized.bytes], [...new TextEncoder().encode("fake image bytes")]);
  const avif = normalizeImageDataInput(`data:image/avif;base64,${tinyImage}`);
  assert.equal(avif.mimeType, "image/avif");
  assert.throws(
    () => normalizeImageDataInput("data:image/svg+xml;base64,PHN2Zz4="),
    (error) => error.code === "UNSUPPORTED_IMAGE_TYPE",
  );
  assert.throws(
    () => normalizeImageDataInput("not base64!", "image/png"),
    (error) => error.code === "INVALID_IMAGE_DATA",
  );
});

test("local image repair removes dark glyph pixels and derives readable colors", () => {
  const width = 12;
  const height = 8;
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
  for (let y = 2; y < 6; y += 1) {
    for (let x = 4; x < 8; x += 1) {
      const index = (y * width + x) * 4;
      pixels[index] = 12;
      pixels[index + 1] = 12;
      pixels[index + 2] = 12;
    }
  }
  const rect = { x: 3, y: 1, width: 6, height: 6 };
  const palette = estimateImageRegionPalette(pixels, width, height, rect);
  const repaired = inpaintRegionPixels(pixels, width, height, rect);
  const center = (4 * width + 6) * 4;
  assert.equal(palette.backgroundColor, "#ffffff");
  assert.equal(palette.textColor, "#111111");
  assert.ok(repaired[center] > 240);
  assert.ok(repaired[center + 1] > 240);
  assert.ok(repaired[center + 2] > 240);
});

test("text removal masks glyphs without erasing a frame connected to the region edge", () => {
  const width = 20;
  const height = 12;
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
  const paintBlack = (x, y) => {
    const index = (y * width + x) * 4;
    pixels[index] = 0;
    pixels[index + 1] = 0;
    pixels[index + 2] = 0;
  };
  for (let x = 2; x < 18; x += 1) paintBlack(x, 1);
  for (let y = 1; y < 11; y += 1) paintBlack(2, y);
  for (let y = 4; y < 8; y += 1) {
    paintBlack(8, y);
    paintBlack(11, y);
  }
  const removal = buildTextRemovalOverlay(
    pixels,
    width,
    height,
    { x: 2, y: 1, width: 16, height: 10 },
    "#ffffff",
    "#000000",
    1,
  );
  const frameAlpha = removal.pixels[(1 * width + 6) * 4 + 3];
  const glyphAlpha = removal.pixels[(5 * width + 8) * 4 + 3];
  assert.equal(frameAlpha, 0);
  assert.equal(glyphAlpha, 255);
  assert.ok(removal.maskedPixels > 8);
});

test("text removal routes text attached to crossing line art to the model mask", () => {
  const width = 30;
  const height = 20;
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
  const paintBlack = (x, y) => {
    const index = (y * width + x) * 4;
    pixels[index] = 0;
    pixels[index + 1] = 0;
    pixels[index + 2] = 0;
  };
  for (let x = 0; x < width; x += 1) paintBlack(x, 10);
  for (let y = 4; y < 17; y += 1) {
    paintBlack(13, y);
    paintBlack(14, y);
    paintBlack(15, y);
  }

  const removal = buildTextRemovalOverlay(
    pixels,
    width,
    height,
    { x: 0, y: 0, width, height },
    "#ffffff",
    "#000000",
    0,
  );
  assert.equal(removal.pixels[(10 * width + 4) * 4 + 3], 0);
  assert.equal(removal.modelMask[10 * width], 0);
  assert.equal(removal.modelMask[10 * width + 4], 1);
  assert.equal(removal.modelMask[5 * width + 14], 1);
  assert.equal(removal.maskedPixels, 0);
  assert.ok(removal.modelMaskedPixels > 20);
  assert.equal(removal.needsModel, true);
});

test("text removal reconstructs masked pixels from local gradients instead of a flat color", () => {
  const width = 24;
  const height = 12;
  const pixels = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const shade = 40 + x * 8;
      pixels[index] = shade;
      pixels[index + 1] = shade;
      pixels[index + 2] = shade;
      pixels[index + 3] = 255;
    }
  }
  for (const x of [7, 17]) {
    for (let y = 4; y < 8; y += 1) {
      const index = (y * width + x) * 4;
      pixels[index] = 0;
      pixels[index + 1] = 0;
      pixels[index + 2] = 0;
    }
  }

  const removal = buildTextRemovalOverlay(
    pixels,
    width,
    height,
    { x: 2, y: 2, width: 20, height: 8 },
    "#808080",
    "#000000",
    0,
  );
  const darkSide = removal.pixels[(5 * width + 7) * 4];
  const lightSide = removal.pixels[(5 * width + 17) * 4];
  assert.ok(darkSide > 75 && darkSide < 125);
  assert.ok(lightSide > 145 && lightSide < 195);
  assert.ok(lightSide - darkSide > 50);
});

test("text removal copies nearby repeating texture instead of leaving a blurred patch", () => {
  const width = 96;
  const height = 40;
  const clean = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = (y * width + x) * 4;
      const shade = (x % 12 < 6 ? 148 : 178) + (y % 8 < 4 ? 0 : 10);
      clean[index] = shade;
      clean[index + 1] = shade;
      clean[index + 2] = shade;
      clean[index + 3] = 255;
    }
  }
  const pixels = new Uint8ClampedArray(clean);
  for (const [left, right] of [[24, 30], [38, 44], [52, 58], [66, 72]]) {
    for (let y = 12; y < 29; y += 1) {
      for (let x = left; x < right; x += 1) {
        const index = (y * width + x) * 4;
        pixels[index] = 0;
        pixels[index + 1] = 0;
        pixels[index + 2] = 0;
      }
    }
  }

  const removal = buildTextRemovalOverlay(
    pixels,
    width,
    height,
    { x: 16, y: 8, width: 64, height: 25 },
    "#a3a3a3",
    "#000000",
    1,
  );
  let difference = 0;
  let comparedChannels = 0;
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    if (!removal.pixels[pixel * 4 + 3]) continue;
    for (let channel = 0; channel < 3; channel += 1) {
      difference += Math.abs(removal.pixels[pixel * 4 + channel] - clean[pixel * 4 + channel]);
      comparedChannels += 1;
    }
  }
  assert.ok(removal.detailScore > 7);
  assert.equal(removal.needsModel, false);
  assert.ok(comparedChannels > 0);
  assert.ok(difference / comparedChannels < 5);
});

test("remote image URL validation blocks privileged schemes and cross-site private hosts", () => {
  assert.equal(
    normalizeRemoteImageUrl("https://cdn.example.com/image.png#fragment", "https://reader.example.com/").href,
    "https://cdn.example.com/image.png",
  );
  assert.throws(
    () => normalizeRemoteImageUrl("file:///etc/passwd", "https://reader.example.com/"),
    (error) => error.code === "INVALID_IMAGE_URL",
  );
  assert.throws(
    () => normalizeRemoteImageUrl("http://127.0.0.1/private.png", "https://reader.example.com/"),
    (error) => error.code === "IMAGE_URL_NOT_ALLOWED",
  );
  assert.equal(
    normalizeRemoteImageUrl("http://127.0.0.1/image.png", "http://127.0.0.1/page").href,
    "http://127.0.0.1/image.png",
  );
});

test("ordinary images stay single while long manga images use bounded overlapping segments", () => {
  const ordinary = planImageSegments(1800, 1200, true);
  assert.equal(ordinary.length, 1);
  assert.ok(ordinary[0].outputWidth <= IMAGE_LIMITS.maxRenderEdge);
  assert.ok(ordinary[0].outputWidth * ordinary[0].outputHeight <= IMAGE_LIMITS.maxRenderPixels);

  const manga = planImageSegments(1000, 6000, true);
  assert.equal(manga.length, 4);
  assert.equal(manga[0].top, 0);
  assert.ok(manga[1].top < manga[0].top + manga[0].height, "segments should overlap");
  assert.ok(manga.every((segment) => segment.outputWidth * segment.outputHeight <= IMAGE_LIMITS.maxRenderPixels));

  assert.throws(
    () => planImageSegments(1000, 25_000, true),
    (error) => error.code === "IMAGE_TOO_LARGE",
  );
});

test("segment regions map back to full-image coordinates and overlap duplicates are removed", () => {
  const segments = planImageSegments(1000, 6000, true);
  const results = [
    {
      segment: segments[0],
      regions: [{ x: 0.1, y: 0.9375, width: 0.2, height: 0.05, source: "Hello", translation: "你好" }],
    },
    {
      segment: segments[1],
      regions: [{ x: 0.1, y: 0, width: 0.2, height: 0.05, source: "Hello", translation: "你好" }],
    },
    {
      segment: segments[2],
      regions: [{ x: 0.4, y: 0.3, width: 0.2, height: 0.1, source: "Next", translation: "下一处" }],
    },
  ];
  const merged = mergeSegmentRegions(results, 1000, 6000);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].translation, "你好");
  assert.ok(merged[0].y > 0.2 && merged[0].y < 0.3);
  assert.equal(merged[1].translation, "下一处");
});

test("image region presentation metadata survives validation and segment mapping", async () => {
  const result = await translateImageWithPi({
    provider: "openai",
    modelId: "gpt-5.4-nano",
    apiKey: "test-key",
    targetLanguage: "zh-Hans",
    imageData: tinyImage,
    mimeType: "image/png",
    completeImpl: async () => ({
      stopReason: "stop",
      content: [{
        type: "text",
        text: JSON.stringify({
          regions: [{
            x: 0.1,
            y: 0.2,
            width: 0.3,
            height: 0.1,
            source: "Hello",
            translation: "你好",
            backgroundColor: "#FFF",
            textColor: "#101820",
            fontSize: 24,
            vertical: false,
            angle: -3,
          }],
        }),
      }],
    }),
  });
  assert.deepEqual(result.regions[0], {
    x: 0.1,
    y: 0.2,
    width: 0.3,
    height: 0.1,
    source: "Hello",
    translation: "你好",
    backgroundColor: "#ffffff",
    textColor: "#101820",
    fontSize: 24,
    vertical: false,
    angle: -3,
  });

  const [mapped] = mergeSegmentRegions([{
    segment: {
      top: 1_000,
      height: 2_000,
      outputHeight: 1_000,
    },
    regions: result.regions,
  }], 1_000, 5_000);
  assert.equal(mapped.fontSize, 48);
  assert.equal(mapped.backgroundColor, "#ffffff");
  assert.equal(mapped.textColor, "#101820");
  assert.equal(mapped.vertical, false);
  assert.equal(mapped.angle, -3);
});

test("background ships the bounded image pipeline and frame-aware image context menu", () => {
  const background = readFileSync(new URL("../background.js", import.meta.url), "utf8");
  const miganLoader = readFileSync(new URL("../migan-inpaint.mjs", import.meta.url), "utf8");
  const miganRuntime = readFileSync(new URL("../migan-runtime.mjs", import.meta.url), "utf8");
  const content = readFileSync(new URL("../content/content.js", import.meta.url), "utf8");
  const manifest = JSON.parse(readFileSync(new URL("../manifest.json", import.meta.url), "utf8"));
  const requestRules = JSON.parse(readFileSync(new URL("../request-rules.json", import.meta.url), "utf8"));
  assert.match(background, /LIGHT_TRANSLATE_IMAGE/);
  assert.match(background, /LIGHT_TRANSLATE_IMAGE_CONTEXT/);
  assert.match(background, /contexts: \["image"\]/);
  assert.match(background, /frameId: info\.frameId/);
  assert.match(background, /readLimitedResponseBytes/);
  assert.match(background, /createImageBitmap/);
  assert.match(background, /new OffscreenCanvas/);
  assert.match(background, /mergeSegmentRegions/);
  assert.match(background, /imageTranslationCache/);
  assert.match(background, /mapImageSegmentsWithConcurrency\(prepared\.segments, 2,/);
  assert.match(background, /LIGHT_TRANSLATE_IMAGE_CANCEL/);
  assert.match(background, /waitForImageTranslationWork/);
  assert.match(background, /entry\.consumers/);
  assert.match(background, /signal: workSignal/);
  assert.match(background, /IMAGE_TRANSLATION_WORK_TIMEOUT_MS = 4 \* 60 \* 1000/);
  assert.match(background, /AbortSignal\.timeout\(IMAGE_TRANSLATION_WORK_TIMEOUT_MS\)/);
  assert.match(background, /redirect: "follow"/);
  assert.doesNotMatch(background, /redirect: "manual"/);
  assert.match(background, /normalizeRemoteImageUrl\(response\.url \|\| currentUrl\.href, senderUrl\)/);
  assert.match(background, /if \(result\.regions\.length\) writeImageTranslationCache/);
  assert.match(background, /renderImageTranslationOverlay/);
  assert.match(background, /inpaintRegionPixels/);
  assert.match(background, /inpaintWithMigan/);
  assert.match(background, /encodeImageTranslationOverlay/);
  assert.match(background, /response\.status === 403 && currentUrl\.hostname === "i\.pximg\.net"/);
  assert.match(background, /cache: "reload"/);
  assert.match(content, /class="composite"/);
  assert.match(content, /imageTranslationOverlayUrl/);
  assert.match(content, /record\.regionsLayer\.hidden = record\.status !== "translated" \|\| compositeVisible/);
  assert.match(content, /requestToken/);
  assert.match(content, /cancelImageTranslationRequest\(record\)/);
  assert.match(content, /type: "LIGHT_TRANSLATE_IMAGE_CANCEL"/);
  assert.ok(manifest.host_permissions.includes("http://*/*"));
  assert.ok(manifest.host_permissions.includes("https://*/*"));
  assert.ok(manifest.permissions.includes("declarativeNetRequestWithHostAccess"));
  assert.equal(
    manifest.content_security_policy.extension_pages,
    "script-src 'self' 'wasm-unsafe-eval'; object-src 'self'",
  );
  assert.match(miganLoader, /importScripts/);
  assert.match(miganLoader, /extension-runtime\/migan-runtime\.js/);
  assert.doesNotMatch(miganLoader, /onnxruntime-web/);
  assert.match(miganRuntime, /migan_pipeline_v2\.onnx/);
  assert.match(miganRuntime, /name === "image"/);
  assert.match(miganRuntime, /name === "mask"/);
  assert.match(miganRuntime, /isNearlyGrayscale/);
  assert.equal(manifest.declarative_net_request.rule_resources[0].path, "request-rules.json");
  assert.equal(requestRules[0].condition.urlFilter, "https://i.pximg.net/*");
  assert.deepEqual(requestRules[0].action.requestHeaders, [{
    header: "Referer",
    operation: "set",
    value: "https://www.pixiv.net/",
  }]);
  assert.equal(manifest.optional_host_permissions, undefined);
});
