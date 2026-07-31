const NON_CHAT_MODEL_MARKER = /(?:^|[\/_.:\-\s])(?:tts|text-to-speech|speech(?:-to-text)?|voice|audio|asr|stt|transcrib[a-z]*|whisper|embed[a-z]*|moderation|rerank[a-z]*|ocr|image(?:gen|generation)?|dall-?e|flux|stable-diffusion|sdxl|midjourney|video|sora|veo|realtime|live|guard|shield|safety|safeguard|classif[a-z]*|babbage|davinci|computer-use)(?=$|[\/_.:\-\s])/i;

export function buildProviderModelsRequest(providerId, baseUrl, apiKey) {
  const normalizedBaseUrl = normalizeProviderBaseUrl(baseUrl);
  if (!normalizedBaseUrl) throw new TypeError("Invalid provider Base URL");
  const url = new URL(normalizedBaseUrl);
  let path = url.pathname.replace(/\/+$/, "");
  if (!path.endsWith("/models")) {
    if (["mistral", "anthropic"].includes(providerId) && !path.endsWith("/v1")) path += "/v1";
    path += "/models";
  }
  url.pathname = path.replace(/\/{2,}/g, "/");
  url.search = "";
  if (providerId === "google") url.searchParams.set("key", apiKey);

  let headers;
  if (providerId === "google") {
    headers = { Accept: "application/json" };
  } else if (providerId === "anthropic") {
    headers = { Accept: "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" };
  } else {
    headers = { Accept: "application/json", Authorization: `Bearer ${apiKey}` };
  }
  return { url: url.toString(), headers };
}

export function normalizeProviderModelList(providerId, body) {
  const rawModels = providerId === "google" ? body?.models : body?.data;
  const models = new Map();
  for (const item of Array.isArray(rawModels) ? rawModels : []) {
    const model = normalizeFetchedModel(providerId, item);
    if (model.id && !models.has(model.id)) models.set(model.id, model);
  }
  return [...models.values()]
    .sort((a, b) => a.name.localeCompare(b.name))
    .slice(0, 2000);
}

export function isChatCapableProviderModel(providerId, item) {
  const rawId = String(item?.id || item?.name || "");
  if (!rawId) return false;

  if (providerId === "google" && Array.isArray(item?.supportedGenerationMethods)) {
    if (!item.supportedGenerationMethods.includes("generateContent")) return false;
  }

  if (typeof item?.capabilities?.completion_chat === "boolean" && !item.capabilities.completion_chat) {
    return false;
  }

  const outputModalities = item?.architecture?.output_modalities || item?.output_modalities;
  if (Array.isArray(outputModalities) && outputModalities.length) {
    if (!outputModalities.some((modality) => String(modality).toLowerCase() === "text")) return false;
  }

  const modality = String(item?.architecture?.modality || item?.modality || "").toLowerCase();
  if (modality.includes("->") && !modality.split("->").at(-1).includes("text")) return false;

  const name = String(item?.displayName || item?.display_name || item?.name || rawId);
  return !NON_CHAT_MODEL_MARKER.test(`${rawId} ${name}`);
}

export function normalizeProviderBaseUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol)) return "";
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
  } catch {
    return "";
  }
}

function normalizeFetchedModel(providerId, item) {
  const rawId = String(item?.id || item?.name || "");
  const id = providerId === "google" ? rawId.replace(/^models\//, "") : rawId;
  if (!isChatCapableProviderModel(providerId, item)) return { id: "", name: "", kind: "" };
  return { id, name: String(item?.displayName || item?.display_name || item?.name || id), kind: "chat" };
}
