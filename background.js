import "./i18n.js";
import { getAiModelDetails, listAiCatalog, translateImageWithPi, translateWithPi } from "./ai-translation.mjs";
import { buildProviderModelsRequest, isChatCapableProviderModel, normalizeProviderBaseUrl, normalizeProviderModelList } from "./ai-provider-models.mjs";
import {
  IMAGE_LIMITS,
  buildTextRemovalOverlay,
  bytesToBase64,
  createImageError,
  estimateImageRegionPalette,
  inpaintRegionPixels,
  mergeSegmentRegions,
  normalizeImageDataInput,
  normalizeImageMimeType,
  normalizeRemoteImageUrl,
  planImageSegments,
} from "./image-translation-core.mjs";
import { inpaintWithMigan } from "./migan-inpaint.mjs";
import { translateWithBing, translateWithGoogle } from "./translation-services.mjs";
import {
  YOUTUBE_AUDIO_MAX_BYTES,
  YOUTUBE_TRANSCRIPTION_PROVIDERS,
  buildYoutubeTranscriptionEndpoint,
  isAllowedYoutubeAudioUrl,
  normalizeYoutubeTranscriptionResponse,
  youtubeAudioFilename,
  youtubeTranscriptionLanguage,
} from "./youtube-transcription.mjs";

const I18n = globalThis.LightTranslateI18n;
const t = (key, variables) => I18n.t(key, variables);

const DEFAULT_SETTINGS = {
  uiLanguage: "auto",
  sourceLanguage: "auto",
  targetLanguage: "zh-Hans",
  translationService: "ai",
  aiProvider: "openai",
  aiModel: "gpt-5.4-nano",
  aiProviderSettings: {},
  aiExpert: "general",
  enabledAiExperts: [],
  contextAwareTranslation: false,
  autoTranslate: false,
  autoTranslateHosts: {},
  autoTranslateLanguages: {},
  selectionEnabled: true,
  selectionMode: "button",
  selectionTranslationService: "inherit",
  hoverTranslateEnabled: false,
  hoverTranslateTrigger: "ctrl",
  floatingBallEnabled: true,
  floatingBallCompact: false,
  floatingBallDisabledHosts: {},
  floatingBallClickAction: "toggle",
  floatingBallSide: "right",
  floatingBallTransparency: 30,
  translationOnly: false,
  youtubeBilingualEnabled: true,
  youtubeBilingualOn: false,
  youtubeBilingualTargetLanguage: "",
  youtubeTranslationService: "inherit",
  youtubeAiSubtitleProvider: "auto",
  translationTheme: "none",
};

const PAGE_TRANSLATE_MENU_ID = "light-translate-page-toggle";
const IMAGE_TRANSLATE_MENU_ID = "light-translate-image";
const AI_PROVIDER_KEYS_STORAGE = "aiProviderKeys";
const AI_PROVIDER_MODEL_CATALOGS_STORAGE = "aiProviderModelCatalogs";
const IMAGE_CACHE_TTL_MS = 30 * 60 * 1000;
const IMAGE_CACHE_MAX_ENTRIES = 40;
const IMAGE_TRANSLATION_WORK_TIMEOUT_MS = 4 * 60 * 1000;
const YOUTUBE_TRANSCRIPTION_WORK_TIMEOUT_MS = 6 * 60 * 1000;
const IMAGE_OVERLAY_MAX_BYTES = 4 * 1024 * 1024;
const IMAGE_OVERLAY_MAX_ASPECT_RATIO = 4.5;
const TRANSLATION_BADGE_COLOR = "#36b96c";
const TRANSLATION_VISIBLE_PHASES = new Set(["preparing", "translating", "translated"]);
const ACTION_ICON_PATHS = {
  16: "assets/icon-16.png",
  32: "assets/icon-32.png",
};
let translatedActionIconsPromise = null;
const imageTranslationCache = new Map();
const imageTranslationInflight = new Map();
const imageTranslationRequests = new Map();
const youtubeTranscriptionRequests = new Map();
// Unpacked-extension reloads restart the service worker without reliably firing
// onInstalled/onStartup, so always ensure the native menu exists at startup.
initializePageTranslateMenu();

chrome.runtime.onInstalled.addListener(async () => {
  const current = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  await chrome.storage.sync.set({
    ...current,
    translationService: normalizeTranslationService(current.translationService),
  });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId === IMAGE_TRANSLATE_MENU_ID && tab?.id) {
    const options = Number.isInteger(info.frameId) ? { frameId: info.frameId } : undefined;
    await chrome.tabs
      .sendMessage(tab.id, {
        type: "LIGHT_TRANSLATE_IMAGE_CONTEXT",
        imageUrl: String(info.srcUrl || ""),
      }, options)
      .catch(() => null);
    return;
  }
  if (info.menuItemId !== PAGE_TRANSLATE_MENU_ID || !tab?.id) return;
  const response = await chrome.tabs
    .sendMessage(tab.id, { type: "LIGHT_TRANSLATE_TOGGLE" })
    .catch(() => null);
  await Promise.all([
    updatePageTranslateMenuFromStatus(response?.status),
    updatePageTranslationIcon(tab.id, response?.status),
  ]);
});

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const tab = await chrome.tabs.get(tabId).catch(() => null);
  await updatePageTranslateMenu(tab);
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "loading") {
    abortImageTranslationRequestsForTab(tabId);
    abortYoutubeTranscriptionRequestsForTab(tabId);
  }
  if (tab.active && changeInfo.status === "complete") updatePageTranslateMenu(tab);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  abortImageTranslationRequestsForTab(tabId);
  abortYoutubeTranscriptionRequestsForTab(tabId);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (
    (areaName === "local" && changes[AI_PROVIDER_KEYS_STORAGE])
    || (areaName === "sync" && (
      changes.sourceLanguage
      || changes.targetLanguage
      || changes.aiProvider
      || changes.aiModel
      || changes.aiProviderSettings
      || changes.imageMangaSegmentationEnabled
    ))
  ) {
    abortImageTranslationRequests();
  }
  if (areaName !== "sync" || (!changes.targetLanguage && !changes.uiLanguage)) return;
  if (changes.uiLanguage) {
    I18n.setLocale(changes.uiLanguage.newValue || DEFAULT_SETTINGS.uiLanguage);
    ensureImageTranslateMenu().catch(() => {});
  }
  updatePageTranslateMenuForActiveTab();
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "translate-hovered-paragraph") return;
  const { hoverTranslateEnabled, hoverTranslateTrigger } = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  if (!hoverTranslateEnabled || hoverTranslateTrigger !== "custom") return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab?.id) {
    await chrome.tabs.sendMessage(tab.id, { type: "LIGHT_TRANSLATE_HOVER_TOGGLE" }).catch(() => null);
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "LIGHT_TRANSLATE_STATUS_CHANGED" && sender.tab?.id) {
    updatePageTranslationIcon(sender.tab.id, message.status);
    if (sender.tab.active) updatePageTranslateMenuFromStatus(message.status);
    sendResponse({ ok: true });
    return false;
  }

  if (message?.type === "LIGHT_TRANSLATE_OPEN_SETTINGS") {
    openOptionsSection(message.section, {
      provider: message.provider,
      focus: message.focus,
      reason: message.reason,
    })
      .then(() => sendResponse({ ok: true }))
      .catch((error) => sendResponse({ ok: false, error: serializeError(error) }));
    return true;
  }
  if (message?.type === "LIGHT_TRANSLATE_BATCH") {
    translateBatch(message.payload)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((error) => sendResponse({ ok: false, error: serializeError(error) }));
    return true;
  }

  if (message?.type === "LIGHT_TRANSLATE_YOUTUBE_TRANSCRIBE") {
    const request = registerYoutubeTranscriptionRequest(message.requestToken, sender);
    const deadlineSignal = AbortSignal.timeout(YOUTUBE_TRANSCRIPTION_WORK_TIMEOUT_MS);
    const requestAbort = combineImageAbortSignals([request.controller.signal, deadlineSignal]);
    transcribeYoutubeAudio(message.payload, sender, requestAbort.signal)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((error) => sendResponse({ ok: false, error: serializeError(error) }))
      .finally(() => {
        requestAbort.cleanup();
        unregisterYoutubeTranscriptionRequest(request);
      });
    return true;
  }

  if (message?.type === "LIGHT_TRANSLATE_YOUTUBE_TRANSCRIBE_CANCEL") {
    sendResponse({
      ok: true,
      canceled: cancelYoutubeTranscriptionRequest(message.requestToken, sender),
    });
    return false;
  }

  if (message?.type === "LIGHT_TRANSLATE_IMAGE") {
    const request = registerImageTranslationRequest(message.requestToken, sender);
    const deadlineSignal = AbortSignal.timeout(IMAGE_TRANSLATION_WORK_TIMEOUT_MS);
    const requestAbort = combineImageAbortSignals([request.controller.signal, deadlineSignal]);
    translateImagePayload(message.payload, sender, requestAbort.signal)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((error) => sendResponse({ ok: false, error: serializeError(error) }))
      .finally(() => {
        requestAbort.cleanup();
        unregisterImageTranslationRequest(request);
      });
    return true;
  }

  if (message?.type === "LIGHT_TRANSLATE_IMAGE_CANCEL") {
    sendResponse({
      ok: true,
      canceled: cancelImageTranslationRequest(message.requestToken, sender),
    });
    return false;
  }

  if (message?.type === "LIGHT_TRANSLATE_AI_CATALOG") {
    sendResponse({ ok: true, data: listAiCatalog() });
    return false;
  }

  if (message?.type === "LIGHT_TRANSLATE_AI_MODELS") {
    fetchAiProviderModels(message.payload)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((error) => sendResponse({ ok: false, error: serializeError(error) }));
    return true;
  }

  if (message?.type === "LIGHT_TRANSLATE_TEST") {
    testTranslationService(message.payload)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((error) => sendResponse({ ok: false, error: serializeError(error) }));
    return true;
  }

  if (message?.type === "LIGHT_TRANSLATE_HEALTH") {
    checkHealth()
      .then((data) => sendResponse({ ok: true, data }))
      .catch((error) => sendResponse({ ok: false, error: serializeError(error) }));
    return true;
  }

  return false;
});

