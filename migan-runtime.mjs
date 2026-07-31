// This runtime is bundled separately and loaded only when model-based repair is needed.
import * as ort from "onnxruntime-web/webgpu";

const MODEL_URL = "https://huggingface.co/andraniksargsyan/migan/resolve/main/migan_pipeline_v2.onnx?download=true";
const MODEL_SHA256 = "6f1f3530a1a2324b19752018ce756088b07973cda8d7d890034ace5c8a48c40b";
const MODEL_CACHE = "light-translate-models-v1";

let sessionPromise = null;
let runtimeConfigured = false;

export async function inpaintWithMigan(pixels, width, height, mask, signal) {
  if (!globalThis.navigator?.gpu || !mask?.some(Boolean)) return null;
  throwIfAborted(signal);
  const session = await getSession();
  throwIfAborted(signal);
  if (!session || session.inputNames.length !== 2 || session.outputNames.length !== 1) return null;
  const imageInputName = session.inputNames.find((name) => name === "image");
  const maskInputName = session.inputNames.find((name) => name === "mask");
  if (!imageInputName || !maskInputName) return null;

  const source = pixels instanceof Uint8ClampedArray
    ? pixels
    : new Uint8ClampedArray(pixels || []);
  if (
    source.length !== width * height * 4
    || mask.length !== width * height
    || width < 1
    || height < 1
  ) return null;

  const input = buildMiganInput(source, width, height, mask);
  const feeds = {
    [imageInputName]: new ort.Tensor(
      "uint8",
      input.image,
      [1, 3, height, width],
    ),
    [maskInputName]: new ort.Tensor(
      "uint8",
      input.mask,
      [1, 1, height, width],
    ),
  };
  const result = await session.run(feeds);
  throwIfAborted(signal);
  const output = result[session.outputNames[0]];
  if (!output || output.dims.length !== 4 || output.dims[1] !== 3) return null;
  return compositeMiganOutput(source, width, height, mask, output);
}

async function getSession() {
  if (!sessionPromise) {
    sessionPromise = createSession().catch((error) => {
      sessionPromise = null;
      console.warn("MI-GAN unavailable:", error);
      return null;
    });
  }
  return sessionPromise;
}

async function createSession() {
  configureRuntime();
  const model = await loadModel();
  return ort.InferenceSession.create(model, {
    executionProviders: ["webgpu"],
    graphOptimizationLevel: "all",
  });
}

function configureRuntime() {
  if (runtimeConfigured) return;
  runtimeConfigured = true;
  ort.env.logLevel = "warning";
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.proxy = false;
  if (globalThis.chrome?.runtime?.getURL) {
    ort.env.wasm.wasmPaths = chrome.runtime.getURL("extension-runtime/");
  }
}

async function loadModel() {
  const cache = typeof caches === "undefined" ? null : await caches.open(MODEL_CACHE);
  const cached = cache ? await cache.match(MODEL_URL) : null;
  if (cached) {
    const bytes = await cached.arrayBuffer();
    if (await sha256(bytes) === MODEL_SHA256) return bytes;
    await cache.delete(MODEL_URL);
  }

  const response = await fetch(MODEL_URL, { cache: "no-store", credentials: "omit" });
  if (!response.ok) throw new Error(`MI-GAN model download failed (${response.status})`);
  const bytes = await response.arrayBuffer();
  if (await sha256(bytes) !== MODEL_SHA256) {
    throw new Error("MI-GAN model checksum mismatch");
  }
  if (cache) {
    await cache.put(MODEL_URL, new Response(bytes, {
      headers: {
        "Content-Type": "application/octet-stream",
        "Content-Length": String(bytes.byteLength),
      },
    }));
  }
  return bytes;
}

async function sha256(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

function buildMiganInput(source, width, height, mask) {
  const plane = width * height;
  const image = new Uint8Array(plane * 3);
  const modelMask = new Uint8Array(plane);
  for (let index = 0; index < plane; index += 1) {
    modelMask[index] = mask[index] ? 0 : 255;
    image[index] = source[index * 4];
    image[plane + index] = source[index * 4 + 1];
    image[plane * 2 + index] = source[index * 4 + 2];
  }
  return { image, mask: modelMask };
}

function compositeMiganOutput(source, width, height, mask, tensor) {
  const output = new Uint8ClampedArray(source);
  const tensorHeight = Number(tensor.dims[2]);
  const tensorWidth = Number(tensor.dims[3]);
  const plane = tensorWidth * tensorHeight;
  const values = tensor.data;
  const isUint8 = tensor.type === "uint8";
  const preserveGrayscale = isNearlyGrayscale(source, mask);
  let scale = 255;
  let bias = 0;
  if (!isUint8) {
    let minimum = Number.POSITIVE_INFINITY;
    for (let index = 0; index < values.length; index += 1) {
      if (values[index] < minimum) minimum = values[index];
    }
    if (minimum < -0.01) {
      scale = 127.5;
      bias = 127.5;
    }
  }

  for (let y = 0; y < height; y += 1) {
    const tensorY = clamp(
      Math.round(((y + 0.5) / height) * tensorHeight - 0.5),
      0,
      tensorHeight - 1,
    );
    for (let x = 0; x < width; x += 1) {
      const sourceIndex = y * width + x;
      if (!mask[sourceIndex]) continue;
      const tensorX = clamp(
        Math.round(((x + 0.5) / width) * tensorWidth - 0.5),
        0,
        tensorWidth - 1,
      );
      const tensorIndex = tensorY * tensorWidth + tensorX;
      for (let channel = 0; channel < 3; channel += 1) {
        const raw = values[channel * plane + tensorIndex];
        output[sourceIndex * 4 + channel] = isUint8
          ? raw
          : clamp(Math.round(raw * scale + bias), 0, 255);
      }
      if (preserveGrayscale) {
        const pixelIndex = sourceIndex * 4;
        const luminance = Math.round(
          output[pixelIndex] * 0.2126
          + output[pixelIndex + 1] * 0.7152
          + output[pixelIndex + 2] * 0.0722,
        );
        output[pixelIndex] = luminance;
        output[pixelIndex + 1] = luminance;
        output[pixelIndex + 2] = luminance;
      }
    }
  }
  return output;
}

function isNearlyGrayscale(source, mask) {
  const pixels = mask.length;
  const step = Math.max(1, Math.ceil(pixels / 1200));
  let sampled = 0;
  let chromatic = 0;
  for (let index = 0; index < pixels; index += step) {
    if (mask[index]) continue;
    const pixelIndex = index * 4;
    const red = source[pixelIndex];
    const green = source[pixelIndex + 1];
    const blue = source[pixelIndex + 2];
    if (Math.max(red, green, blue) - Math.min(red, green, blue) > 8) chromatic += 1;
    sampled += 1;
  }
  return sampled > 0 && chromatic / sampled <= 0.03;
}

function clamp(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, value));
}

function throwIfAborted(signal) {
  if (!signal?.aborted) return;
  throw signal.reason || new DOMException("Canceled", "AbortError");
}
