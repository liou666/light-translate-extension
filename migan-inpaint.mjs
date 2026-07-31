const MIGAN_RUNTIME_PATH = "extension-runtime/migan-runtime.js";

let runtimePromise = null;

export async function inpaintWithMigan(pixels, width, height, mask, signal) {
  if (!globalThis.navigator?.gpu || !mask?.some(Boolean)) return null;
  throwIfAborted(signal);
  const runtime = await loadMiganRuntime();
  throwIfAborted(signal);
  return runtime.inpaintWithMigan(pixels, width, height, mask, signal);
}

function loadMiganRuntime() {
  if (!runtimePromise) {
    runtimePromise = Promise.resolve()
      .then(() => {
        if (!globalThis.LightTranslateMiganRuntime) {
          if (typeof globalThis.importScripts !== "function") {
            throw new Error("MI-GAN runtime requires a classic extension service worker.");
          }
          globalThis.importScripts(chrome.runtime.getURL(MIGAN_RUNTIME_PATH));
        }
        const runtime = globalThis.LightTranslateMiganRuntime;
        if (typeof runtime?.inpaintWithMigan !== "function") {
          throw new Error("MI-GAN runtime did not expose inpaintWithMigan.");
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

function throwIfAborted(signal) {
  if (!signal?.aborted) return;
  throw signal.reason || new DOMException("Canceled", "AbortError");
}
