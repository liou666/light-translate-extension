import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));

test("build keeps MI-GAN and ONNX out of the service worker startup bundle", {
  timeout: 120_000,
}, () => {
  execFileSync(process.execPath, [join(root, "scripts", "build.mjs")], {
    cwd: root,
    stdio: "pipe",
  });

  const extensionRoot = join(root, "dist", "轻译-extension");
  const runtimeRoot = join(extensionRoot, "extension-runtime");
  const manifest = JSON.parse(readFileSync(join(extensionRoot, "manifest.json"), "utf8"));
  const background = readFileSync(join(runtimeRoot, "background.js"), "utf8");
  const aiRuntime = readFileSync(join(runtimeRoot, "ai-translation-runtime.js"), "utf8");
  const miganRuntime = readFileSync(join(runtimeRoot, "migan-runtime.js"), "utf8");

  assert.equal(manifest.background.type, undefined);
  assert.match(background, /importScripts/);
  assert.match(background, /ai-translation-runtime\.js/);
  assert.match(background, /migan-runtime\.js/);
  assert.doesNotMatch(
    background,
    /streamSimple|x-goog-api-key/,
  );
  assert.doesNotMatch(
    background,
    /onnxruntime-web|migan_pipeline_v2\.onnx|InferenceSession/,
  );
  assert.match(
    aiRuntime,
    /anthropic-version|google-generative-ai|mistral-conversations|openai-responses|streamSimple|x-goog-api-key/,
  );
  assert.match(miganRuntime, /migan_pipeline_v2\.onnx/);
  assert.match(miganRuntime, /InferenceSession/);
  assert.ok(
    statSync(join(runtimeRoot, "background.js")).size < 500_000,
    "service worker startup bundle must stay below 500 KB",
  );
  assert.ok(statSync(join(runtimeRoot, "ort-wasm-simd-threaded.asyncify.wasm")).size > 20_000_000);
});

test("AI provider loader imports SDKs only for an actual translation request", async () => {
  const originalImportScripts = globalThis.importScripts;
  const originalChrome = globalThis.chrome;
  const importedUrls = [];

  globalThis.chrome = {
    runtime: {
      getURL: (path) => `chrome-extension://test/${path}`,
    },
  };
  globalThis.importScripts = (url) => {
    importedUrls.push(url);
    globalThis.LightTranslateAiRuntime = {
      translateWithPi: async () => ({ kind: "text" }),
      translateImageWithPi: async () => ({ kind: "image" }),
    };
  };

  try {
    const loader = await import(`../ai-translation.mjs?test=${Date.now()}`);
    assert.ok(loader.listAiCatalog().providers.length > 0);
    assert.deepEqual(importedUrls, []);

    assert.deepEqual(await loader.translateWithPi({}), { kind: "text" });
    assert.deepEqual(await loader.translateImageWithPi({}), { kind: "image" });
    assert.deepEqual(importedUrls, [
      "chrome-extension://test/extension-runtime/ai-translation-runtime.js",
    ]);
  } finally {
    delete globalThis.LightTranslateAiRuntime;
    globalThis.importScripts = originalImportScripts;
    globalThis.chrome = originalChrome;
  }
});

test("MI-GAN loader imports its runtime only for eligible repair work", async () => {
  const originalImportScripts = globalThis.importScripts;
  const originalChrome = globalThis.chrome;
  const navigatorDescriptor = Object.getOwnPropertyDescriptor(globalThis.navigator, "gpu");
  const importedUrls = [];

  Object.defineProperty(globalThis.navigator, "gpu", { configurable: true, value: {} });
  globalThis.chrome = {
    runtime: {
      getURL: (path) => `chrome-extension://test/${path}`,
    },
  };
  globalThis.importScripts = (url) => {
    importedUrls.push(url);
    globalThis.LightTranslateMiganRuntime = {
      inpaintWithMigan: async () => new Uint8ClampedArray([1, 2, 3, 4]),
    };
  };

  try {
    const loader = await import(`../migan-inpaint.mjs?test=${Date.now()}`);
    assert.equal(await loader.inpaintWithMigan([], 1, 1, [], undefined), null);
    assert.deepEqual(importedUrls, []);

    const result = await loader.inpaintWithMigan(
      new Uint8ClampedArray([0, 0, 0, 255]),
      1,
      1,
      new Uint8Array([1]),
      undefined,
    );
    assert.deepEqual(importedUrls, [
      "chrome-extension://test/extension-runtime/migan-runtime.js",
    ]);
    assert.deepEqual([...result], [1, 2, 3, 4]);
  } finally {
    delete globalThis.LightTranslateMiganRuntime;
    globalThis.importScripts = originalImportScripts;
    globalThis.chrome = originalChrome;
    if (navigatorDescriptor) {
      Object.defineProperty(globalThis.navigator, "gpu", navigatorDescriptor);
    } else {
      delete globalThis.navigator.gpu;
    }
  }
});
