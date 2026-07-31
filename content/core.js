(function initLightTranslateCore(global) {
  "use strict";

  const LANGUAGE_LABELS = Object.freeze({
    "zh-Hans": "简体中文",
    "zh-Hant": "繁體中文",
    en: "English",
    ja: "日本語",
    ko: "한국어",
    es: "Español",
    fr: "Français",
    de: "Deutsch",
    pt: "Português",
    ru: "Русский",
    ar: "العربية",
  });

  function normalizeLanguage(code) {
    const raw = String(code || "").trim().replace(/_/g, "-");
    if (!raw) return "";

    const lower = raw.toLowerCase();
    if (["zh-tw", "zh-hk", "zh-mo", "zh-hant"].includes(lower)) return "zh-Hant";
    if (["zh", "zh-cn", "zh-sg", "zh-hans"].includes(lower)) return "zh-Hans";
    return lower.split("-")[0];
  }

  function languageLabel(code) {
    const normalized = normalizeLanguage(code);
    return LANGUAGE_LABELS[normalized] || normalized || "目标语言";
  }

  function normalizeText(value) {
    return String(value || "")
      .replace(/\u00a0/g, " ")
      .replace(/[\t\f\v]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .replace(/ {2,}/g, " ")
      .trim();
  }

  function shouldTranslateText(value, { minLength = 8, maxLength = 5000 } = {}) {
    const text = normalizeText(value);
    if (text.length < minLength || text.length > maxLength) return false;
    if (!/\p{L}/u.test(text)) return false;
    if (/^(https?:\/\/|www\.)\S+$/i.test(text)) return false;

    const letters = (text.match(/\p{L}/gu) || []).length;
    return letters / text.length >= 0.18;
  }

  function isProbablyTargetLanguage(value, code) {
    const text = normalizeText(value);
    const language = normalizeLanguage(code);
    if (!text) return false;

    const letters = (text.match(/\p{L}/gu) || []).length;
    if (!letters) return false;

    if (language === "zh-Hans" || language === "zh-Hant") {
      const han = (text.match(/\p{Script=Han}/gu) || []).length;
      return han / letters >= 0.45;
    }
    if (language === "ja") {
      const japanese = (text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/gu) || []).length;
      return japanese / letters >= 0.45;
    }
    if (language === "ko") {
      const hangul = (text.match(/\p{Script=Hangul}/gu) || []).length;
      return hangul / letters >= 0.45;
    }
    return false;
  }

  async function isReliablyTargetLanguage(value, code, detectLanguage) {
    const text = normalizeText(value);
    const targetLanguage = normalizeLanguage(code);
    if (!text || !targetLanguage) return false;
    if (typeof detectLanguage !== "function") return false;

    try {
      const result = await detectLanguage(text);
      const detected = result?.languages?.[0];
      const detectedLanguage = normalizeLanguage(detected?.language);
      const confidence = Number(detected?.percentage);
      if (
        !detectedLanguage
        || detectedLanguage === "und"
        || !Number.isFinite(confidence)
        || confidence <= 80
      ) return false;
      return detectedLanguage === targetLanguage;
    } catch {
      return false;
    }
  }

  function splitIntoBatches(items, { maxItems = 8, maxChars = 9000 } = {}) {
    const batches = [];
    let current = [];
    let currentChars = 0;

    for (const item of items) {
      const size = String(item?.text || "").length;
      const wouldOverflow = current.length > 0 && (
        current.length >= maxItems || currentChars + size > maxChars
      );

      if (wouldOverflow) {
        batches.push(current);
        current = [];
        currentChars = 0;
      }

      current.push(item);
      currentChars += size;
    }

    if (current.length) batches.push(current);
    return batches;
  }

  async function mapWithConcurrency(items, concurrency, worker) {
    const list = Array.from(items || []);
    if (!list.length) return [];

    const limit = Math.max(1, Math.min(Number(concurrency) || 1, list.length));
    const results = new Array(list.length);
    let nextIndex = 0;

    async function consume() {
      while (nextIndex < list.length) {
        const index = nextIndex;
        nextIndex += 1;
        results[index] = await worker(list[index], index);
      }
    }

    await Promise.all(Array.from({ length: limit }, consume));
    return results;
  }

  function viewportPriority(rect, viewportHeight) {
    if (!rect) return Number.MAX_SAFE_INTEGER;
    if (rect.bottom >= 0 && rect.top <= viewportHeight) return Math.max(0, rect.top);
    if (rect.top > viewportHeight) return viewportHeight + rect.top;
    return viewportHeight * 3 + Math.abs(rect.bottom);
  }

  function isNearViewport(rect, viewportHeight, margin = 0) {
    if (!rect) return false;
    const safeHeight = Math.max(0, Number(viewportHeight) || 0);
    const safeMargin = Math.max(0, Number(margin) || 0);
    return rect.bottom >= -safeMargin && rect.top <= safeHeight + safeMargin;
  }

  function isMangaImageCandidate(profile = {}) {
    const renderedWidth = Number(profile.renderedWidth);
    const renderedHeight = Number(profile.renderedHeight);
    const naturalWidth = Number(profile.naturalWidth);
    const naturalHeight = Number(profile.naturalHeight);
    const viewportWidth = Math.max(0, Number(profile.viewportWidth) || 0);
    if (![renderedWidth, renderedHeight, naturalWidth, naturalHeight].every(Number.isFinite)) return false;
    if (naturalWidth < 240 || naturalHeight < 420 || renderedHeight < 220) return false;

    const minimumRenderedWidth = viewportWidth > 0
      ? Math.min(280, Math.max(150, viewportWidth * 0.28))
      : 180;
    if (renderedWidth < minimumRenderedWidth) return false;
    return naturalHeight / Math.max(1, naturalWidth) >= 1.18;
  }

  function shouldOfferMangaTranslation(profiles = []) {
    const candidates = Array.from(profiles || []).filter(isMangaImageCandidate);
    if (candidates.length >= 2) return true;
    return candidates.some((profile) => (
      Number(profile.naturalHeight) / Math.max(1, Number(profile.naturalWidth)) >= 2.2
    ));
  }

  function stableHash(value) {
    let hash = 2166136261;
    const text = String(value || "");
    for (let index = 0; index < text.length; index += 1) {
      hash ^= text.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
  }

  const api = {
    LANGUAGE_LABELS,
    normalizeLanguage,
    languageLabel,
    normalizeText,
    shouldTranslateText,
    isProbablyTargetLanguage,
    isReliablyTargetLanguage,
    splitIntoBatches,
    mapWithConcurrency,
    viewportPriority,
    isNearViewport,
    isMangaImageCandidate,
    shouldOfferMangaTranslation,
    stableHash,
  };

  global.LightTranslateCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
