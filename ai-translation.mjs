const AI_RUNTIME_PATH = "extension-runtime/ai-translation-runtime.js";

let runtimePromise = null;

export {
  AI_PROVIDER_CONFIG,
  buildAiImageTranslationPrompt,
  buildAiTranslationPrompt,
  getAiModelDetails,
  listAiCatalog,
} from "./ai-translation-core.mjs";

export async function translateWithPi(options) {
  const runtime = await loadAiRuntime();
  return runtime.translateWithPi(options);
}

export async function translateImageWithPi(options) {
  const runtime = await loadAiRuntime();
  return runtime.translateImageWithPi(options);
}

function loadAiRuntime() {
  if (!runtimePromise) {
    runtimePromise = Promise.resolve()
      .then(() => {
        if (!globalThis.LightTranslateAiRuntime) {
          if (typeof globalThis.importScripts !== "function") {
            throw new Error("AI provider runtime requires a classic extension service worker.");
          }
          globalThis.importScripts(chrome.runtime.getURL(AI_RUNTIME_PATH));
        }
        const runtime = globalThis.LightTranslateAiRuntime;
        if (
          typeof runtime?.translateWithPi !== "function"
          || typeof runtime?.translateImageWithPi !== "function"
        ) {
          throw new Error("AI provider runtime did not expose its translation functions.");
        }
        return runtime;
      })
      .catch((error) => {
        runtimePromise = null;
        throw error;
      });
  }
  return runtimePromise;
}