async function openOptionsSection(requestedSection, navigation = {}) {
  const section = ["subtitles", "translation-engine"].includes(requestedSection)
    ? requestedSection
    : "";
  if (!section) {
    await chrome.runtime.openOptionsPage();
    return;
  }

  const baseUrl = chrome.runtime.getURL("options/options.html");
  const target = new URL(baseUrl);
  if (section === "translation-engine") {
    const provider = String(navigation.provider || "").trim();
    if (provider) target.searchParams.set("provider", provider);
    if (navigation.focus === "api-key") target.searchParams.set("focus", "api-key");
    if (navigation.reason === "missing-api-key") target.searchParams.set("reason", "missing-api-key");
  }
  target.hash = section;
  const targetUrl = target.href;
  const [existingTab] = await chrome.tabs.query({ url: `${baseUrl}*` });
  if (existingTab?.id != null) {
    await chrome.tabs.update(existingTab.id, { active: true, url: targetUrl });
    if (existingTab.windowId != null) {
      await chrome.windows.update(existingTab.windowId, { focused: true });
    }
    return;
  }
  await chrome.tabs.create({ url: targetUrl });
}

async function translateBatch(payload) {
  const service = normalizeTranslationService(payload?.service || DEFAULT_SETTINGS.translationService);
  if (service === "google" || service === "bing") {
    const translator = service === "google" ? translateWithGoogle : translateWithBing;
    const result = await translator({
      sourceLanguage: String(payload?.sourceLanguage || "auto"),
      targetLanguage: String(payload?.targetLanguage || ""),
      items: Array.isArray(payload?.items) ? payload.items : [],
    });
    return { ...result, service, direct: true, cached: 0 };
  }

  const { provider, model, apiKey, baseUrl, enabled } = await getAiConfiguration({
    provider: payload?.aiProvider,
    model: payload?.aiModel,
  });
  if (!enabled) {
    const error = new Error("请先在设置中开启该模型提供商并启用所选模型。");
    error.code = "AI_MODEL_DISABLED";
    error.status = 400;
    throw error;
  }
  const result = await translateWithPi({
    provider,
    modelId: model,
    apiKey,
    baseUrl,
    allowCustomModel: true,
    sourceLanguage: String(payload?.sourceLanguage || "auto"),
    targetLanguage: String(payload?.targetLanguage || ""),
    aiExpert: String(payload?.aiExpert || "general"),
    items: Array.isArray(payload?.items) ? payload.items : [],
    contextAware: payload?.contextAware === true,
    pageContext: payload?.pageContext || null,
  });
  return { ...result, service: "ai", direct: true, cached: 0 };
}

function youtubeTranscriptionRequestKey(requestToken, sender = {}) {
  const token = String(requestToken || "").trim();
  const tabId = sender.tab?.id;
  const frameId = Number.isInteger(sender.frameId) ? sender.frameId : 0;
  if (!Number.isInteger(tabId) || !/^[A-Za-z0-9_-]{1,128}$/.test(token)) return "";
  return `${tabId}:${frameId}:${token}`;
}

function registerYoutubeTranscriptionRequest(requestToken, sender) {
  const key = youtubeTranscriptionRequestKey(requestToken, sender);
  const controller = new AbortController();
  const request = { key, controller, tabId: sender.tab?.id };
  if (key) {
    const previous = youtubeTranscriptionRequests.get(key);
    previous?.controller.abort();
    youtubeTranscriptionRequests.set(key, request);
  }
  return request;
}

function unregisterYoutubeTranscriptionRequest(request) {
  if (request.key && youtubeTranscriptionRequests.get(request.key) === request) {
    youtubeTranscriptionRequests.delete(request.key);
  }
}

function cancelYoutubeTranscriptionRequest(requestToken, sender) {
  const request = youtubeTranscriptionRequests.get(youtubeTranscriptionRequestKey(requestToken, sender));
  if (!request || request.controller.signal.aborted) return false;
  request.controller.abort();
  return true;
}

function abortYoutubeTranscriptionRequestsForTab(tabId) {
  if (!Number.isInteger(tabId)) return;
  for (const request of youtubeTranscriptionRequests.values()) {
    if (request.tabId === tabId && !request.controller.signal.aborted) request.controller.abort();
  }
}

async function transcribeYoutubeAudio(payload, sender = {}, signal) {
  assertYoutubeTranscriptionSender(sender);
  const audioSource = payload?.audioSource || {};
  const audioUrl = String(audioSource.url || "");
  if (!isAllowedYoutubeAudioUrl(audioUrl)) {
    throw createYoutubeTranscriptionError("YOUTUBE_AUDIO_UNAVAILABLE", "没有读取到可识别的 YouTube 音轨。", 400);
  }
  const declaredBytes = Math.max(0, Number(audioSource.contentLength) || 0);
  if (declaredBytes > YOUTUBE_AUDIO_MAX_BYTES) {
    throw createYoutubeTranscriptionError("YOUTUBE_AUDIO_TOO_LARGE", "视频音轨超过 24 MB，暂时无法生成 AI 字幕。", 413);
  }

  const configuration = await getYoutubeTranscriptionConfiguration(payload?.provider);
  throwIfYoutubeTranscriptionAborted(signal);
  const audio = await fetchYoutubeAudio(audioUrl, audioSource.mimeType, signal);
  throwIfYoutubeTranscriptionAborted(signal);

  const form = new FormData();
  form.append("file", audio.blob, youtubeAudioFilename(audio.mimeType));
  form.append("model", configuration.model);
  form.append("response_format", "verbose_json");
  form.append("timestamp_granularities[]", "segment");
  const language = youtubeTranscriptionLanguage(payload?.sourceLanguage);
  if (language) form.append("language", language);
  const prompt = String(payload?.title || "").trim().slice(0, 200);
  if (prompt) form.append("prompt", prompt);

  let response;
  try {
    response = await fetch(configuration.endpoint, {
      method: "POST",
      headers: { Authorization: `Bearer ${configuration.apiKey}` },
      body: form,
      signal,
    });
  } catch (error) {
    if (signal?.aborted) {
      const code = signal.reason?.name === "TimeoutError"
        ? "YOUTUBE_TRANSCRIPTION_TIMEOUT"
        : "YOUTUBE_TRANSCRIPTION_CANCELED";
      throw createYoutubeTranscriptionError(
        code,
        code === "YOUTUBE_TRANSCRIPTION_TIMEOUT" ? "AI 字幕生成超时，请重试。" : "AI 字幕生成已取消。",
        code === "YOUTUBE_TRANSCRIPTION_TIMEOUT" ? 504 : 499,
      );
    }
    throw createYoutubeTranscriptionError("YOUTUBE_TRANSCRIPTION_FAILED", "语音识别服务暂时不可用。", 502);
  }

  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.json();
      detail = String(body?.error?.message || body?.message || "");
    } catch {}
    const code = response.status === 401 || response.status === 403
      ? "YOUTUBE_TRANSCRIPTION_AUTH_ERROR"
      : response.status === 429
        ? "YOUTUBE_TRANSCRIPTION_RATE_LIMIT"
        : "YOUTUBE_TRANSCRIPTION_FAILED";
    throw createYoutubeTranscriptionError(
      code,
      detail || `语音识别请求失败（HTTP ${response.status}）。`,
      response.status,
    );
  }

  let body;
  try {
    body = await response.json();
  } catch {
    throw createYoutubeTranscriptionError("YOUTUBE_TRANSCRIPTION_EMPTY", "语音识别服务没有返回字幕。", 502);
  }
  const cues = normalizeYoutubeTranscriptionResponse(body, audioSource.durationSeconds);
  if (!cues.length) {
    throw createYoutubeTranscriptionError("YOUTUBE_TRANSCRIPTION_EMPTY", "没有识别到可用的语音内容。", 502);
  }
  return {
    provider: configuration.provider,
    model: configuration.model,
    cues,
  };
}

function assertYoutubeTranscriptionSender(sender) {
  try {
    const url = new URL(sender?.url || sender?.tab?.url || "");
    if (/(^|\.)youtube\.com$/i.test(url.hostname)) return;
  } catch {}
  throw createYoutubeTranscriptionError("YOUTUBE_TRANSCRIPTION_FORBIDDEN", "只能在 YouTube 视频页生成 AI 字幕。", 403);
}

async function getYoutubeTranscriptionConfiguration(requestedProvider) {
  const [synced, local] = await Promise.all([
    chrome.storage.sync.get({
      aiProvider: DEFAULT_SETTINGS.aiProvider,
      aiProviderSettings: DEFAULT_SETTINGS.aiProviderSettings,
      youtubeAiSubtitleProvider: DEFAULT_SETTINGS.youtubeAiSubtitleProvider,
    }),
    chrome.storage.local.get({ [AI_PROVIDER_KEYS_STORAGE]: {} }),
  ]);
  const keys = local[AI_PROVIDER_KEYS_STORAGE] || {};
  const settings = synced.aiProviderSettings || {};
  const selected = String(requestedProvider || synced.youtubeAiSubtitleProvider || "auto");
  const candidates = selected === "auto"
    ? [synced.aiProvider, "openai", "groq"].filter((value, index, values) => (
        YOUTUBE_TRANSCRIPTION_PROVIDERS[value] && values.indexOf(value) === index
      ))
    : [selected];
  const provider = candidates.find((candidate) => {
    const providerSetting = settings[candidate];
    const enabled = !Object.prototype.hasOwnProperty.call(settings, candidate)
      || providerSetting?.enabled === true;
    return enabled && String(keys[candidate] || "").trim();
  });
  if (!provider || !YOUTUBE_TRANSCRIPTION_PROVIDERS[provider]) {
    throw createYoutubeTranscriptionError(
      "YOUTUBE_TRANSCRIPTION_API_KEY_MISSING",
      "请先在轻译设置中启用 OpenAI 或 Groq，并填写 API Key。",
      401,
    );
  }
  const providerSetting = settings[provider] || {};
  const catalogProvider = listAiCatalog().providers.find((item) => item.id === provider);
  const baseUrl = normalizeProviderBaseUrl(providerSetting.baseUrl)
    || catalogProvider?.defaultBaseUrl
    || YOUTUBE_TRANSCRIPTION_PROVIDERS[provider].baseUrl;
  return {
    provider,
    model: YOUTUBE_TRANSCRIPTION_PROVIDERS[provider].model,
    apiKey: String(keys[provider]).trim(),
    endpoint: buildYoutubeTranscriptionEndpoint(provider, baseUrl),
  };
}

async function fetchYoutubeAudio(audioUrl, requestedMimeType, signal) {
  let response;
  try {
    response = await fetch(audioUrl, {
      credentials: "omit",
      redirect: "follow",
      referrerPolicy: "no-referrer",
      headers: { Accept: "audio/webm,audio/mp4,audio/mpeg,audio/*;q=0.8" },
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throwIfYoutubeTranscriptionAborted(signal);
    throw createYoutubeTranscriptionError("YOUTUBE_AUDIO_FETCH_FAILED", "读取 YouTube 音轨失败，请重试。", 502);
  }
  if (!response.ok || !isAllowedYoutubeAudioUrl(response.url || audioUrl)) {
    throw createYoutubeTranscriptionError(
      "YOUTUBE_AUDIO_FETCH_FAILED",
      `读取 YouTube 音轨失败（HTTP ${response.status || 502}）。`,
      response.status || 502,
    );
  }
  const contentLength = Math.max(0, Number(response.headers.get("content-length")) || 0);
  if (contentLength > YOUTUBE_AUDIO_MAX_BYTES) {
    response.body?.cancel().catch(() => {});
    throw createYoutubeTranscriptionError("YOUTUBE_AUDIO_TOO_LARGE", "视频音轨超过 24 MB，暂时无法生成 AI 字幕。", 413);
  }
  const blob = await readYoutubeAudioBlob(response, signal);
  const responseMimeType = String(response.headers.get("content-type") || "").split(";")[0].trim();
  const mimeType = String(requestedMimeType || responseMimeType || "audio/webm").split(";")[0].trim();
  return { blob: new Blob([blob], { type: mimeType }), mimeType };
}

async function readYoutubeAudioBlob(response, signal) {
  if (!response.body?.getReader) {
    const blob = await response.blob();
    if (blob.size > YOUTUBE_AUDIO_MAX_BYTES) {
      throw createYoutubeTranscriptionError("YOUTUBE_AUDIO_TOO_LARGE", "视频音轨超过 24 MB，暂时无法生成 AI 字幕。", 413);
    }
    return blob;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    throwIfYoutubeTranscriptionAborted(signal);
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > YOUTUBE_AUDIO_MAX_BYTES) {
      await reader.cancel();
      throw createYoutubeTranscriptionError("YOUTUBE_AUDIO_TOO_LARGE", "视频音轨超过 24 MB，暂时无法生成 AI 字幕。", 413);
    }
    chunks.push(value);
  }
  return new Blob(chunks);
}

function throwIfYoutubeTranscriptionAborted(signal) {
  if (!signal?.aborted) return;
  const code = signal.reason?.name === "TimeoutError"
    ? "YOUTUBE_TRANSCRIPTION_TIMEOUT"
    : "YOUTUBE_TRANSCRIPTION_CANCELED";
  throw createYoutubeTranscriptionError(
    code,
    code === "YOUTUBE_TRANSCRIPTION_TIMEOUT" ? "AI 字幕生成超时，请重试。" : "AI 字幕生成已取消。",
    code === "YOUTUBE_TRANSCRIPTION_TIMEOUT" ? 504 : 499,
  );
}

function createYoutubeTranscriptionError(code, message, status) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

function imageTranslationRequestKey(requestToken, sender = {}) {
  const token = String(requestToken || "").trim();
  const tabId = sender.tab?.id;
  const frameId = Number.isInteger(sender.frameId) ? sender.frameId : 0;
  if (!Number.isInteger(tabId) || !/^[A-Za-z0-9_-]{1,128}$/.test(token)) return "";
  return `${tabId}:${frameId}:${token}`;
}

function registerImageTranslationRequest(requestToken, sender) {
  const key = imageTranslationRequestKey(requestToken, sender);
  const controller = new AbortController();
  const request = { key, controller, tabId: sender.tab?.id };
  if (key) {
    const previous = imageTranslationRequests.get(key);
    previous?.controller.abort(createImageTranslationCanceledError());
    imageTranslationRequests.set(key, request);
  }
  return request;
}

function unregisterImageTranslationRequest(request) {
  if (request.key && imageTranslationRequests.get(request.key) === request) {
    imageTranslationRequests.delete(request.key);
  }
}

function cancelImageTranslationRequest(requestToken, sender) {
  const request = imageTranslationRequests.get(imageTranslationRequestKey(requestToken, sender));
  if (!request || request.controller.signal.aborted) return false;
  request.controller.abort(createImageTranslationCanceledError());
  return true;
}

function abortImageTranslationRequests(predicate = () => true) {
  for (const request of imageTranslationRequests.values()) {
    if (!request.controller.signal.aborted && predicate(request)) {
      request.controller.abort(createImageTranslationCanceledError());
    }
  }
}

function abortImageTranslationRequestsForTab(tabId) {
  if (!Number.isInteger(tabId)) return;
  abortImageTranslationRequests((request) => request.tabId === tabId);
}

async function translateImagePayload(payload, sender = {}, signal) {
  throwIfImageTranslationAborted(signal);
  const configuration = await getAiConfiguration();
  throwIfImageTranslationAborted(signal);
  const { provider, model, apiKey, baseUrl, enabled, details } = configuration;
  if (!enabled) {
    throw createImageError("AI_MODEL_DISABLED", "请先在设置中开启该模型提供商并启用所选模型。", 400);
  }
  if (!apiKey) {
    throw createImageError("MISSING_AI_API_KEY", "请先在轻译设置中填写这个提供商的 API Key。", 401);
  }
  if (details && !details.dynamic && details.supportsImageInput === false) {
    throw createImageError("IMAGE_MODEL_UNSUPPORTED", "当前 AI 模型不支持图片输入，请选择视觉模型。", 400);
  }

  const languageSettings = await chrome.storage.sync.get({
    sourceLanguage: DEFAULT_SETTINGS.sourceLanguage,
    targetLanguage: DEFAULT_SETTINGS.targetLanguage,
  });
  throwIfImageTranslationAborted(signal);
  const sourceLanguage = String(payload?.sourceLanguage || languageSettings.sourceLanguage || "auto");
  const targetLanguage = String(payload?.targetLanguage || languageSettings.targetLanguage || "");
  const mangaSegmentation = payload?.mangaSegmentation === true;
  const input = await loadImageInput(payload, sender, signal);
  throwIfImageTranslationAborted(signal);
  const digest = await hashImageBytes(input.bytes);
  throwIfImageTranslationAborted(signal);
  const cacheKey = JSON.stringify([
    digest,
    provider,
    model,
    baseUrl,
    sourceLanguage,
    targetLanguage,
    mangaSegmentation,
  ]);
  const cached = readImageTranslationCache(cacheKey);
  if (cached) return { ...cloneImageTranslationResult(cached), cached: true };
  let entry = imageTranslationInflight.get(cacheKey);
  if (entry?.controller.signal.aborted) {
    imageTranslationInflight.delete(cacheKey);
    entry = null;
  }
  const joinedInflight = Boolean(entry);
  if (!entry) {
    const controller = new AbortController();
    const deadlineSignal = AbortSignal.timeout(IMAGE_TRANSLATION_WORK_TIMEOUT_MS);
    const workAbort = combineImageAbortSignals([controller.signal, deadlineSignal]);
    entry = {
      controller,
      workAbort,
      consumers: 0,
      settled: false,
      promise: null,
    };
    entry.promise = (async () => {
      const workSignal = workAbort.signal;
      const prepared = await prepareImageSegments(input.bytes, input.mimeType, mangaSegmentation, workSignal);
      throwIfImageTranslationAborted(workSignal);
      const translatedSegments = await mapImageSegmentsWithConcurrency(prepared.segments, 2, async (segmentImage) => {
        throwIfImageTranslationAborted(workSignal);
        const translated = await translateImageWithPi({
          provider,
          modelId: model,
          apiKey,
          baseUrl,
          allowCustomModel: true,
          sourceLanguage,
          targetLanguage,
          mangaSegmentation,
          segmentIndex: segmentImage.segment.index,
          segmentCount: segmentImage.segment.count,
          imageWidth: segmentImage.segment.outputWidth,
          imageHeight: segmentImage.segment.outputHeight,
          imageData: segmentImage.data,
          mimeType: segmentImage.mimeType,
          signal: workSignal,
        });
        return {
          segment: segmentImage.segment,
          regions: translated.regions,
        };
      }, workSignal);

      throwIfImageTranslationAborted(workSignal);
      const result = {
        width: prepared.width,
        height: prepared.height,
        regions: mergeSegmentRegions(translatedSegments, prepared.width, prepared.height),
        segments: prepared.segments.length,
        provider,
        model,
      };
      if (result.regions.length) {
        result.overlay = await renderImageTranslationOverlay(
          input.bytes,
          input.mimeType,
          result.width,
          result.height,
          result.regions,
          workSignal,
        ).catch(() => null);
      }
      if (result.regions.length) writeImageTranslationCache(cacheKey, result);
      return result;
    })();
    imageTranslationInflight.set(cacheKey, entry);
    void entry.promise.finally(() => {
      entry.settled = true;
      entry.workAbort.cleanup();
      if (imageTranslationInflight.get(cacheKey) === entry) imageTranslationInflight.delete(cacheKey);
    }).catch(() => {});
  }

  entry.consumers += 1;
  try {
    const result = await waitForImageTranslationWork(entry.promise, signal);
    return { ...cloneImageTranslationResult(result), cached: joinedInflight };
  } finally {
    entry.consumers = Math.max(0, entry.consumers - 1);
    if (!entry.consumers && !entry.settled) entry.controller.abort();
  }
}

async function loadImageInput(payload, sender, signal) {
  throwIfImageTranslationAborted(signal);
  if (payload?.imageData) {
    return normalizeImageDataInput(payload.imageData, payload.mimeType);
  }
  const imageUrl = String(payload?.imageUrl || "").trim();
  if (!imageUrl) throw createImageError("INVALID_IMAGE_DATA", "没有收到可翻译的图片。", 400);
  if (imageUrl.startsWith("data:")) return normalizeImageDataInput(imageUrl, payload?.mimeType);
  if (imageUrl.startsWith("blob:")) {
    throw createImageError("BLOB_IMAGE_DATA_REQUIRED", "此图片需要由网页直接发送图片数据。", 400);
  }
  return fetchRemoteImage(imageUrl, sender?.url || sender?.tab?.url || "", signal);
}

async function fetchRemoteImage(imageUrl, senderUrl, signal) {
  const currentUrl = normalizeRemoteImageUrl(imageUrl, senderUrl);
  throwIfImageTranslationAborted(signal);
  const timeoutSignal = AbortSignal.timeout(20_000);
  const requestAbort = combineImageAbortSignals([signal, timeoutSignal]);
  try {
    let response;
    try {
      response = await fetch(currentUrl, {
        cache: "force-cache",
        credentials: "omit",
        headers: { Accept: "image/avif,image/webp,image/png,image/jpeg,image/gif,image/*;q=0.8" },
        redirect: "follow",
        referrerPolicy: "no-referrer",
        signal: requestAbort.signal,
      });
      if (response.status === 403 && currentUrl.hostname === "i.pximg.net") {
        response = await fetch(currentUrl, {
          cache: "reload",
          credentials: "omit",
          headers: { Accept: "image/avif,image/webp,image/png,image/jpeg,image/gif,image/*;q=0.8" },
          redirect: "follow",
          referrerPolicy: "no-referrer",
          signal: requestAbort.signal,
        });
      }
    } catch (error) {
      if (signal?.aborted) throw createImageTranslationCanceledError(signal.reason);
      if (error?.name === "AbortError" || error?.name === "TimeoutError") {
        throw createImageError("IMAGE_FETCH_TIMEOUT", "读取图片超时，请重试。", 504);
      }
      throw createImageError("IMAGE_FETCH_FAILED", "无法读取图片，请检查图片地址或扩展权限。", 502);
    }

    if (!response.ok) {
      throw createImageError("IMAGE_FETCH_FAILED", `读取图片失败（HTTP ${response.status}）。`, response.status);
    }
    // Fetch does not expose redirect locations in manual mode. Follow redirects
    // without credentials, then apply the same protocol/private-host policy to
    // the final URL before accepting any response bytes.
    normalizeRemoteImageUrl(response.url || currentUrl.href, senderUrl);
    const contentLength = Number(response.headers.get("content-length") || 0);
    if (contentLength > IMAGE_LIMITS.maxSourceBytes) {
      throw createImageError("IMAGE_TOO_LARGE", "图片文件过大。", 413);
    }
    const responseType = String(response.headers.get("content-type") || "").split(";", 1)[0].trim().toLowerCase();
    const mimeType = normalizeImageMimeType(responseType);
    if (responseType && !mimeType && responseType !== "application/octet-stream") {
      throw createImageError("UNSUPPORTED_IMAGE_TYPE", "图片地址没有返回受支持的图片格式。", 415);
    }
    let bytes;
    try {
      bytes = await readLimitedResponseBytes(response, IMAGE_LIMITS.maxSourceBytes, signal);
    } catch (error) {
      if (signal?.aborted) throw createImageTranslationCanceledError(signal.reason);
      if (timeoutSignal.aborted) {
        throw createImageError("IMAGE_FETCH_TIMEOUT", "读取图片超时，请重试。", 504);
      }
      throw error;
    }
    return { bytes, mimeType: mimeType || "application/octet-stream" };
  } finally {
    requestAbort.cleanup();
  }
}

async function readLimitedResponseBytes(response, maximumBytes, signal) {
  throwIfImageTranslationAborted(signal);
  if (!response.body?.getReader) {
    const bytes = new Uint8Array(await response.arrayBuffer());
    throwIfImageTranslationAborted(signal);
    if (bytes.length > maximumBytes) throw createImageError("IMAGE_TOO_LARGE", "图片文件过大。", 413);
    return bytes;
  }
  const reader = response.body.getReader();
  const chunks = [];
  let length = 0;
  try {
    while (true) {
      throwIfImageTranslationAborted(signal);
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > maximumBytes) {
        await reader.cancel();
        throw createImageError("IMAGE_TOO_LARGE", "图片文件过大。", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return bytes;
}

async function prepareImageSegments(bytes, mimeType, mangaSegmentation, signal) {
  throwIfImageTranslationAborted(signal);
  const blob = new Blob([bytes], { type: mimeType });
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    throw createImageError("INVALID_IMAGE_DATA", "无法解码这张图片。", 400);
  }
  try {
    throwIfImageTranslationAborted(signal);
    const plans = planImageSegments(bitmap.width, bitmap.height, mangaSegmentation);
    const segments = [];
    for (const segment of plans) {
      throwIfImageTranslationAborted(signal);
      const canvas = new OffscreenCanvas(segment.outputWidth, segment.outputHeight);
      const context = canvas.getContext("2d", { alpha: false });
      if (!context) throw createImageError("IMAGE_PROCESSING_FAILED", "浏览器无法处理这张图片。", 500);
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, segment.outputWidth, segment.outputHeight);
      context.imageSmoothingEnabled = true;
      context.imageSmoothingQuality = "high";
      context.drawImage(
        bitmap,
        0,
        segment.top,
        segment.width,
        segment.height,
        0,
        0,
        segment.outputWidth,
        segment.outputHeight,
      );
      const encoded = await encodeImageSegment(canvas, signal);
      throwIfImageTranslationAborted(signal);
      segments.push({
        segment,
        mimeType: encoded.type,
        data: bytesToBase64(new Uint8Array(await encoded.arrayBuffer())),
      });
    }
    return { width: bitmap.width, height: bitmap.height, segments };
  } finally {
    bitmap.close();
  }
}

async function encodeImageSegment(canvas, signal) {
  let encoded;
  for (const quality of [0.88, 0.78, 0.68]) {
    throwIfImageTranslationAborted(signal);
    encoded = await canvas.convertToBlob({ type: "image/webp", quality });
    if (encoded.size <= IMAGE_LIMITS.maxSegmentBytes) return encoded;
  }
  throw createImageError("IMAGE_TOO_LARGE", "处理后的图片分片仍然过大。", 413);
}

async function renderImageTranslationOverlay(bytes, mimeType, sourceWidth, sourceHeight, regions, signal) {
  throwIfImageTranslationAborted(signal);
  const aspectRatio = Math.max(sourceWidth / sourceHeight, sourceHeight / sourceWidth);
  if (aspectRatio > IMAGE_OVERLAY_MAX_ASPECT_RATIO) return null;

  const blob = new Blob([bytes], { type: mimeType });
  let bitmap;
  try {
    bitmap = await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    return null;
  }

  try {
    const scale = Math.min(
      1,
      IMAGE_LIMITS.maxRenderEdge / bitmap.width,
      IMAGE_LIMITS.maxRenderEdge / bitmap.height,
      Math.sqrt(IMAGE_LIMITS.maxRenderPixels / (bitmap.width * bitmap.height)),
    );
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const sourceCanvas = new OffscreenCanvas(width, height);
    const sourceContext = sourceCanvas.getContext("2d", { alpha: false, willReadFrequently: true });
    const overlayCanvas = new OffscreenCanvas(width, height);
    const overlayContext = overlayCanvas.getContext("2d", { alpha: true });
    if (!sourceContext || !overlayContext) return null;

    sourceContext.drawImage(bitmap, 0, 0, width, height);
    overlayContext.clearRect(0, 0, width, height);
    for (const region of regions) {
      throwIfImageTranslationAborted(signal);
      const bounds = imageOverlayRegionBounds(region, width, height);
      if (!bounds) continue;
      const sampleMargin = Math.max(3, Math.round(Math.max(bounds.width, bounds.height) * 0.12));
      const sample = {
        x: Math.max(0, bounds.x - sampleMargin),
        y: Math.max(0, bounds.y - sampleMargin),
        right: Math.min(width, bounds.x + bounds.width + sampleMargin),
        bottom: Math.min(height, bounds.y + bounds.height + sampleMargin),
      };
      sample.width = sample.right - sample.x;
      sample.height = sample.bottom - sample.y;
      const relativeBounds = {
        x: bounds.x - sample.x,
        y: bounds.y - sample.y,
        width: bounds.width,
        height: bounds.height,
      };
      const patch = sourceContext.getImageData(sample.x, sample.y, sample.width, sample.height);
      const palette = estimateImageRegionPalette(
        patch.data,
        sample.width,
        sample.height,
        relativeBounds,
      );
      const declaredBackground = normalizeCanvasColor(region.backgroundColor);
      const declaredTextColor = normalizeCanvasColor(region.textColor);
      if (declaredBackground && declaredTextColor) {
        const dilationRadius = Math.max(1, Math.round((region.fontSize || bounds.height * 0.45) * scale * 0.045));
        const removal = buildTextRemovalOverlay(
          patch.data,
          sample.width,
          sample.height,
          relativeBounds,
          declaredBackground,
          declaredTextColor,
          dilationRadius,
        );
        let repairedPixels = removal.pixels;
        let repairedPixelCount = removal.maskedPixels;
        if (removal.needsModel && removal.modelMaskedPixels) {
          try {
            const modelRepair = await inpaintWithMigan(
              patch.data,
              sample.width,
              sample.height,
              removal.modelMask,
              signal,
            );
            if (modelRepair) {
              repairedPixels = buildTransparentRepairOverlay(
                modelRepair,
                removal.modelMask,
              );
              repairedPixelCount = removal.modelMaskedPixels;
            }
          } catch (error) {
            throwIfImageTranslationAborted(signal);
            console.warn("MI-GAN image repair failed, using local fallback:", error);
          }
        }
        if (repairedPixelCount) {
          const removalPatch = overlayContext.createImageData(sample.width, sample.height);
          removalPatch.data.set(repairedPixels);
          overlayContext.putImageData(removalPatch, sample.x, sample.y);
        } else {
          inpaintRegionPixels(patch.data, sample.width, sample.height, relativeBounds);
          overlayContext.putImageData(
            patch,
            sample.x,
            sample.y,
            relativeBounds.x,
            relativeBounds.y,
            relativeBounds.width,
            relativeBounds.height,
          );
        }
      } else {
        inpaintRegionPixels(patch.data, sample.width, sample.height, relativeBounds);
        overlayContext.putImageData(
          patch,
          sample.x,
          sample.y,
          relativeBounds.x,
          relativeBounds.y,
          relativeBounds.width,
          relativeBounds.height,
        );
      }
      drawImageRegionTranslation(overlayContext, region, bounds, palette, scale);
    }

    const encoded = await encodeImageTranslationOverlay(overlayCanvas, signal);
    if (!encoded) return null;
    return {
      data: bytesToBase64(new Uint8Array(await encoded.arrayBuffer())),
      mimeType: encoded.type,
      width,
      height,
    };
  } finally {
    bitmap.close();
  }
}

function buildTransparentRepairOverlay(repairedPixels, mask) {
  const overlay = new Uint8ClampedArray(repairedPixels.length);
  for (let index = 0; index < mask.length; index += 1) {
    if (!mask[index]) continue;
    const pixelIndex = index * 4;
    overlay[pixelIndex] = repairedPixels[pixelIndex];
    overlay[pixelIndex + 1] = repairedPixels[pixelIndex + 1];
    overlay[pixelIndex + 2] = repairedPixels[pixelIndex + 2];
    overlay[pixelIndex + 3] = 255;
  }
  return overlay;
}

function imageOverlayRegionBounds(region, width, height) {
  const rawWidth = Math.max(1, Math.round(region.width * width));
  const rawHeight = Math.max(1, Math.round(region.height * height));
  const paddingX = Math.max(2, Math.round(rawWidth * 0.07));
  const paddingY = Math.max(2, Math.round(rawHeight * 0.1));
  const left = Math.max(0, Math.floor(region.x * width) - paddingX);
  const top = Math.max(0, Math.floor(region.y * height) - paddingY);
  const right = Math.min(width, Math.ceil((region.x + region.width) * width) + paddingX);
  const bottom = Math.min(height, Math.ceil((region.y + region.height) * height) + paddingY);
  if (right <= left || bottom <= top) return null;
  return { x: left, y: top, width: right - left, height: bottom - top };
}

function drawImageRegionTranslation(context, region, bounds, palette, imageScale) {
  const text = String(region.translation || "").trim();
  if (!text) return;
  const vertical = region.vertical === true
    || (region.vertical !== false && bounds.height > bounds.width * 1.8 && [...text].length <= 30);
  const angle = Number.isFinite(region.angle) ? region.angle : 0;
  const color = normalizeCanvasColor(region.textColor) || palette.textColor;
  const horizontalPadding = Math.max(2, Math.round(bounds.width * 0.06));
  const verticalPadding = Math.max(2, Math.round(bounds.height * 0.06));
  const textBounds = {
    x: bounds.x + horizontalPadding,
    y: bounds.y + verticalPadding,
    width: Math.max(1, bounds.width - horizontalPadding * 2),
    height: Math.max(1, bounds.height - verticalPadding * 2),
  };

  context.save();
  if (angle) {
    const centerX = bounds.x + bounds.width / 2;
    const centerY = bounds.y + bounds.height / 2;
    context.translate(centerX, centerY);
    context.rotate(angle * Math.PI / 180);
    context.translate(-centerX, -centerY);
  }
  context.fillStyle = color;
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.direction = /[\u0590-\u08ff]/u.test(text) ? "rtl" : "ltr";
  const preferredFontSize = Number.isFinite(region.fontSize) && region.fontSize > 0
    ? region.fontSize * imageScale
    : 0;
  if (vertical) drawVerticalImageText(context, text, textBounds, preferredFontSize);
  else drawHorizontalImageText(context, text, textBounds, preferredFontSize);
  context.restore();
}

function drawHorizontalImageText(context, text, bounds, preferredFontSize) {
  const characters = [...text];
  let fontSize = Math.min(
    96,
    bounds.height * 0.68,
    preferredFontSize || Math.sqrt((bounds.width * bounds.height) / Math.max(2, characters.length)) * 1.18,
  );
  fontSize = Math.max(8, fontSize);
  let lines = [];
  for (; fontSize >= 8; fontSize -= 1) {
    context.font = `650 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
    lines = wrapImageText(context, text, bounds.width);
    const lineHeight = fontSize * 1.14;
    if (lines.length * lineHeight <= bounds.height && lines.every((line) => (
      context.measureText(line).width <= bounds.width + 1
    ))) break;
  }
  const lineHeight = fontSize * 1.14;
  const startY = bounds.y + (bounds.height - lines.length * lineHeight) / 2 + lineHeight / 2;
  lines.forEach((line, index) => {
    context.fillText(line, bounds.x + bounds.width / 2, startY + index * lineHeight);
  });
}

function drawVerticalImageText(context, text, bounds, preferredFontSize) {
  const characters = [...text].filter((character) => character !== "\r");
  let fontSize = Math.min(72, bounds.width * 0.72, preferredFontSize || bounds.width * 0.62);
  fontSize = Math.max(8, fontSize);
  let rowsPerColumn = 1;
  let columnCount = characters.length;
  for (; fontSize >= 8; fontSize -= 1) {
    rowsPerColumn = Math.max(1, Math.floor(bounds.height / (fontSize * 1.08)));
    columnCount = Math.ceil(characters.length / rowsPerColumn);
    if (columnCount * fontSize * 1.08 <= bounds.width) break;
  }
  context.font = `650 ${fontSize}px "PingFang SC", "Microsoft YaHei", sans-serif`;
  const columnStep = fontSize * 1.08;
  const rowStep = fontSize * 1.08;
  const totalWidth = columnCount * columnStep;
  const startX = bounds.x + (bounds.width + totalWidth) / 2 - columnStep / 2;
  for (let column = 0; column < columnCount; column += 1) {
    const columnCharacters = characters.slice(column * rowsPerColumn, (column + 1) * rowsPerColumn);
    const startY = bounds.y + (bounds.height - columnCharacters.length * rowStep) / 2 + rowStep / 2;
    columnCharacters.forEach((character, row) => {
      context.fillText(character, startX - column * columnStep, startY + row * rowStep);
    });
  }
}

function wrapImageText(context, text, maximumWidth) {
  const tokens = /\s/u.test(text)
    ? text.split(/(\s+)/u).filter(Boolean)
    : [...text];
  const lines = [];
  let current = "";
  for (const token of tokens) {
    const candidate = current ? `${current}${token}` : token;
    if (current && context.measureText(candidate).width > maximumWidth) {
      lines.push(current.trim());
      current = token.trimStart();
    } else {
      current = candidate;
    }
  }
  if (current.trim()) lines.push(current.trim());
  return lines.length ? lines : [text];
}

function normalizeCanvasColor(value) {
  const color = String(value || "").trim().toLowerCase();
  return /^#[0-9a-f]{6}$/.test(color) ? color : "";
}

async function encodeImageTranslationOverlay(canvas, signal) {
  for (const quality of [0.94, 0.86, 0.76]) {
    throwIfImageTranslationAborted(signal);
    const encoded = await canvas.convertToBlob({ type: "image/webp", quality });
    if (encoded.size <= IMAGE_OVERLAY_MAX_BYTES) return encoded;
  }
  return null;
}

async function hashImageBytes(bytes) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return [...digest].map((value) => value.toString(16).padStart(2, "0")).join("");
}

function readImageTranslationCache(key) {
  const entry = imageTranslationCache.get(key);
  if (!entry) return null;
  if (Date.now() - entry.createdAt > IMAGE_CACHE_TTL_MS) {
    imageTranslationCache.delete(key);
    return null;
  }
  imageTranslationCache.delete(key);
  imageTranslationCache.set(key, entry);
  return entry.result;
}

function writeImageTranslationCache(key, result) {
  imageTranslationCache.set(key, { createdAt: Date.now(), result: cloneImageTranslationResult(result) });
  while (imageTranslationCache.size > IMAGE_CACHE_MAX_ENTRIES) {
    imageTranslationCache.delete(imageTranslationCache.keys().next().value);
  }
}

function cloneImageTranslationResult(result) {
  return {
    ...result,
    regions: (result.regions || []).map((region) => ({ ...region })),
  };
}

async function mapImageSegmentsWithConcurrency(items, limit, worker, signal) {
  const results = new Array(items.length);
  let nextIndex = 0;
  const run = async () => {
    while (nextIndex < items.length) {
      throwIfImageTranslationAborted(signal);
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await worker(items[index], index);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, run));
  return results;
}

function waitForImageTranslationWork(promise, signal) {
  if (!signal) return promise;
  throwIfImageTranslationAborted(signal);
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", handleAbort);
      callback(value);
    };
    const handleAbort = () => finish(reject, createImageTranslationCanceledError(signal.reason));
    signal.addEventListener("abort", handleAbort, { once: true });
    promise.then(
      (value) => finish(resolve, value),
      (error) => finish(reject, error),
    );
  });
}

function combineImageAbortSignals(signals) {
  const activeSignals = signals.filter(Boolean);
  if (activeSignals.length <= 1) {
    return { signal: activeSignals[0], cleanup() {} };
  }

  const controller = new AbortController();
  const listeners = [];
  const cleanup = () => {
    for (const [source, listener] of listeners) source.removeEventListener("abort", listener);
    listeners.length = 0;
  };
  const abortFrom = (source) => {
    if (!controller.signal.aborted) controller.abort(source.reason);
    cleanup();
  };
  for (const source of activeSignals) {
    if (source.aborted) {
      abortFrom(source);
      break;
    }
    const listener = () => abortFrom(source);
    listeners.push([source, listener]);
    source.addEventListener("abort", listener, { once: true });
  }
  return { signal: controller.signal, cleanup };
}

function createImageTranslationCanceledError(reason) {
  if (reason?.code === "IMAGE_TRANSLATION_TIMEOUT") return reason;
  if (reason?.name === "TimeoutError") {
    const error = createImageError("IMAGE_TRANSLATION_TIMEOUT", "图片翻译超时，请重试。", 504);
    error.name = "TimeoutError";
    return error;
  }
  if (reason?.code === "IMAGE_TRANSLATION_CANCELED") return reason;
  const error = createImageError("IMAGE_TRANSLATION_CANCELED", "图片翻译已取消。", 499);
  error.name = "AbortError";
  return error;
}

function throwIfImageTranslationAborted(signal) {
  if (signal?.aborted) throw createImageTranslationCanceledError(signal.reason);
}

async function checkHealth() {
  const { translationService } = await chrome.storage.sync.get(DEFAULT_SETTINGS);
  const service = normalizeTranslationService(translationService);
  if (["google", "bing"].includes(service)) {
    return {
      ok: true,
      configured: true,
      direct: true,
      services: {
        google: { available: true, direct: true },
        bing: { available: true, direct: true },
      },
      service: "轻译扩展后台",
    };
  }

  const { provider, model, apiKey, details, enabled } = await getAiConfiguration();
  return {
    ok: true,
    configured: Boolean(enabled && apiKey && details),
    direct: true,
    provider,
    model,
    services: {
      ai: {
        available: Boolean(enabled && apiKey && details),
        configured: Boolean(apiKey),
        enabled,
        provider,
        providerLabel: details?.providerLabel || provider,
        model,
        modelName: details?.modelName || model,
        direct: true,
      },
      google: { available: true, direct: true },
      bing: { available: true, direct: true },
    },
    service: "轻译 BYOK 模型服务",
  };
}

async function testTranslationService(payload) {
  const { translationService } = await chrome.storage.sync.get({
    translationService: DEFAULT_SETTINGS.translationService,
  });
  const service = normalizeTranslationService(payload?.service || translationService);
  const result = await translateBatch({
    service,
    aiProvider: payload?.aiProvider,
    aiModel: payload?.aiModel,
    sourceLanguage: "en",
    targetLanguage: "zh-Hans",
    aiExpert: "general",
    contextAware: false,
    items: [{ id: "service-test", text: "Hello" }],
  });
  const translation = result.translations?.find((item) => item.id === "service-test")?.translation;
  if (!translation) {
    const failure = result.failures?.find((item) => item.id === "service-test");
    const error = new Error(failure?.message || "翻译服务没有返回测试译文。");
    error.code = failure?.code || "EMPTY_TRANSLATION";
    error.status = 502;
    throw error;
  }
  return {
    service,
    provider: result.provider,
    model: result.model,
    translation,
  };
}

async function getAiConfiguration(selection = {}) {
  const [synced, local] = await Promise.all([
    chrome.storage.sync.get({
      aiProvider: DEFAULT_SETTINGS.aiProvider,
      aiModel: DEFAULT_SETTINGS.aiModel,
      aiProviderSettings: DEFAULT_SETTINGS.aiProviderSettings,
    }),
    chrome.storage.local.get({
      [AI_PROVIDER_KEYS_STORAGE]: {},
      [AI_PROVIDER_MODEL_CATALOGS_STORAGE]: {},
    }),
  ]);
  const provider = String(selection.provider || synced.aiProvider || DEFAULT_SETTINGS.aiProvider);
  const model = String(selection.model || synced.aiModel || DEFAULT_SETTINGS.aiModel);
  const apiKey = String(local[AI_PROVIDER_KEYS_STORAGE]?.[provider] || "").trim();
  const hasProviderSetting = Object.prototype.hasOwnProperty.call(synced.aiProviderSettings || {}, provider);
  const providerSetting = synced.aiProviderSettings?.[provider] || {};
  const enabledModels = Array.isArray(providerSetting.enabledModels) ? providerSetting.enabledModels.map(String) : [];
  let enabled = hasProviderSetting
    ? providerSetting.enabled === true && enabledModels.includes(model)
    : true;
  const baseUrl = normalizeProviderBaseUrl(providerSetting.baseUrl);
  const fetchedCatalogs = local[AI_PROVIDER_MODEL_CATALOGS_STORAGE] || {};
  const hasFetchedCatalog = Object.prototype.hasOwnProperty.call(fetchedCatalogs, provider);
  const fetchedModel = (fetchedCatalogs[provider] || []).find((item) => item.id === model);
  const catalogModel = listAiCatalog().providers
    .find((item) => item.id === provider)?.models
    .find((item) => item.id === model);
  enabled = enabled
    && (!hasFetchedCatalog || Boolean(fetchedModel))
    && isChatCapableProviderModel(provider, fetchedModel || catalogModel || { id: model, name: model });
  const details = getAiModelDetails(provider, model, {
    baseUrl,
    allowCustomModel: enabled && Boolean(fetchedModel),
  });
  if (details && fetchedModel?.name) details.modelName = fetchedModel.name;
  return { provider, model, apiKey, baseUrl, enabled, details };
}

async function fetchAiProviderModels(payload) {
  const providerId = String(payload?.provider || "");
  const provider = listAiCatalog().providers.find((item) => item.id === providerId);
  if (!provider) {
    const error = new Error("不支持这个模型提供商。");
    error.code = "INVALID_AI_PROVIDER";
    error.status = 400;
    throw error;
  }
  const local = await chrome.storage.local.get({ [AI_PROVIDER_KEYS_STORAGE]: {} });
  const apiKey = String(local[AI_PROVIDER_KEYS_STORAGE]?.[providerId] || "").trim();
  if (!apiKey) {
    const error = new Error("请先填写该提供商的 API Key。");
    error.code = "MISSING_AI_API_KEY";
    error.status = 401;
    throw error;
  }
  const baseUrl = normalizeProviderBaseUrl(payload?.baseUrl || provider.defaultBaseUrl);
  const { url, headers } = buildProviderModelsRequest(providerId, baseUrl, apiKey);
  const response = await fetch(url, { headers, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) {
    const error = new Error(`模型列表请求失败（HTTP ${response.status}）。`);
    error.code = response.status === 401 || response.status === 403 ? "AI_AUTH_ERROR" : "AI_MODELS_REQUEST_FAILED";
    error.status = response.status;
    throw error;
  }
  const body = await response.json();
  const models = normalizeProviderModelList(providerId, body);
  if (!models.length) {
    const error = new Error("提供商没有返回可用的文本模型。");
    error.code = "EMPTY_AI_MODEL_LIST";
    error.status = 502;
    throw error;
  }
  return { provider: providerId, baseUrl, models };
}


function normalizeTranslationService(service) {
  return String(service || "").toLowerCase() === "openai" ? "ai" : String(service || "ai").toLowerCase();
}

function serializeError(error) {
  return {
    code: error?.code || "UNKNOWN_ERROR",
    message: error?.message || "发生了未知错误。",
    status: error?.status || 500,
  };
}

async function initializePageTranslateMenu() {
  const { uiLanguage } = await chrome.storage.sync.get({ uiLanguage: DEFAULT_SETTINGS.uiLanguage });
  I18n.setLocale(uiLanguage);
  await Promise.all([ensurePageTranslateMenu(), ensureImageTranslateMenu()]);
  await updatePageTranslateMenuForActiveTab();
}

async function ensurePageTranslateMenu() {
  const menuOptions = {
    title: t("contextMenu.translatePage"),
    contexts: ["all"],
    documentUrlPatterns: ["http://*/*", "https://*/*"],
  };

  const updated = await chrome.contextMenus
    .update(PAGE_TRANSLATE_MENU_ID, menuOptions)
    .then(() => true)
    .catch(() => false);
  if (updated) return;

  await new Promise((resolve) => {
    chrome.contextMenus.create(
      {
        id: PAGE_TRANSLATE_MENU_ID,
        ...menuOptions,
      },
      () => {
        void chrome.runtime.lastError;
        resolve();
      },
    );
  });
}

async function ensureImageTranslateMenu() {
  const menuOptions = {
    title: t("contextMenu.translateImage"),
    contexts: ["image"],
    documentUrlPatterns: ["http://*/*", "https://*/*"],
  };
  const updated = await chrome.contextMenus
    .update(IMAGE_TRANSLATE_MENU_ID, menuOptions)
    .then(() => true)
    .catch(() => false);
  if (updated) return;

  await new Promise((resolve) => {
    chrome.contextMenus.create(
      {
        id: IMAGE_TRANSLATE_MENU_ID,
        ...menuOptions,
      },
      () => {
        void chrome.runtime.lastError;
        resolve();
      },
    );
  });
}

async function updatePageTranslateMenuForActiveTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  await updatePageTranslateMenu(tab);
}

async function updatePageTranslateMenu(tab) {
  if (!tab?.id) return;
  if (!/^https?:\/\//i.test(tab.url || "")) {
    await Promise.all([
      updatePageTranslateMenuFromStatus(null, false),
      updatePageTranslationIcon(tab.id, null),
    ]);
    return;
  }

  const response = await chrome.tabs
    .sendMessage(tab.id, { type: "LIGHT_TRANSLATE_STATUS" })
    .catch(() => null);
  await Promise.all([
    updatePageTranslateMenuFromStatus(response?.status, Boolean(response?.ok)),
    updatePageTranslationIcon(tab.id, response?.status),
  ]);
}

async function updatePageTranslationIcon(tabId, status) {
  if (!Number.isInteger(tabId)) return;
  const visible = status?.pageTranslationActive === true
    && TRANSLATION_VISIBLE_PHASES.has(status?.phase);
  await chrome.action.setBadgeText({ tabId, text: "" });
  if (!visible) {
    await chrome.action.setIcon({ tabId, path: ACTION_ICON_PATHS });
    return;
  }

  translatedActionIconsPromise ||= createTranslatedActionIcons();
  const imageData = await translatedActionIconsPromise;
  await chrome.action.setIcon({ tabId, imageData });
}

async function createTranslatedActionIcons() {
  const iconEntries = await Promise.all(Object.entries(ACTION_ICON_PATHS).map(async ([sizeKey, path]) => {
    const size = Number(sizeKey);
    const response = await fetch(chrome.runtime.getURL(path));
    const bitmap = await createImageBitmap(await response.blob());
    const canvas = new OffscreenCanvas(size, size);
    const context = canvas.getContext("2d");
    context.drawImage(bitmap, 0, 0, size, size);
    bitmap.close();

    const radius = size === 16 ? 2.4 : 4;
    const edgeGap = size === 16 ? 0.5 : 1;
    const center = size - radius - edgeGap;
    context.beginPath();
    context.arc(center, center, radius, 0, Math.PI * 2);
    context.fillStyle = TRANSLATION_BADGE_COLOR;
    context.fill();

    const scale = size / 16;
    context.beginPath();
    context.moveTo(center - 1.25 * scale, center);
    context.lineTo(center - 0.25 * scale, center + 0.9 * scale);
    context.lineTo(center + 1.35 * scale, center - 1.05 * scale);
    context.strokeStyle = "#ffffff";
    context.lineWidth = 0.72 * scale;
    context.lineCap = "round";
    context.lineJoin = "round";
    context.stroke();

    return [size, context.getImageData(0, 0, size, size)];
  }));
  return Object.fromEntries(iconEntries);
}

async function updatePageTranslateMenuFromStatus(status, enabled = true) {
  const { targetLanguage, uiLanguage } = await chrome.storage.sync.get({
    targetLanguage: DEFAULT_SETTINGS.targetLanguage,
    uiLanguage: DEFAULT_SETTINGS.uiLanguage,
  });
  I18n.setLocale(uiLanguage);
  const translationVisible = status?.pageTranslationActive === true
    && TRANSLATION_VISIBLE_PHASES.has(status?.phase);
  const language = I18n.languageLabel(targetLanguage) || t("common.targetLanguage");

  await chrome.contextMenus.update(PAGE_TRANSLATE_MENU_ID, {
    title: translationVisible ? t("contextMenu.showSource") : t("contextMenu.translateTo", { language }),
    enabled,
  });
}
