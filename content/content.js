(function initLightTranslate() {
  "use strict";

  // The general content runtime owns page-level UI and observers. Running it
  // in child frames also lets our own blank panel iframe recursively reinject it.
  if (window !== window.top) return;
  if (globalThis.__LIGHT_TRANSLATE_LOADED__) return;
  globalThis.__LIGHT_TRANSLATE_LOADED__ = true;

  const Core = globalThis.LightTranslateCore;
  const I18n = globalThis.LightTranslateI18n;
  const t = (key, variables) => I18n.t(key, variables);
  const IS_TOP_FRAME = window === window.top;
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
    imageHoverButtonEnabled: true,
    imageHoverDelayMs: 200,
    imageTranslateOnHover: false,
    mangaPageButtonEnabled: true,
    imageMangaSegmentationEnabled: true,
    floatingBallEnabled: true,
    floatingBallCompact: false,
    floatingBallDisabledHosts: {},
    floatingBallClickAction: "toggle",
    floatingBallSide: "right",
    floatingBallTransparency: 30,
    translationOnly: false,
    youtubeBilingualEnabled: true,
    youtubeBilingualOn: false,
    translationTheme: "none",
  };
  const TRANSLATION_THEMES = new Set([
    "none", "dashed", "underline", "dashedBorder", "solidBorder", "mask", "opacity",
    "dotted", "dividingLine", "highlight", "marker", "marker2", "blockquote", "weakening",
    "grey", "paper", "italic", "bold", "thinDashed", "wavy", "nativeDotted", "nativeDashed",
    "nativeUnderline", "background",
  ]);
  const TRANSLATION_NODE_NAME = "light-translate";
  const TRANSLATION_BLOCK_NODE_NAME = "light-translate-block";
  const TRANSLATION_INLINE_NODE_NAME = "light-translate-inline";
  const TRANSLATION_TEXT_NODE_NAME = "light-translate-text";
  const PRESERVE_INLINE_TEXT_TAGS = new Set(["CODE", "PRE", "ABBR", "ACRONYM", "KBD", "SAMP", "VAR", "TIME"]);
  const BATCH_MAX_ITEMS = 30;
  const BATCH_MAX_CHARS = 12000;
  const VIEWPORT_PREFETCH_RATIO = 0.5;
  const LAZY_FLUSH_DELAY = 50;
  const DYNAMIC_SCAN_DELAY = 100;
  const TEXT_LANGUAGE_DETECTION_CONCURRENCY = 8;
  const NEIGHBOR_CONTEXT_ITEMS = 2;
  const MAX_NEIGHBOR_CONTEXT_CHARS = 1200;
  const FLOATING_BALL_STORAGE_KEY = "floatingBallPosition";
  const FLOATING_BALL_SIZE = 36;
  const FLOATING_BALL_EDGE_GAP = 0;
  const FLOATING_BALL_DRAG_THRESHOLD = 4;
  const FLOATING_HOME_WIDTH = 328;
  const FLOATING_HOME_MAX_HEIGHT = 600;
  const SELECTION_VIEWPORT_GAP = 12;
  const SELECTION_CARD_DEFAULT_WIDTH = 420;
  const SELECTION_CARD_DEFAULT_HEIGHT = 240;
  const SELECTION_CARD_MIN_WIDTH = 400;
  const SELECTION_CARD_MIN_HEIGHT = 240;
  const SELECTION_LANGUAGE_MENU_WIDTH = 236;
  const SELECTION_LANGUAGE_MENU_HEIGHT = 300;
  const SELECTION_TRIGGER_MODES = new Set(["instant", "button", "dot", "ctrl", "alt", "shift"]);
  const SELECTION_TRIGGER_KEYS = Object.freeze({ ctrl: "Control", alt: "Alt", shift: "Shift" });
  const IMAGE_TRANSLATION_ROOT_ID = "lyt-image-translation-root";
  const IMAGE_MIN_WIDTH = 120;
  const IMAGE_MIN_HEIGHT = 80;
  const IMAGE_HOVER_DELAY_MAX = 3000;
  const IMAGE_CONTROL_HIDE_DELAY = 100;
  const IMAGE_UNSUPPORTED_HIDE_DELAY = 3000;
  const IMAGE_PAGE_FETCH_MAX_BYTES = 12 * 1024 * 1024;
  const IMAGE_PAGE_FETCH_MIME = /^image\/(?:png|jpe?g|webp|gif|avif)$/i;
  const MANGA_PAGE_SCAN_DELAY = 180;
  const MANGA_PAGE_CONCURRENCY = 2;
  const MANGA_PAGE_PREFETCH_RATIO = 0.6;
  const SELECTION_TARGET_LANGUAGES = Object.freeze([
    "zh-Hans", "zh-Hant", "en", "ja", "ko", "es", "fr", "de", "pt", "ru", "ar",
  ]);
  const SELECTION_LANGUAGE_NATIVE_NAMES = Object.freeze({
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
  // Keep the hard exclusion list deliberately small. Sider's page translator
  // gets its high coverage by validating text nodes and their layout instead
  // of excluding whole navigation, header, footer, button and menu subtrees.
  const SKIP_SELECTOR = [
    "script",
    "style",
    "noscript",
    "title",
    "head",
    "iframe",
    "svg",
    "canvas",
    "pre",
    "textarea",
    "select",
    "option",
    "ruby",
    "meter",
    "progress",
    "slot",
    "math",
    "[contenteditable='true']",
    "[aria-hidden='true']",
    "[translate='no']",
    ".notranslate",
    ".sr-only",
    "ytd-player",
    "#movie_player",
    ".ytp-caption-segment",
    "sider-trans",
    ".lyt-translation",
    "#lyt-floating-root",
    "#lyt-selection-root",
    `#${IMAGE_TRANSLATION_ROOT_ID}`,
  ].join(",");

  let settings = { ...DEFAULT_SETTINGS };
  let phase = "idle";
  let pageTranslationActive = false;
  let runId = 0;
  let progressDone = 0;
  let progressTotal = 0;
  let lastError = "";
  let dynamicDirty = false;
  let dynamicTimer = null;
  let autoTranslationTimer = null;
  let currentRouteKey = getCurrentRouteKey();
  let autoTranslationCheckedSignature = "";
  let lastDetectedPageLanguage = "";
  let hoveredElement = null;
  let hoverImmediateTimer = null;
  let hoverHoldTimer = null;
  let suppressNextClick = false;
  let selectionModifierGesture = null;
  let lazyObserver = null;
  let deferredTargets = new Map();
  let lazyFlushTimer = null;
  let indexedTextNodes = new WeakSet();
  let floatingBallPosition = null;
  let floatingBallDrag = null;
  let floatingBallSessionHidden = false;
  let suppressFloatingBallClick = false;
  let imageTranslationDestroyed = false;
  let imageHoveredTarget = null;
  let imageLastContextTarget = null;
  let imageHoverTimer = null;
  let imagePositionFrame = null;
  let imageRequestSequence = 0;
  let imageSourceObserver = null;
  let mangaPageTranslationActive = false;
  let mangaPageScanTimer = null;
  let mangaPageObserver = null;
  let mangaPageActiveTasks = 0;
  let mangaPageOfferAvailable = false;
  let mangaPageCandidates = new Set();
  const mangaPagePendingImages = [];
  const mangaPageQueuedImages = new Set();
  const mangaPageObservedImages = new Set();
  const imageTranslationRecords = new Map();
  const imageTranslationAbortController = new AbortController();
  const translations = new Map();
  const translatedCandidates = new Map();
  const sourceBackups = new Map();
  const loadingNodes = new Set();
  const failedNodes = new Map();
  const deferredCandidates = new Map();
  const readyCandidates = new Map();
  const activeCandidates = new Map();

  let dock = null;
  let selectionUi = null;
  let imageTranslationUi = null;

  initialize().catch((error) => {
    ensureContentUi();
    setPhase("error", { error: humanizeError(error) });
  });

  async function initialize() {
    const [syncedSettings, localState] = await Promise.all([
      chrome.storage.sync.get(DEFAULT_SETTINGS),
      chrome.storage.local.get({ [FLOATING_BALL_STORAGE_KEY]: null }),
    ]);
    settings = { ...DEFAULT_SETTINGS, ...syncedSettings };
    settings.floatingBallClickAction = normalizeFloatingBallClickAction(settings.floatingBallClickAction);
    settings.floatingBallSide = normalizeFloatingBallSide(settings.floatingBallSide);
    settings.floatingBallTransparency = normalizeFloatingBallTransparency(settings.floatingBallTransparency);
    I18n.setLocale(settings.uiLanguage);
    ensureContentUi();
    localizeImageTranslationUi();
    bindRuntimeMessages();
    bindSettingsChanges();
    bindImageTranslation();

    localizeSelectionUi();
    floatingBallPosition = localState[FLOATING_BALL_STORAGE_KEY];
    settings.translationTheme = normalizeTranslationTheme(settings.translationTheme);
    applyTranslationTheme();
    applyTranslationDisplayMode();
    bindSelectionTranslation();
    bindHoverTranslation();
    observeDynamicContent();
    observeRouteChanges();
    applyFloatingBallPreferences();
    syncFloatingBallVisibility();
    updateDock();
    notifyPageTranslationStatus();

    await detectPageLanguage();
    scheduleAutoTranslation();
  }

  function ensureContentUi() {
    if (!dock) dock = createDock();
    if (!selectionUi) selectionUi = createSelectionUi();
    if (!imageTranslationUi) imageTranslationUi = createImageTranslationUi();
  }

  function bindRuntimeMessages() {
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!IS_TOP_FRAME && message?.type !== "LIGHT_TRANSLATE_IMAGE_CONTEXT") return false;
      if (message?.type === "LIGHT_TRANSLATE_TOGGLE") {
        togglePageTranslation();
        sendResponse({ ok: true, status: getStatus() });
        return false;
      }

      if (message?.type === "LIGHT_TRANSLATE_STATUS") {
        sendResponse({ ok: true, status: getStatus() });
        return false;
      }

      if (message?.type === "LIGHT_TRANSLATE_HOVER_TOGGLE") {
        if (settings.hoverTranslateEnabled && settings.hoverTranslateTrigger === "custom") {
          toggleHoveredParagraph();
        }
        sendResponse({ ok: true });
        return false;
      }

      if (message?.type === "LIGHT_TRANSLATE_IMAGE_CONTEXT") {
        const image = findContextImage(message.imageUrl || message.payload?.imageUrl);
        if (!image) {
          sendResponse({ ok: false, error: imageText("unsupported") });
          return false;
        }
        activateImageTranslation(image, { forceControl: true, source: "context-menu" });
        sendResponse({ ok: true });
        return false;
      }

      return false;
    });
  }

  function bindSettingsChanges() {
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName === "local") {
        if (changes.aiProviderKeys) resetImageTranslationRecords();
        if (changes[FLOATING_BALL_STORAGE_KEY]) {
          floatingBallPosition = changes[FLOATING_BALL_STORAGE_KEY].newValue || null;
          applyFloatingBallPosition();
        }
        return;
      }
      if (areaName !== "sync") return;
      const previousTarget = settings.targetLanguage;
      const previousService = settings.translationService;
      const previousSource = settings.sourceLanguage;
      const previousExpert = settings.aiExpert;
      const previousContextAware = settings.contextAwareTranslation;
      const previousImageHoverEnabled = settings.imageHoverButtonEnabled;
      const previousImageTranslateOnHover = settings.imageTranslateOnHover;
      for (const [key, change] of Object.entries(changes)) {
        if (key in DEFAULT_SETTINGS) settings[key] = change.newValue;
      }

      if (!IS_TOP_FRAME) {
        if (changes.uiLanguage) {
          I18n.setLocale(settings.uiLanguage);
          localizeImageTranslationUi();
        }
        if (
          previousTarget !== settings.targetLanguage
          || previousSource !== settings.sourceLanguage
          || previousService !== settings.translationService
          || changes.aiProvider
          || changes.aiModel
          || changes.aiProviderSettings
          || changes.imageMangaSegmentationEnabled
        ) resetImageTranslationRecords();
        if (
          previousImageHoverEnabled !== settings.imageHoverButtonEnabled
          || previousImageTranslateOnHover !== settings.imageTranslateOnHover
          || changes.imageHoverDelayMs
        ) {
          clearImageHoverTimers();
          refreshImageTranslationControls();
        }
        return;
      }

      if (changes.uiLanguage) {
        I18n.setLocale(settings.uiLanguage);
        localizeSelectionUi();
        localizeImageTranslationUi();
        updateMangaPageButton();
        updateDock();
      }

      if (changes.translationTheme) {
        settings.translationTheme = normalizeTranslationTheme(settings.translationTheme);
        applyTranslationTheme();
      }
      if (changes.translationOnly) applyTranslationDisplayMode();

      if (
        previousTarget !== settings.targetLanguage
        || previousSource !== settings.sourceLanguage
        || previousService !== settings.translationService
        || previousExpert !== settings.aiExpert
        || previousContextAware !== settings.contextAwareTranslation
      ) {
        autoTranslationCheckedSignature = "";
        cancelTranslation();
        removeAllTranslations();
        resetImageTranslationRecords();
        setPhase("idle");
        scheduleAutoTranslation();
      } else if (changes.autoTranslate || changes.autoTranslateHosts || changes.autoTranslateLanguages) {
        const autoTranslateEnabled = hasAutomaticTranslationRule();
        autoTranslationCheckedSignature = "";
        if (autoTranslateEnabled) scheduleAutoTranslation(250);
        else if (!autoTranslateEnabled) window.clearTimeout(autoTranslationTimer);
      }
      if (
        (changes.selectionEnabled && !settings.selectionEnabled)
        || changes.selectionMode
        || changes.selectionTranslationService
      ) hideSelectionUi(selectionUi);
      if (changes.hoverTranslateEnabled || changes.hoverTranslateTrigger) clearHoverTimers();
      if (
        previousImageHoverEnabled !== settings.imageHoverButtonEnabled
        || previousImageTranslateOnHover !== settings.imageTranslateOnHover
        || changes.imageHoverDelayMs
      ) {
        clearImageHoverTimers();
        refreshImageTranslationControls();
      }
      if (changes.imageMangaSegmentationEnabled) {
        resetImageTranslationRecords();
      }
      if (changes.mangaPageButtonEnabled) {
        if (!settings.mangaPageButtonEnabled) stopMangaPageTranslation();
        scheduleMangaPageScan(0);
      }
      if (changes.aiProvider || changes.aiModel || changes.aiProviderSettings) {
        resetImageTranslationRecords();
      }
      if (changes.floatingBallEnabled) syncFloatingBallVisibility();
      if (changes.floatingBallDisabledHosts) syncFloatingBallVisibility();
      if (
        changes.floatingBallCompact
        || changes.floatingBallClickAction
        || changes.floatingBallSide
        || changes.floatingBallTransparency
      ) {
        settings.floatingBallClickAction = normalizeFloatingBallClickAction(settings.floatingBallClickAction);
        settings.floatingBallSide = normalizeFloatingBallSide(settings.floatingBallSide);
        settings.floatingBallTransparency = normalizeFloatingBallTransparency(settings.floatingBallTransparency);
        applyFloatingBallPreferences();
      }
      syncFloatingBallSettingsControls();
    });
  }

  function getStatus() {
    return {
      phase,
      pageTranslationActive,
      translated: translations.size,
      done: progressDone,
      total: progressTotal,
      error: lastError,
      sourceLanguage: settings.sourceLanguage,
      pageLanguage: lastDetectedPageLanguage || Core.normalizeLanguage(document.documentElement.lang),
      targetLanguage: settings.targetLanguage,
      translationService: settings.translationService,
      aiExpert: settings.aiExpert,
      contextAwareTranslation: settings.contextAwareTranslation,
      autoTranslate: settings.autoTranslate,
      autoTranslateCurrentSite: lastDetectedPageLanguage
        ? shouldAutoTranslatePage(lastDetectedPageLanguage)
        : hasAutomaticTranslationRule(),
      translationOnly: settings.translationOnly,
      translationTheme: settings.translationTheme,
    };
  }

  function normalizeTranslationTheme(theme) {
    return TRANSLATION_THEMES.has(theme) ? theme : DEFAULT_SETTINGS.translationTheme;
  }

  function applyTranslationTheme() {
    document.documentElement.dataset.lytTranslationTheme = settings.translationTheme;
  }

  function applyTranslationDisplayMode() {
    document.documentElement.classList.toggle("lyt-translation-only", settings.translationOnly === true);
    if (settings.translationOnly && phase !== "hidden") {
      for (const candidate of translatedCandidates.values()) backupCandidateSource(candidate);
    } else {
      restoreAllCandidateSources();
    }
    updateDock();
  }

  function createDock() {
    const host = document.createElement("div");
    host.id = "lyt-floating-root";
    host.setAttribute("data-light-translate", "ui");
    host.hidden = true;
    const shadow = host.attachShadow({ mode: "closed" });
    const floatingBallIconUrl = chrome.runtime.getURL("assets/icon-circle-transparent.png");
    const floatingHomeUrl = chrome.runtime.getURL("popup/popup.html?surface=floating-ball");
    shadow.innerHTML = `
      <style>
        :host { all: initial; color-scheme: light; }
        *, *::before, *::after { box-sizing: border-box; }
        .dock {
          --paper: #fffaf0;
          --accent: #e85e3d;
          --accent-hover: #d94f31;
          --danger: #b85b47;
          --progress: 0deg;
          --collapsed-opacity: .7;
          position: fixed;
          right: 0;
          bottom: 104px;
          z-index: 2147483646;
          width: 36px;
          height: 36px;
          display: grid;
          place-items: center;
          isolation: isolate;
          border: 0;
          background: rgba(255, 255, 255, .96);
          box-shadow: 0 0 10px rgba(0, 0, 0, .08);
          font-family: "Avenir Next", "PingFang SC", "Microsoft YaHei", sans-serif;
          opacity: var(--collapsed-opacity);
          transform: none;
          transition: left .22s cubic-bezier(.2, .8, .2, 1), top .22s cubic-bezier(.2, .8, .2, 1), opacity .16s ease, transform .16s ease, box-shadow .16s ease;
        }
        .dock[data-side="left"] { border-radius: 0 18px 18px 0; }
        .dock[data-side="right"] { border-radius: 18px 0 0 18px; }
        .dock[data-compact="true"] { background: transparent; box-shadow: none; }
        .dock[data-compact="true"]:hover,
        .dock[data-compact="true"][data-dragging="true"] { box-shadow: none; }
        .dock:hover,
        .dock:has(.main:focus-visible),
        .dock:has(.dock-close:focus-visible),
        .dock[data-panel-open="true"],
        .dock[data-settings-open="true"],
        .dock[data-dragging="true"],
        .dock[data-phase="preparing"],
        .dock[data-phase="translating"] { opacity: 1; }
        .dock:hover { box-shadow: 0 2px 14px rgba(28, 29, 32, .14); }
        .dock[data-dragging="true"] { border-radius: 18px; box-shadow: 0 10px 28px rgba(28, 29, 32, .18); transform: none; transition: none; }
        .dock::before {
          content: "";
          position: absolute;
          inset: 2px;
          z-index: 0;
          border-radius: 50%;
          background: conic-gradient(var(--accent) var(--progress), rgba(232, 94, 61, .14) 0);
          opacity: 0;
          pointer-events: none;
        }
        .main {
          appearance: none;
          position: relative;
          z-index: 1;
          width: 36px;
          height: 36px;
          display: grid;
          place-items: center;
          padding: 0;
          border: 0;
          border-radius: 50%;
          background: transparent;
          cursor: grab;
          font: inherit;
          touch-action: none;
          user-select: none;
          -webkit-user-select: none;
        }
        .dock[data-compact="true"] .main::before {
          content: "";
          position: absolute;
          inset: 0;
          z-index: 0;
          border-radius: 50%;
          background: rgba(255, 255, 255, .96);
          box-shadow: 0 0 10px rgba(0, 0, 0, .08);
          transition: transform .16s ease, box-shadow .16s ease;
        }
        .dock[data-dragging="true"] .main { cursor: grabbing; }
        .main:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        .mark {
          position: relative;
          z-index: 1;
          width: 28px;
          height: 28px;
          border-radius: 50%;
          display: grid;
          place-items: center;
          overflow: hidden;
          background: #1c3029;
          transition: filter .16s ease, transform .16s ease;
        }
        .mark img {
          display: block;
          width: 28px;
          height: 28px;
          max-width: none;
          max-height: none;
          border-radius: 50%;
          clip-path: circle(50%);
          object-fit: cover;
          pointer-events: none;
          user-select: none;
          -webkit-user-drag: none;
        }
        .dock[data-compact="true"][data-side="left"] .main::before { transform: translateX(-18px); }
        .dock[data-compact="true"][data-side="right"] .main::before { transform: translateX(18px); }
        .dock[data-compact="true"][data-side="left"] .mark { transform: translateX(-18px); }
        .dock[data-compact="true"][data-side="right"] .mark { transform: translateX(18px); }
        .dock[data-compact="true"]:hover .main::before,
        .dock[data-compact="true"][data-dragging="true"] .main::before {
          transform: none;
          box-shadow: 0 2px 14px rgba(28, 29, 32, .14);
        }
        .dock[data-compact="true"]:hover .mark {
          filter: brightness(1.06);
          transform: scale(1.03);
        }
        .main:hover .mark { filter: brightness(1.06); transform: scale(1.03); }
        .main:active .mark { transform: scale(.98); }
        .dock[data-dragging="true"] .mark { transform: scale(.96); }
        .dock[data-compact="true"][data-dragging="true"] .mark { transform: scale(.96); }
        .dock-close {
          appearance: none;
          position: absolute;
          bottom: -20px;
          z-index: 4;
          width: 22px;
          height: 22px;
          display: grid;
          place-items: center;
          padding: 0;
          border: 0;
          background: transparent;
          cursor: pointer;
          opacity: 0;
          visibility: hidden;
          pointer-events: none;
          filter: blur(1px);
          transition: opacity 110ms cubic-bezier(.4, 0, 1, 1), filter 110ms cubic-bezier(.4, 0, 1, 1);
        }
        .dock[data-side="right"] .dock-close { left: -5px; }
        .dock[data-side="left"] .dock-close { right: -5px; }
        .main:hover + .dock-close,
        .dock-close:hover,
        .dock-close:focus-visible {
          opacity: 1;
          visibility: visible;
          pointer-events: auto;
          filter: none;
        }
        .dock[data-dragging="true"] .dock-close {
          opacity: 0;
          visibility: hidden;
          pointer-events: none;
          filter: blur(1px);
        }
        .dock-close span {
          width: 14px;
          height: 14px;
          display: grid;
          place-items: center;
          border-radius: 50%;
          background: rgba(132, 138, 135, .58);
          color: #fff;
          box-shadow: 0 1px 4px rgba(28, 29, 32, .1);
          font: 700 12px/1 "Avenir Next", "PingFang SC", sans-serif;
        }
        .dock-close:hover span { background: rgba(105, 111, 108, .72); }
        .dock-close:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; border-radius: 50%; }
        .manga-action {
          appearance: none;
          position: absolute;
          top: 42px;
          left: 3px;
          z-index: 2;
          width: 30px;
          height: 30px;
          display: grid;
          place-items: center;
          padding: 0;
          border: 1px solid rgba(28, 29, 32, .1);
          border-radius: 50%;
          background: rgba(255, 255, 255, .96);
          color: var(--accent);
          box-shadow: 0 5px 15px rgba(28, 29, 32, .15);
          cursor: pointer;
          opacity: .88;
          transition: background .16s ease, color .16s ease, opacity .16s ease, transform .16s ease;
        }
        .dock[data-panel-placement="above"] .manga-action { top: auto; bottom: 42px; }
        .manga-action:hover { opacity: 1; transform: translateY(-1px); }
        .manga-action:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        .manga-action[hidden] { display: none; }
        .manga-action[data-active="true"] { border-color: transparent; background: var(--accent); color: #fff; opacity: 1; }
        .manga-action svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
        .manga-action .manga-spinner {
          width: 13px;
          height: 13px;
          border: 2px solid currentColor;
          border-right-color: transparent;
          border-radius: 50%;
          animation: spin .72s linear infinite;
        }
        .manga-action[data-loading="true"] svg { display: none; }
        .manga-action:not([data-loading="true"]) .manga-spinner { display: none; }
        .dock[data-phase="preparing"]::before,
        .dock[data-phase="translating"]::before { opacity: 1; }
        .dock[data-phase="preparing"]::before {
          background: conic-gradient(var(--accent) 0 76deg, transparent 76deg);
          animation: spin .8s linear infinite;
        }
        .dock[data-phase="preparing"] .mark,
        .dock[data-phase="translating"] .mark { animation: breathe 1.25s ease-in-out infinite; }
        .dock[data-phase="error"] { border-color: rgba(184, 91, 71, .34); }
        .dock[data-phase="error"] .mark { filter: saturate(.45); }
        .panel {
          position: fixed;
          top: 12px;
          left: 12px;
          width: min(328px, calc(100vw - 24px));
          height: min(600px, calc(100vh - 24px));
          overflow: hidden;
          border: 0;
          border-radius: 8px;
          background: #fff;
          box-shadow: 0 18px 44px rgba(28, 29, 32, .18);
        }
        .panel[hidden] { display: none; }
        .panel-frame {
          width: 100%;
          height: 100%;
          display: block;
          border: 0;
          background: #fff;
        }
        .floating-settings {
          position: fixed;
          top: 12px;
          left: 12px;
          width: min(320px, calc(100vw - 24px));
          max-height: calc(100vh - 24px);
          overflow: auto;
          overscroll-behavior: contain;
          border: 1px solid rgba(28, 29, 32, .1);
          border-radius: 8px;
          background: rgba(255, 255, 255, .99);
          box-shadow: 0 18px 44px rgba(28, 29, 32, .18);
          color: #1d2b24;
          backdrop-filter: blur(14px) saturate(1.08);
          scrollbar-width: thin;
        }
        .floating-settings[hidden] { display: none; }
        .floating-settings-head {
          min-height: 54px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 12px 12px 8px 15px;
        }
        .floating-settings-head strong { font-size: 15px; font-weight: 760; line-height: 1.2; }
        .floating-settings-close {
          width: 28px;
          height: 28px;
          display: grid;
          place-items: center;
          padding: 0;
          border: 0;
          border-radius: 6px;
          background: transparent;
          color: #9aa09c;
          cursor: pointer;
          font: 21px/1 sans-serif;
        }
        .floating-settings-close:hover { background: rgba(29, 43, 36, .07); color: #1d2b24; }
        .floating-settings-body { padding: 2px 14px 10px; }
        .floating-settings-preview {
          width: 198px;
          height: 58px;
          display: grid;
          grid-template-columns: 1fr 1fr;
          margin: 4px auto 16px;
          overflow: hidden;
          border-radius: 16px;
          background: #f2f4f2;
        }
        .floating-settings-preview-side {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: flex-end;
          overflow: hidden;
        }
        .floating-settings-preview-side:last-child { background: #263d35; }
        .floating-settings-preview-mark {
          width: 28px;
          height: 28px;
          display: grid;
          place-items: center;
          border-radius: 50%;
          background: rgba(255, 255, 255, .98);
          box-shadow: 0 3px 10px rgba(28, 29, 32, .1);
          transition: transform .16s ease;
        }
        .floating-settings-preview-side:last-child .floating-settings-preview-mark { background: #162720; }
        .floating-settings-preview-mark img { width: 28px; height: 28px; display: block; border-radius: 50%; }
        .floating-settings[data-compact="true"] .floating-settings-preview-mark { transform: translateX(14px); }
        .floating-settings-rows { display: grid; }
        .floating-settings-row {
          min-height: 48px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          font-size: 13px;
          font-weight: 650;
          line-height: 1.3;
        }
        .floating-settings-hide-options {
          display: grid;
          gap: 4px;
          margin: 3px 0 8px;
          padding: 10px;
          border-radius: 8px;
          background: #f6f7f5;
        }
        .floating-settings-hide-options[hidden] { display: none; }
        .floating-settings-radio {
          min-height: 36px;
          display: grid;
          grid-template-columns: 20px minmax(0, 1fr);
          align-items: center;
          gap: 8px;
          color: #2c3631;
          cursor: pointer;
          font-size: 12px;
          line-height: 1.35;
        }
        .floating-settings-radio input { width: 16px; height: 16px; margin: 0; accent-color: var(--accent); }
        .floating-settings-radio input:disabled + span { color: #a1a6a3; }
        .floating-settings-radio small { color: #8a918d; font-size: 10px; }
        .floating-settings-hide {
          min-height: 40px;
          margin-top: 5px;
          border: 0;
          border-radius: 7px;
          background: var(--accent);
          color: #fff;
          cursor: pointer;
          font: 700 12px/1 "Avenir Next", "PingFang SC", "Microsoft YaHei", sans-serif;
        }
        .floating-settings-hide:hover { background: var(--accent-hover); }
        .floating-settings-more {
          width: 100%;
          min-height: 46px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 0;
          border: 0;
          background: transparent;
          color: #2c3631;
          cursor: pointer;
          font: 650 13px/1 "Avenir Next", "PingFang SC", "Microsoft YaHei", sans-serif;
        }
        .floating-settings-more span:last-child { color: #939a96; font-size: 22px; font-weight: 400; }
        .floating-settings-feedback { margin: 0 0 7px; color: #934532; font-size: 10px; line-height: 1.4; }
        .floating-settings-feedback[hidden] { display: none; }
        .panel-switch {
          position: relative;
          width: 34px;
          height: 20px;
          display: inline-flex;
          flex: 0 0 auto;
        }
        .panel-switch input { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
        .panel-switch-track {
          width: 34px;
          height: 20px;
          border-radius: 10px;
          background: #c7cbc8;
          transition: background .16s ease;
          cursor: pointer;
        }
        .panel-switch-track::after {
          content: "";
          position: absolute;
          top: 3px;
          left: 3px;
          width: 14px;
          height: 14px;
          border-radius: 50%;
          background: #fff;
          box-shadow: 0 1px 3px rgba(28, 29, 32, .18);
          transition: transform .16s ease;
        }
        .panel-switch input:checked + .panel-switch-track { background: #2f7d66; }
        .panel-switch input:checked + .panel-switch-track::after { transform: translateX(14px); }
        .panel-switch input:focus-visible + .panel-switch-track { outline: 2px solid var(--accent); outline-offset: 2px; }
        .panel-frame:focus-visible,
        .floating-settings-close:focus-visible,
        .floating-settings-hide:focus-visible,
        .floating-settings-more:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        @media (prefers-color-scheme: dark) {
          .dock {
            --paper: #1d2b24;
            --accent: #f27a5d;
            --accent-hover: #e86a4d;
            background: rgba(29, 30, 34, .94);
            box-shadow: 0 0 10px rgba(0, 0, 0, .24);
          }
          .floating-settings { border-color: rgba(255, 255, 255, .12); background: rgba(29, 30, 34, .98); color: #f4f4ef; box-shadow: 0 14px 34px rgba(0, 0, 0, .34); }
          .floating-settings-close { color: #aeb5ae; }
          .floating-settings-close:hover { background: rgba(255, 255, 255, .08); color: #fff; }
          .floating-settings-preview { background: rgba(255, 255, 255, .08); }
          .floating-settings-hide-options { background: rgba(255, 255, 255, .06); }
          .floating-settings-radio,
          .floating-settings-more { color: #f4f4ef; }
          .floating-settings-radio small { color: #aeb5ae; }
          .manga-action { border-color: rgba(255, 255, 255, .14); background: rgba(29, 30, 34, .96); }
          .manga-action[data-active="true"] { border-color: transparent; background: var(--accent); }
        }
        @keyframes spin { to { transform: rotate(1turn); } }
        @keyframes breathe { 50% { transform: scale(.9); opacity: .78; } }
        @media (max-width: 520px) {
          .dock { right: 0; bottom: 80px; }
        }
        @media (prefers-reduced-motion: reduce) {
          .dock,
          .mark { transition: none; }
          .dock[data-phase="preparing"]::before,
          .dock[data-phase="preparing"] .mark,
          .dock[data-phase="translating"] .mark { animation: none; }
        }
        @media print { :host { display: none !important; } }
      </style>
      <div class="dock" data-phase="idle" data-panel-open="false" data-settings-open="false" data-panel-placement="below" data-side="right" data-compact="false">
        <button class="main" type="button" aria-label="${t("content.dock.translate")}" title="${t("content.dock.translate")}" aria-haspopup="dialog" aria-expanded="false" aria-controls="lyt-floating-panel">
          <span class="mark" aria-hidden="true"><img src="${floatingBallIconUrl}" alt="" draggable="false"></span>
        </button>
        <button class="dock-close" type="button" aria-label="${t("content.dock.closeFloatingBall")}" title="${t("content.dock.closeFloatingBall")}" aria-haspopup="dialog" aria-expanded="false" aria-controls="lyt-floating-settings"><span aria-hidden="true">×</span></button>
        <button class="manga-action" type="button" aria-pressed="false" hidden>
          <svg viewBox="0 0 24 24" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21"/></svg>
          <span class="manga-spinner" aria-hidden="true"></span>
        </button>
        <div class="panel" id="lyt-floating-panel" role="dialog" aria-label="${t("content.dock.panelLabel")}" hidden>
          <iframe class="panel-frame" title="${t("content.dock.panelLabel")}"></iframe>
        </div>
        <div class="floating-settings" id="lyt-floating-settings" role="dialog" aria-label="${t("content.floatingSettings.title")}" data-compact="false" hidden>
          <div class="floating-settings-head">
            <strong>${t("content.floatingSettings.title")}</strong>
            <button class="floating-settings-close" type="button" aria-label="${t("common.close")}" title="${t("common.close")}">×</button>
          </div>
          <div class="floating-settings-body">
            <div class="floating-settings-preview" aria-hidden="true">
              <span class="floating-settings-preview-side"><span class="floating-settings-preview-mark"><img src="${floatingBallIconUrl}" alt=""></span></span>
              <span class="floating-settings-preview-side"><span class="floating-settings-preview-mark"><img src="${floatingBallIconUrl}" alt=""></span></span>
            </div>
            <div class="floating-settings-rows">
              <label class="floating-settings-row">
                <span class="floating-settings-compact-label">${t("content.floatingSettings.compact")}</span>
                <span class="panel-switch"><input class="floating-settings-compact" type="checkbox"><span class="panel-switch-track"></span></span>
              </label>
              <label class="floating-settings-row">
                <span class="floating-settings-hide-label">${t("content.floatingSettings.hide")}</span>
                <span class="panel-switch"><input class="floating-settings-hide-toggle" type="checkbox" aria-expanded="false"><span class="panel-switch-track"></span></span>
              </label>
            </div>
            <div class="floating-settings-hide-options" hidden>
              <label class="floating-settings-radio"><input type="radio" name="floating-hide-mode" value="session" checked><span class="floating-settings-session-label">${t("content.floatingSettings.hideSession")}</span></label>
              <label class="floating-settings-radio"><input type="radio" name="floating-hide-mode" value="permanent"><span class="floating-settings-permanent-label">${t("content.floatingSettings.hidePermanent")} <small>${t("content.floatingSettings.restoreInSettings")}</small></span></label>
              <label class="floating-settings-radio"><input class="floating-settings-site-radio" type="radio" name="floating-hide-mode" value="site"><span class="floating-settings-site-label">${t("content.floatingSettings.hideSite")} <small>${t("content.floatingSettings.restoreInSettings")}</small></span></label>
              <button class="floating-settings-hide" type="button">${t("content.floatingSettings.hideAction")}</button>
            </div>
            <div class="floating-settings-feedback" role="status" hidden></div>
            <button class="floating-settings-more" type="button"><span>${t("content.floatingSettings.more")}</span><span aria-hidden="true">›</span></button>
          </div>
        </div>
      </div>
    `;

    const elements = {
      host,
      shell: shadow.querySelector(".dock"),
      button: shadow.querySelector(".main"),
      mark: shadow.querySelector(".mark"),
      closeButton: shadow.querySelector(".dock-close"),
      mangaAction: shadow.querySelector(".manga-action"),
      panel: shadow.querySelector(".panel"),
      panelFrame: shadow.querySelector(".panel-frame"),
      floatingSettings: shadow.querySelector(".floating-settings"),
      floatingSettingsTitle: shadow.querySelector(".floating-settings-head strong"),
      floatingSettingsCompactLabel: shadow.querySelector(".floating-settings-compact-label"),
      floatingSettingsHideLabel: shadow.querySelector(".floating-settings-hide-label"),
      floatingSettingsSessionLabel: shadow.querySelector(".floating-settings-session-label"),
      floatingSettingsPermanentLabel: shadow.querySelector(".floating-settings-permanent-label"),
      floatingSettingsSiteLabel: shadow.querySelector(".floating-settings-site-label"),
      floatingSettingsClose: shadow.querySelector(".floating-settings-close"),
      floatingSettingsCompact: shadow.querySelector(".floating-settings-compact"),
      floatingSettingsHideToggle: shadow.querySelector(".floating-settings-hide-toggle"),
      floatingSettingsHideOptions: shadow.querySelector(".floating-settings-hide-options"),
      floatingSettingsSiteRadio: shadow.querySelector(".floating-settings-site-radio"),
      floatingSettingsHide: shadow.querySelector(".floating-settings-hide"),
      floatingSettingsFeedback: shadow.querySelector(".floating-settings-feedback"),
      floatingSettingsMore: shadow.querySelector(".floating-settings-more"),
      floatingHomeUrl,
    };
    bindFloatingBallDragging(elements);
    bindFloatingBallPanel(elements);
    bindFloatingBallSettings(elements);
    elements.closeButton.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      toggleFloatingBallSettings();
    });
    elements.mangaAction.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleMangaPageTranslation();
    });
    (document.documentElement || document.body).append(host);
    return elements;
  }

  function bindFloatingBallPanel(elements) {
    elements.shell.addEventListener("transitionend", (event) => {
      if (event.target === elements.shell && ["left", "top"].includes(event.propertyName)) {
        updateFloatingBallPanelPosition();
      }
    });
    window.addEventListener("message", (event) => {
      if (event.source !== elements.panelFrame.contentWindow) return;
      if (event.data?.type === "LIGHT_TRANSLATE_FLOATING_HOME_CLOSE") {
        toggleFloatingBallPanel(false);
        elements.button.focus();
        return;
      }
      if (event.data?.type !== "LIGHT_TRANSLATE_FLOATING_HOME_SIZE") return;
      const reportedHeight = Number(event.data.height);
      if (!Number.isFinite(reportedHeight) || reportedHeight <= 0) return;
      const maxHeight = Math.max(1, window.innerHeight - 24);
      elements.panel.style.height = `${Math.min(FLOATING_HOME_MAX_HEIGHT, maxHeight, Math.ceil(reportedHeight))}px`;
      updateFloatingBallPanelPosition();
    });
    document.addEventListener("pointerdown", (event) => {
      if (elements.shell.dataset.panelOpen !== "true" && elements.shell.dataset.settingsOpen !== "true") return;
      if (!event.composedPath().includes(elements.host)) {
        toggleFloatingBallPanel(false);
        toggleFloatingBallSettings(false);
      }
    }, true);
    document.addEventListener("keydown", (event) => {
      if (
        event.key !== "Escape"
        || (elements.shell.dataset.panelOpen !== "true" && elements.shell.dataset.settingsOpen !== "true")
      ) return;
      toggleFloatingBallPanel(false);
      toggleFloatingBallSettings(false);
      elements.button.focus();
    });
  }

  function bindFloatingBallSettings(elements) {
    elements.floatingSettingsClose.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleFloatingBallSettings(false);
      elements.button.focus();
    });
    elements.floatingSettingsCompact.addEventListener("change", async () => {
      elements.floatingSettingsCompact.disabled = true;
      elements.floatingSettingsFeedback.hidden = true;
      try {
        await chrome.storage.sync.set({ floatingBallCompact: elements.floatingSettingsCompact.checked });
      } catch {
        syncFloatingBallSettingsControls();
        showFloatingSettingsFeedback(t("content.panel.saveFailed"));
      } finally {
        elements.floatingSettingsCompact.disabled = false;
      }
    });
    elements.floatingSettingsHideToggle.addEventListener("change", () => {
      const expanded = elements.floatingSettingsHideToggle.checked;
      elements.floatingSettingsHideToggle.setAttribute("aria-expanded", String(expanded));
      elements.floatingSettingsHideOptions.hidden = !expanded;
      updateFloatingBallPanelPosition();
    });
    elements.floatingSettingsHide.addEventListener("click", () => applyFloatingBallHideMode());
    elements.floatingSettingsMore.addEventListener("click", async () => {
      elements.floatingSettingsMore.disabled = true;
      try {
        const response = await chrome.runtime.sendMessage({
          type: "LIGHT_TRANSLATE_OPEN_SETTINGS",
          section: "floating-ball",
        });
        if (!response?.ok) throw new Error("Could not open settings");
        toggleFloatingBallSettings(false);
      } catch {
        showFloatingSettingsFeedback(t("content.panel.openSettingsFailed"));
      } finally {
        elements.floatingSettingsMore.disabled = false;
      }
    });
  }

  async function applyFloatingBallHideMode() {
    const mode = dock.floatingSettings.querySelector('input[name="floating-hide-mode"]:checked')?.value || "session";
    dock.floatingSettingsHide.disabled = true;
    dock.floatingSettingsFeedback.hidden = true;
    try {
      if (mode === "session") {
        floatingBallSessionHidden = true;
        toggleFloatingBallSettings(false);
        syncFloatingBallVisibility();
        return;
      }
      if (mode === "site") {
        const host = location.hostname;
        if (!host) throw new Error(t("content.floatingSettings.siteUnavailable"));
        await chrome.storage.sync.set({
          floatingBallDisabledHosts: { ...(settings.floatingBallDisabledHosts || {}), [host]: true },
        });
      } else {
        await chrome.storage.sync.set({ floatingBallEnabled: false });
      }
      toggleFloatingBallSettings(false);
    } catch (error) {
      showFloatingSettingsFeedback(error?.message || t("content.panel.saveFailed"));
    } finally {
      dock.floatingSettingsHide.disabled = false;
    }
  }

  function showFloatingSettingsFeedback(message) {
    dock.floatingSettingsFeedback.textContent = message;
    dock.floatingSettingsFeedback.hidden = !message;
    updateFloatingBallPanelPosition();
  }

  function syncFloatingBallSettingsControls() {
    if (!dock.floatingSettings) return;
    const compact = settings.floatingBallCompact === true;
    dock.floatingSettingsCompact.checked = compact;
    dock.floatingSettings.dataset.compact = String(compact);
    dock.floatingSettingsSiteRadio.disabled = !location.hostname;
    if (dock.floatingSettingsSiteRadio.disabled && dock.floatingSettingsSiteRadio.checked) {
      dock.floatingSettings.querySelector('input[value="session"]').checked = true;
    }
    updateFloatingBallPanelPosition();
  }

  function toggleFloatingBallSettings(force) {
    const open = typeof force === "boolean" ? force : dock.shell.dataset.settingsOpen !== "true";
    dock.shell.dataset.settingsOpen = String(open);
    dock.floatingSettings.hidden = !open;
    dock.closeButton.setAttribute("aria-expanded", String(open));
    if (open) {
      toggleFloatingBallPanel(false);
      dock.floatingSettingsHideToggle.checked = false;
      dock.floatingSettingsHideToggle.setAttribute("aria-expanded", "false");
      dock.floatingSettingsHideOptions.hidden = true;
      dock.floatingSettingsFeedback.hidden = true;
      syncFloatingBallSettingsControls();
      updateFloatingBallPanelPlacement();
    }
    updateDock();
  }

  function toggleFloatingBallPanel(force) {
    const canOpen = settings.floatingBallClickAction === "panel" && settings.floatingBallEnabled === true;
    const open = canOpen && (typeof force === "boolean" ? force : dock.shell.dataset.panelOpen !== "true");
    dock.shell.dataset.panelOpen = String(open);
    dock.panel.hidden = !open;
    dock.button.setAttribute("aria-expanded", String(open));
    if (open) {
      dock.shell.dataset.settingsOpen = "false";
      dock.floatingSettings.hidden = true;
      dock.closeButton.setAttribute("aria-expanded", "false");
      const maxHeight = Math.max(1, window.innerHeight - 24);
      dock.panel.style.height = `${Math.min(FLOATING_HOME_MAX_HEIGHT, maxHeight)}px`;
      dock.panelFrame.src = dock.floatingHomeUrl;
      updateFloatingBallPanelPlacement();
    } else if (dock.panelFrame.hasAttribute("src")) {
      dock.panelFrame.removeAttribute("src");
    }
    updateDock();
  }

  function bindFloatingBallDragging(elements) {
    elements.button.addEventListener("click", (event) => {
      if (suppressFloatingBallClick) {
        suppressFloatingBallClick = false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (settings.floatingBallClickAction === "panel") {
        toggleFloatingBallPanel();
        return;
      }
      toggleFloatingBallPanel(false);
      togglePageTranslation();
    });

    const handlePointerMove = (event) => {
      if (!floatingBallDrag || floatingBallDrag.pointerId !== event.pointerId) return;
      const deltaX = event.clientX - floatingBallDrag.startX;
      const deltaY = event.clientY - floatingBallDrag.startY;
      if (!floatingBallDrag.moved && Math.hypot(deltaX, deltaY) < FLOATING_BALL_DRAG_THRESHOLD) return;
      floatingBallDrag.moved = true;
      event.preventDefault();
      toggleFloatingBallPanel(false);
      toggleFloatingBallSettings(false);
      elements.shell.dataset.dragging = "true";
      const point = clampFloatingBallPoint(
        floatingBallDrag.startLeft + deltaX,
        floatingBallDrag.startTop + deltaY,
      );
      setFloatingBallPoint(point.left, point.top);
    };

    const finishDrag = (event) => {
      if (!floatingBallDrag || floatingBallDrag.pointerId !== event.pointerId) return;
      const moved = floatingBallDrag.moved;
      floatingBallDrag = null;
      try {
        if (elements.button.hasPointerCapture(event.pointerId)) {
          elements.button.releasePointerCapture(event.pointerId);
        }
      } catch {
        // Window-level tracking still completes the drag when capture is unavailable.
      }
      delete elements.shell.dataset.dragging;
      elements.button.setAttribute("aria-grabbed", "false");
      if (!moved) return;
      suppressFloatingBallClick = event.type === "pointerup";
      snapFloatingBallToEdge();
    };

    elements.button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const rect = elements.shell.getBoundingClientRect();
      suppressFloatingBallClick = false;
      floatingBallDrag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startLeft: rect.left,
        startTop: rect.top,
        moved: false,
      };
      try {
        elements.button.setPointerCapture(event.pointerId);
      } catch {
        // Pointer capture is optional because movement is tracked on window.
      }
      elements.button.setAttribute("aria-grabbed", "true");
    });

    window.addEventListener("pointermove", handlePointerMove, true);
    window.addEventListener("pointerup", finishDrag, true);
    window.addEventListener("pointercancel", finishDrag, true);
    window.addEventListener("resize", applyFloatingBallPosition, { passive: true });
  }

  function clampFloatingBallPoint(left, top) {
    const maxLeft = Math.max(FLOATING_BALL_EDGE_GAP, window.innerWidth - FLOATING_BALL_SIZE - FLOATING_BALL_EDGE_GAP);
    const maxTop = Math.max(FLOATING_BALL_EDGE_GAP, window.innerHeight - FLOATING_BALL_SIZE - FLOATING_BALL_EDGE_GAP);
    return {
      left: Math.min(maxLeft, Math.max(FLOATING_BALL_EDGE_GAP, left)),
      top: Math.min(maxTop, Math.max(FLOATING_BALL_EDGE_GAP, top)),
    };
  }

  function setFloatingBallPoint(left, top) {
    dock.shell.style.right = "auto";
    dock.shell.style.bottom = "auto";
    dock.shell.style.left = `${left}px`;
    dock.shell.style.top = `${top}px`;
    updateFloatingBallPanelPlacement();
  }

  function snapFloatingBallToEdge() {
    const rect = dock.shell.getBoundingClientRect();
    const side = rect.left + rect.width / 2 <= window.innerWidth / 2 ? "left" : "right";
    const point = clampFloatingBallPoint(
      getFloatingBallSideLeft(side),
      rect.top,
    );
    setFloatingBallPoint(point.left, point.top);
    dock.shell.dataset.side = side;
    settings.floatingBallSide = side;
    const availableHeight = Math.max(1, window.innerHeight - FLOATING_BALL_SIZE - FLOATING_BALL_EDGE_GAP * 2);
    floatingBallPosition = {
      side,
      yRatio: Math.min(1, Math.max(0, (point.top - FLOATING_BALL_EDGE_GAP) / availableHeight)),
    };
    chrome.storage.local.set({ [FLOATING_BALL_STORAGE_KEY]: floatingBallPosition }).catch(() => null);
    chrome.storage.sync.set({ floatingBallSide: side }).catch(() => null);
  }

  function applyFloatingBallPosition() {
    const side = normalizeFloatingBallSide(settings.floatingBallSide);
    const storedYRatio = Number(floatingBallPosition?.yRatio);
    const yRatio = Number.isFinite(storedYRatio) ? storedYRatio : getDefaultFloatingBallYRatio();
    const availableHeight = Math.max(1, window.innerHeight - FLOATING_BALL_SIZE - FLOATING_BALL_EDGE_GAP * 2);
    const point = clampFloatingBallPoint(
      getFloatingBallSideLeft(),
      FLOATING_BALL_EDGE_GAP + Math.min(1, Math.max(0, yRatio)) * availableHeight,
    );
    setFloatingBallPoint(point.left, point.top);
    dock.shell.dataset.side = side;
  }

  function getFloatingBallSideLeft(side = settings.floatingBallSide) {
    return normalizeFloatingBallSide(side) === "left"
      ? FLOATING_BALL_EDGE_GAP
      : Math.max(FLOATING_BALL_EDGE_GAP, window.innerWidth - FLOATING_BALL_SIZE - FLOATING_BALL_EDGE_GAP);
  }

  function getDefaultFloatingBallYRatio() {
    const availableHeight = Math.max(1, window.innerHeight - FLOATING_BALL_SIZE - FLOATING_BALL_EDGE_GAP * 2);
    const bottomGap = window.innerWidth <= 520 ? 80 : 104;
    const top = window.innerHeight - FLOATING_BALL_SIZE - bottomGap;
    return Math.min(1, Math.max(0, (top - FLOATING_BALL_EDGE_GAP) / availableHeight));
  }

  function updateFloatingBallPanelPlacement() {
    const rect = dock.shell.getBoundingClientRect();
    dock.shell.dataset.panelPlacement = rect.top + rect.height / 2 > window.innerHeight / 2 ? "above" : "below";
    updateFloatingBallPanelPosition();
  }

  function updateFloatingBallPanelPosition() {
    const activePanel = dock.shell.dataset.settingsOpen === "true"
      ? dock.floatingSettings
      : dock.shell.dataset.panelOpen === "true"
        ? dock.panel
        : null;
    if (!activePanel || activePanel.hidden) return;
    const margin = 12;
    const gap = 10;
    const shellRect = dock.shell.getBoundingClientRect();
    const preferredWidth = activePanel === dock.panel ? FLOATING_HOME_WIDTH : 320;
    const panelWidth = Math.max(0, Math.min(preferredWidth, window.innerWidth - margin * 2));
    activePanel.style.width = `${panelWidth}px`;
    const panelRect = activePanel.getBoundingClientRect();
    const preferredLeft = normalizeFloatingBallSide(settings.floatingBallSide) === "left"
      ? shellRect.right + gap
      : shellRect.left - gap - panelWidth;
    const left = Math.min(
      Math.max(margin, window.innerWidth - panelWidth - margin),
      Math.max(margin, preferredLeft),
    );
    const maxTop = Math.max(margin, window.innerHeight - Math.min(panelRect.height, window.innerHeight - margin * 2) - margin);
    const preferredTop = shellRect.top - 14;
    const top = Math.min(maxTop, Math.max(margin, preferredTop));
    activePanel.style.left = `${left}px`;
    activePanel.style.top = `${top}px`;
  }

  function normalizeFloatingBallClickAction(value) {
    return value === "panel" ? "panel" : "toggle";
  }

  function normalizeFloatingBallSide(value) {
    return value === "left" ? "left" : "right";
  }

  function normalizeFloatingBallTransparency(value) {
    const parsed = Number(value);
    return Math.min(100, Math.max(0, Number.isFinite(parsed) ? parsed : DEFAULT_SETTINGS.floatingBallTransparency));
  }

  function applyFloatingBallPreferences() {
    const transparency = normalizeFloatingBallTransparency(settings.floatingBallTransparency);
    dock.shell.style.setProperty("--collapsed-opacity", String((100 - transparency) / 100));
    dock.shell.dataset.compact = String(settings.floatingBallCompact === true);
    if (settings.floatingBallClickAction !== "panel") toggleFloatingBallPanel(false);
    if (settings.floatingBallClickAction === "panel") dock.button.setAttribute("aria-haspopup", "dialog");
    else dock.button.removeAttribute("aria-haspopup");
    applyFloatingBallPosition();
    updateDock();
  }

  function syncFloatingBallVisibility() {
    const disabledForSite = Object.entries(settings.floatingBallDisabledHosts || {})
      .some(([rule, disabled]) => disabled === true && floatingBallRuleMatchesPage(rule));
    dock.host.hidden = !IS_TOP_FRAME
      || floatingBallSessionHidden
      || settings.floatingBallEnabled !== true
      || disabledForSite;
    if (dock.host.hidden) {
      toggleFloatingBallPanel(false);
      toggleFloatingBallSettings(false);
      stopMangaPageTranslation();
      clearMangaPageDiscovery();
    }
    else {
      applyFloatingBallPosition();
      scheduleMangaPageScan(500);
    }
    updateMangaPageButton();
  }

  function floatingBallRuleMatchesPage(rule) {
    const normalized = String(rule || "").trim();
    const hostname = location.hostname.toLowerCase();
    if (!normalized || !hostname) return false;
    if (!normalized.includes("*") && !/[/:]/.test(normalized)) {
      const domain = normalized.toLowerCase().replace(/^\.+|\.+$/g, "");
      return hostname === domain || hostname.endsWith(`.${domain}`);
    }
    const source = normalized
      .replace(/[|\\{}()[\]^$+?.]/g, "\\$&")
      .replace(/\*/g, ".*");
    let matcher;
    try {
      matcher = new RegExp(`^${source}$`, "i");
    } catch {
      return false;
    }
    const path = `${hostname}${location.pathname}${location.search}${location.hash}`;
    const hrefWithoutProtocol = location.href.replace(/^[a-z][a-z\d+.-]*:\/\//i, "");
    return [hostname, path, hrefWithoutProtocol, location.href].some((candidate) => matcher.test(candidate));
  }

  function updateDock() {
    const copy = {
      idle: [t(translations.size ? "content.dock.continue" : "content.dock.translate"), t("content.dock.target", { language: I18n.languageLabel(settings.targetLanguage) })],
      preparing: [t("content.dock.preparing"), t("content.dock.finding")],
      translating: [t("content.dock.translating"), t("content.dock.paragraphs", { done: progressDone, total: progressTotal })],
      translated: [t("content.dock.showSource"), progressDone < progressTotal
        ? t("content.dock.completedPartial", { done: progressDone, total: progressTotal })
        : t("content.dock.completed", { count: translations.size })],
      hidden: [t("content.dock.showTranslation"), progressDone < progressTotal
        ? t("content.dock.hiddenPartial", { done: progressDone, total: progressTotal })
        : t("content.dock.hidden", { count: translations.size })],
      error: [t("content.dock.retry"), lastError || t("content.dock.failed")],
    }[phase] || [t("content.dock.translate"), t("content.dock.defaultHint")];

    dock.shell.dataset.phase = phase;
    const panelOpen = dock.shell.dataset.panelOpen === "true";
    const mainAction = settings.floatingBallClickAction === "panel"
      ? t(panelOpen ? "content.dock.closePanel" : "content.dock.openPanel")
      : copy[0];
    dock.button.setAttribute("aria-label", `${mainAction}。${copy[1]}`);
    dock.button.title = `${mainAction}：${copy[1]}`;
    dock.mark.dataset.state = phase;
    dock.panel.setAttribute("aria-label", t("content.dock.panelLabel"));
    dock.panelFrame.title = t("content.dock.panelLabel");
    dock.closeButton.setAttribute("aria-label", t("content.dock.closeFloatingBall"));
    dock.closeButton.title = t("content.dock.closeFloatingBall");
    dock.floatingSettings.setAttribute("aria-label", t("content.floatingSettings.title"));
    dock.floatingSettingsTitle.textContent = t("content.floatingSettings.title");
    dock.floatingSettingsClose.setAttribute("aria-label", t("common.close"));
    dock.floatingSettingsClose.title = t("common.close");
    dock.floatingSettingsCompactLabel.textContent = t("content.floatingSettings.compact");
    dock.floatingSettingsHideLabel.textContent = t("content.floatingSettings.hide");
    dock.floatingSettingsSessionLabel.textContent = t("content.floatingSettings.hideSession");
    updateFloatingSettingsChoiceLabel(dock.floatingSettingsPermanentLabel, t("content.floatingSettings.hidePermanent"));
    updateFloatingSettingsChoiceLabel(dock.floatingSettingsSiteLabel, t("content.floatingSettings.hideSite"));
    dock.floatingSettingsHide.textContent = t("content.floatingSettings.hideAction");
    dock.floatingSettingsMore.firstElementChild.textContent = t("content.floatingSettings.more");
    syncFloatingBallSettingsControls();
    const percent = progressTotal ? Math.round((progressDone / progressTotal) * 100) : 0;
    dock.shell.style.setProperty("--progress", `${Math.max(12, Math.min(100, percent)) * 3.6}deg`);
  }

  function updateFloatingSettingsChoiceLabel(element, label) {
    const note = document.createElement("small");
    note.textContent = t("content.floatingSettings.restoreInSettings");
    element.replaceChildren(document.createTextNode(`${label} `), note);
  }

  function setPhase(nextPhase, { done, total, error } = {}) {
    phase = nextPhase;
    if (typeof done === "number") progressDone = done;
    if (typeof total === "number") progressTotal = total;
    if (typeof error === "string") lastError = error;
    if (nextPhase !== "error") lastError = "";
    updateDock();
    notifyPageTranslationStatus();
  }

  function notifyPageTranslationStatus() {
    chrome.runtime
      .sendMessage({ type: "LIGHT_TRANSLATE_STATUS_CHANGED", status: getStatus() })
      .catch(() => null);
  }

  function togglePageTranslation() {
    if (phase === "translating" || phase === "preparing") {
      cancelTranslation();
      if (translations.size) hideTranslations();
      else setPhase("idle", { done: 0, total: 0 });
      return;
    }
    if (phase === "translated") {
      hideTranslations();
      return;
    }
    if (phase === "hidden") {
      showTranslations();
      return;
    }
    startPageTranslation();
  }

  async function startPageTranslation({ automatic = false } = {}) {
    pageTranslationActive = false;
    dynamicDirty = false;
    window.clearTimeout(dynamicTimer);
    if (configuredSourceAlreadyInTargetLanguage()) {
      setPhase("error", { error: t("content.page.alreadyTarget", { language: I18n.languageLabel(settings.targetLanguage) }) });
      return;
    }

    setPhase("preparing", { done: translations.size, total: 0 });
    resetLazyTranslation({ releasePending: true });
    const currentRun = ++runId;
    const scan = await collectCandidates(document, {
      targetLanguage: settings.targetLanguage,
      isCurrent: () => currentRun === runId,
    });
    if (scan.aborted || currentRun !== runId) return;
    const { candidates, eligibleCount, targetLanguageCount } = scan;
    dock.host.dataset.lytCandidateCount = String(candidates.length);
    if (!candidates.length) {
      const error = eligibleCount > 0 && targetLanguageCount === eligibleCount
        ? t("content.page.alreadyTarget", { language: I18n.languageLabel(settings.targetLanguage) })
        : t("content.page.noContent");
      setPhase("error", { error });
      return;
    }

    if (automatic) {
      const health = await chrome.runtime.sendMessage({ type: "LIGHT_TRANSLATE_HEALTH" }).catch(() => null);
      const serviceHealth = health?.data?.services?.[settings.translationService];
      if (!health?.ok || serviceHealth?.available === false) {
        candidates.forEach(releaseCandidate);
        setPhase("error", { error: t("content.page.serviceNotReady") });
        return;
      }
      if (currentRun !== runId) {
        candidates.forEach(releaseCandidate);
        return;
      }
    }

    progressDone = translations.size;
    progressTotal = translations.size + candidates.length;
    pageTranslationActive = true;

    const immediate = [];
    const deferred = [];
    const prefetchMargin = getViewportPrefetchMargin();
    for (const candidate of candidates) {
      if (Core.isNearViewport(candidate.blockContainer.getBoundingClientRect(), window.innerHeight, prefetchMargin)) {
        immediate.push(candidate);
      } else {
        deferred.push(candidate);
      }
    }

    dock.host.dataset.lytImmediateCount = String(immediate.length);
    dock.host.dataset.lytDeferredCount = String(deferred.length);
    registerDeferredCandidates(deferred, currentRun);
    setPhase("translating", { done: progressDone, total: progressTotal });

    try {
      await translateCandidateGroup(immediate, currentRun);
      if (currentRun !== runId) return;
      document.documentElement.classList.remove("lyt-hide-translations");
      setPhase("translated", { done: progressDone, total: progressTotal });
    } catch (error) {
      if (currentRun !== runId) return;
      pageTranslationActive = false;
      resetLazyTranslation({ releasePending: true });
      setPhase("error", {
        done: progressDone,
        total: progressTotal,
        error: humanizeError(error),
      });
    } finally {
      if (dynamicDirty && currentRun === runId && phase === "translated") {
        dynamicDirty = false;
        scheduleDynamicTranslation();
      }
    }
  }

  async function translateCandidateGroup(candidates, currentRun, { trackPageProgress = true } = {}) {
    const availableCandidates = candidates.filter((candidate) => (
      isCandidateConnected(candidate)
      && !translations.has(candidate.key)
      && !activeCandidates.has(candidate.key)
      && isCandidate(candidate)
    ));
    if (!availableCandidates.length) return;

    const groupedByText = new Map();
    for (const candidate of availableCandidates) {
      const text = candidate.translationText || extractCandidateText(candidate);
      const context = isContextAwareTranslationEnabled() ? candidate.translationContext : null;
      const groupingKey = context ? `${text}\0${JSON.stringify(context)}` : text;
      const existing = groupedByText.get(groupingKey);
      if (existing) existing.candidates.push(candidate);
      else groupedByText.set(groupingKey, { text, context, candidates: [candidate] });
    }

    const items = [...groupedByText.values()].map((item, index) => ({
      ...item,
      id: `p_${index}_${Core.stableHash(`${settings.sourceLanguage}_${settings.targetLanguage}_${settings.aiExpert}_${item.text}_${JSON.stringify(item.context || null)}`)}`,
    }));
    const batches = Core.splitIntoBatches(items, {
      maxItems: BATCH_MAX_ITEMS,
      maxChars: BATCH_MAX_CHARS,
    });
    const errors = [];
    let completedCandidates = 0;
    for (const candidate of availableCandidates) activeCandidates.set(candidate.key, candidate);

    await Promise.all(batches.map(async (batch) => {
      if (currentRun !== runId) return;
      const placeholders = new Map();
      for (const item of batch) {
        placeholders.set(item.id, item.candidates.map((candidate) => addTranslationNode(candidate, "")));
      }

      try {
        const response = await requestTranslation(batch);
        if (currentRun !== runId) {
          for (const nodes of placeholders.values()) {
            for (const node of nodes) removeLoadingNode(node);
          }
          return;
        }

        const byId = new Map((response.translations || []).map((item) => [item.id, item.translation]));
        const failuresById = new Map((response.failures || []).map((item) => [item.id, item]));
        for (const item of batch) {
          const nodes = placeholders.get(item.id) || [];
          const translation = byId.get(item.id);
          if (!translation) {
            const failure = failuresById.get(item.id);
            const itemError = new Error(failure?.message || t("error.EMPTY_TRANSLATION"));
            itemError.code = failure?.code || "EMPTY_TRANSLATION";
            item.candidates.forEach((candidate, index) => {
              showTranslationError(candidate, nodes[index], itemError);
            });
            errors.push(itemError);
            continue;
          }
          item.candidates.forEach((candidate, index) => fillTranslationNode(candidate, nodes[index], translation));
          completedCandidates += item.candidates.length;
          if (trackPageProgress) {
            progressDone += item.candidates.length;
            updateDock();
          }
        }
      } catch (error) {
        if (currentRun !== runId) {
          for (const nodes of placeholders.values()) {
            for (const node of nodes) removeLoadingNode(node);
          }
          return;
        }
        for (const item of batch) {
          const nodes = placeholders.get(item.id) || [];
          item.candidates.forEach((candidate, index) => {
            showTranslationError(candidate, nodes[index], error);
          });
        }
        errors.push(error);
      }
    }));

    for (const candidate of availableCandidates) activeCandidates.delete(candidate.key);
    if (errors.length && !completedCandidates) throw errors[0];
  }

  function registerDeferredCandidates(candidates, currentRun) {
    if (!candidates.length || currentRun !== runId) return;
    if (!("IntersectionObserver" in window)) {
      queueLazyCandidates(candidates, currentRun);
      return;
    }

    if (!lazyObserver) {
      lazyObserver = new IntersectionObserver((entries) => {
        if (currentRun !== runId) return;
        const ready = [];
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const targetCandidates = deferredTargets.get(entry.target);
          lazyObserver?.unobserve(entry.target);
          deferredTargets.delete(entry.target);
          if (!targetCandidates) continue;
          for (const candidate of targetCandidates) {
            deferredCandidates.delete(candidate.key);
            ready.push(candidate);
          }
        }
        queueLazyCandidates(ready, currentRun);
      }, {
        root: null,
        rootMargin: `${getViewportPrefetchMargin()}px 0px`,
        threshold: 0,
      });
    }

    for (const candidate of candidates) {
      if (!isCandidateConnected(candidate) || translations.has(candidate.key) || activeCandidates.has(candidate.key)) continue;
      deferredCandidates.set(candidate.key, candidate);
      let targetCandidates = deferredTargets.get(candidate.blockContainer);
      if (!targetCandidates) {
        targetCandidates = new Set();
        deferredTargets.set(candidate.blockContainer, targetCandidates);
        lazyObserver.observe(candidate.blockContainer);
      }
      targetCandidates.add(candidate);
    }
  }

  function queueLazyCandidates(candidates, currentRun) {
    if (currentRun !== runId) return;
    for (const candidate of candidates) {
      if (!isCandidateConnected(candidate) || translations.has(candidate.key) || activeCandidates.has(candidate.key)) continue;
      readyCandidates.set(candidate.key, candidate);
    }
    if (!readyCandidates.size) return;

    window.clearTimeout(lazyFlushTimer);
    lazyFlushTimer = window.setTimeout(() => {
      const nextCandidates = [...readyCandidates.values()];
      readyCandidates.clear();
      void (async () => {
        if (currentRun !== runId || !["translated", "hidden", "translating"].includes(phase)) return;
        try {
          await translateCandidateGroup(nextCandidates, currentRun);
          if (currentRun === runId) updateDock();
        } catch (error) {
          if (currentRun !== runId) return;
          if (!translations.size) {
            setPhase("error", {
              done: progressDone,
              total: progressTotal,
              error: humanizeError(error),
            });
          }
        }
      })();
    }, LAZY_FLUSH_DELAY);
  }

  function resetLazyTranslation({ releasePending = false } = {}) {
    if (releasePending) {
      for (const candidate of deferredCandidates.values()) releaseCandidate(candidate);
      for (const candidate of readyCandidates.values()) releaseCandidate(candidate);
      for (const candidate of activeCandidates.values()) {
        if (!translations.has(candidate.key)) releaseCandidate(candidate);
      }
    }
    lazyObserver?.disconnect();
    lazyObserver = null;
    deferredTargets = new Map();
    window.clearTimeout(lazyFlushTimer);
    lazyFlushTimer = null;
    deferredCandidates.clear();
    readyCandidates.clear();
    activeCandidates.clear();
  }

  async function requestTranslation(batch, {
    targetLanguage = settings.targetLanguage,
    translationChoice = resolveScopedTranslationChoice("inherit"),
  } = {}) {
    const contextAware = isContextAwareTranslationEnabled(translationChoice.service);
    const response = await chrome.runtime.sendMessage({
      type: "LIGHT_TRANSLATE_BATCH",
      payload: {
        service: translationChoice.service,
        aiProvider: translationChoice.provider,
        aiModel: translationChoice.model,
        sourceLanguage: settings.sourceLanguage,
        targetLanguage,
        aiExpert: settings.aiExpert,
        contextAware,
        pageContext: contextAware ? getPageTranslationContext() : undefined,
        items: batch.map(({ id, text, context }) => ({
          id,
          text,
          context: contextAware ? context : undefined,
        })),
      },
    });

    if (!response?.ok) {
      const error = new Error(response?.error?.message || t("content.requestFailed"));
      error.code = response?.error?.code;
      throw error;
    }
    return response.data;
  }

  function resolveScopedTranslationChoice(value) {
    const selected = String(value || "inherit");
    if (selected === "google" || selected === "bing") return { service: selected, provider: "", model: "" };
    const match = selected.match(/^ai:([^:]+):(.+)$/);
    if (match) {
      try {
        return {
          service: "ai",
          provider: decodeURIComponent(match[1]),
          model: decodeURIComponent(match[2]),
        };
      } catch (_) {}
    }
    return {
      service: settings.translationService === "openai" ? "ai" : settings.translationService,
      provider: settings.aiProvider,
      model: settings.aiModel,
    };
  }

  function isContextAwareTranslationEnabled(service = settings.translationService) {
    return ["ai", "openai"].includes(service) && settings.contextAwareTranslation === true;
  }

  function getPageTranslationContext() {
    const description = document.querySelector('meta[name="description" i],meta[property="og:description" i]')?.content;
    return {
      title: Core.normalizeText(document.title).slice(0, 300),
      description: Core.normalizeText(description).slice(0, 800),
      language: String(document.documentElement.lang || "").slice(0, 40),
    };
  }

  async function collectCandidates(root, {
    targetLanguage = settings.targetLanguage,
    isCurrent = () => true,
  } = {}) {
    const scope = root instanceof Document ? (root.body || root.documentElement) : root;
    if (!(scope instanceof Element)) {
      return { candidates: [], eligibleCount: 0, targetLanguageCount: 0, aborted: false };
    }

    const scanIndex = indexedTextNodes;
    const candidates = [];
    const validityCache = new WeakMap();
    const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (scanIndex.has(node)) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        if (
          !parent
          || !Core.normalizeText(node.nodeValue)
          || !isValidTextParent(parent, validityCache)
        ) {
          return NodeFilter.FILTER_REJECT;
        }
        return NodeFilter.FILTER_ACCEPT;
      },
    });

    let sameBlockContainer = null;
    let sameInlineNodes = [];

    const flush = () => {
      if (!sameBlockContainer || !sameInlineNodes.length) return;
      const textNodes = sameInlineNodes;
      const blockContainer = sameBlockContainer;
      sameInlineNodes = [];
      sameBlockContainer = null;

      for (const node of textNodes) scanIndex.add(node);
      const text = extractTextNodesText(textNodes);
      if (
        isBrandLogoText(textNodes)
        || isSpecialText(text)
        || !Core.shouldTranslateText(text, { minLength: 2, maxLength: Number.POSITIVE_INFINITY })
      ) {
        return;
      }

      const candidate = {
        key: textNodes[0],
        textNodes,
        blockContainer,
        text,
        translationText: text,
        inlineTemplates: new Map(),
      };
      prepareInlineStructure(candidate);
      candidates.push(candidate);
    };

    await walkTextNodesInSlices(walker, (textNode) => {
      const blockContainer = findBlockContainer(textNode, scope);
      if (!blockContainer) return;

      const boundaryNode = findTopMostOnlyChildInlineContainer(textNode, blockContainer) || textNode;
      let previousSibling = boundaryNode.previousSibling;
      while (previousSibling?.nodeType === Node.TEXT_NODE && !previousSibling.textContent?.trim()) {
        previousSibling = previousSibling.previousSibling;
      }
      const startsAfterBlockBoundary = Boolean(previousSibling && (
        previousSibling.nodeName === "BR"
        || previousSibling.nodeName === "LI"
        || (previousSibling.nodeType === Node.ELEMENT_NODE && isBlockBox(previousSibling))
      ));

      if (sameBlockContainer && (sameBlockContainer !== blockContainer || startsAfterBlockBoundary)) {
        flush();
      }
      if (!sameBlockContainer) sameBlockContainer = blockContainer;
      sameInlineNodes.push(textNode);
    }, isCurrent);
    flush();
    if (!isCurrent()) {
      for (const candidate of candidates) {
        for (const node of candidate.textNodes) scanIndex.delete(node);
      }
      return { candidates: [], eligibleCount: 0, targetLanguageCount: 0, aborted: true };
    }

    const orderedCandidates = candidates
      .map((candidate, index) => ({
        candidate,
        index,
        priority: Core.viewportPriority(candidate.blockContainer.getBoundingClientRect(), window.innerHeight),
      }))
      .sort((a, b) => a.priority - b.priority || a.index - b.index)
      .map((item) => item.candidate);
    const detectLanguage = typeof chrome.i18n?.detectLanguage === "function"
      ? (text) => chrome.i18n.detectLanguage(text)
      : null;
    const targetLanguageMatches = await Core.mapWithConcurrency(
      orderedCandidates,
      TEXT_LANGUAGE_DETECTION_CONCURRENCY,
      (candidate) => (
        isCurrent()
          ? Core.isReliablyTargetLanguage(candidate.text, targetLanguage, detectLanguage)
          : false
      ),
    );
    if (!isCurrent()) {
      for (const candidate of candidates) {
        for (const node of candidate.textNodes) scanIndex.delete(node);
      }
      return { candidates: [], eligibleCount: 0, targetLanguageCount: 0, aborted: true };
    }

    const translatableCandidates = orderedCandidates.filter((_candidate, index) => !targetLanguageMatches[index]);
    assignTranslationContexts(translatableCandidates);

    return {
      candidates: translatableCandidates,
      eligibleCount: orderedCandidates.length,
      targetLanguageCount: targetLanguageMatches.filter(Boolean).length,
      aborted: false,
    };
  }

  function walkTextNodesInSlices(walker, visit, isCurrent = () => true) {
    return new Promise((resolve) => {
      const schedule = typeof window.requestIdleCallback === "function"
        ? (callback) => window.requestIdleCallback(callback, { timeout: 100 })
        : (callback) => window.setTimeout(() => callback({ didTimeout: true, timeRemaining: () => 8 }), 0);

      const processSlice = (deadline) => {
        if (!isCurrent()) {
          resolve();
          return;
        }
        const sliceStartedAt = performance.now();
        const availableTime = Number(deadline?.timeRemaining?.()) || 0;
        const budget = Math.max(4, Math.min(12, availableTime || (deadline?.didTimeout ? 4 : 8)));
        let processed = 0;

        while (processed === 0 || performance.now() - sliceStartedAt < budget) {
          if (!isCurrent()) {
            resolve();
            return;
          }
          const textNode = walker.nextNode();
          if (!textNode) {
            resolve();
            return;
          }
          visit(textNode);
          processed += 1;
        }
        schedule(processSlice);
      };

      schedule(processSlice);
    });
  }

  function assignTranslationContexts(candidates) {
    for (let index = 0; index < candidates.length; index += 1) {
      const before = candidates
        .slice(Math.max(0, index - NEIGHBOR_CONTEXT_ITEMS), index)
        .map((candidate) => candidate.text)
        .join("\n");
      const after = candidates
        .slice(index + 1, index + 1 + NEIGHBOR_CONTEXT_ITEMS)
        .map((candidate) => candidate.text)
        .join("\n");
      candidates[index].translationContext = {
        before: before.slice(-MAX_NEIGHBOR_CONTEXT_CHARS),
        after: after.slice(0, MAX_NEIGHBOR_CONTEXT_CHARS),
      };
    }
  }

  function isValidTextParent(startElement, cache) {
    if (cache.has(startElement)) return cache.get(startElement);
    let element = startElement;
    const visited = [];
    let valid = true;

    // Match Sider's boundary: site-wide translate="no" / .notranslate flags
    // on <html> or <body> are commonly used to disable Chrome's built-in
    // translator, but must not make every real page text node ineligible.
    while (element && element.nodeName !== "BODY" && element !== document.documentElement) {
      visited.push(element);
      if (cache.has(element)) {
        valid = cache.get(element);
        break;
      }
      if (
        element.matches(SKIP_SELECTOR)
        || element.isContentEditable
        || (element.nodeName === "CODE" && isBlockBox(element))
      ) {
        valid = false;
        break;
      }
      const style = getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse" || Number(style.opacity) === 0) {
        valid = false;
        break;
      }
      element = element.parentElement;
    }

    for (const item of visited) cache.set(item, valid);
    return valid;
  }

  function isInlineBox(element) {
    const display = getComputedStyle(element).display;
    return ["none", "contents", "math", "ruby"].includes(display) || display.includes("inline");
  }

  function isBlockBox(element) {
    return !isInlineBox(element);
  }

  function findBlockContainer(node, scope) {
    let parent = node.parentElement;
    while (parent && parent !== scope && parent.nodeName !== "BODY" && isInlineBox(parent)) {
      parent = parent.parentElement;
    }
    return parent;
  }

  function findTopMostInlineContainer(node, blockContainer) {
    let parent = node.parentElement;
    let lastInline = null;
    while (parent && parent !== blockContainer && parent.nodeName !== "BODY" && isInlineBox(parent)) {
      lastInline = parent;
      parent = parent.parentElement;
    }
    return lastInline;
  }

  function findTopMostOnlyChildInlineContainer(node, blockContainer) {
    let parent = node.parentElement;
    let lastInline = null;
    while (
      parent
      && parent !== blockContainer
      && parent.nodeName !== "BODY"
      && isInlineBox(parent)
      && parent.childNodes.length === 1
    ) {
      lastInline = parent;
      parent = parent.parentElement;
    }
    return lastInline;
  }

  function isCandidateConnected(candidate) {
    return Boolean(candidate?.key?.isConnected && candidate.blockContainer?.isConnected);
  }

  function isCandidate(candidate) {
    if (!isCandidateConnected(candidate)) return false;
    if (translations.has(candidate.key) || activeCandidates.has(candidate.key)) return false;
    if (!isValidTextParent(candidate.key.parentElement, new WeakMap())) return false;
    if (!candidate.blockContainer.getClientRects().length) return false;
    const text = extractCandidateText(candidate);
    return Core.shouldTranslateText(text, { minLength: 2, maxLength: Number.POSITIVE_INFINITY })
      && !isSpecialText(text);
  }

  function extractTextNodesText(textNodes) {
    return Core.normalizeText(textNodes.map((node) => node.nodeValue || "").join(""));
  }

  function extractCandidateText(candidate) {
    return extractTextNodesText(candidate.textNodes);
  }

  function prepareInlineStructure(candidate) {
    if (candidate.textNodes.length <= 1) return;

    let markerIndex = 1;
    candidate.translationText = candidate.textNodes.map((node) => {
      const rawText = node.nodeValue || "";
      const parent = node.parentElement;
      const inlineContainer = parent && parent !== candidate.blockContainer
        ? findTopMostOnlyChildInlineContainer(node, candidate.blockContainer)
        : null;
      if (!inlineContainer) return rawText;

      const marker = `lt${markerIndex++}`;
      candidate.inlineTemplates.set(marker, inlineContainer.cloneNode(true));
      return `<${marker}>${rawText}</${marker}>`;
    }).join("").trim();
  }

  function findDeepestElement(element) {
    let current = element;
    while (current.firstElementChild) current = current.firstElementChild;
    return current;
  }

  function parseTranslatedStructure(translatedText) {
    const separatorPattern = /([^]*?)<\s*lt\s*(\d+)\s*>([^]*?)<\/\s*lt\s*(\d+)\s*>/giu;
    const markerPattern = /<\/?\s*lt\s*\d+\s*>/giu;
    const parts = [];
    const restText = String(translatedText || "").replace(
      separatorPattern,
      (_match, headText, openingIndex, markedText, closingIndex) => {
        if (headText) parts.push({ text: headText.replace(markerPattern, "") });
        if (markedText) {
          if (openingIndex === closingIndex) parts.push({ marker: `lt${openingIndex}`, text: markedText });
          else parts.push({ text: markedText.replace(markerPattern, "") });
        }
        return "";
      },
    );
    if (restText) parts.push({ text: restText.replace(markerPattern, "") });
    return parts;
  }

  function buildTranslatedFragment(candidate, translatedText) {
    const fragment = document.createDocumentFragment();
    for (const part of parseTranslatedStructure(translatedText)) {
      if (!part.marker) {
        fragment.append(document.createTextNode(part.text));
        continue;
      }

      const template = candidate.inlineTemplates.get(part.marker);
      if (!template) {
        fragment.append(document.createTextNode(part.text));
        continue;
      }

      const clone = template.cloneNode(true);
      const deepestElement = findDeepestElement(clone);
      if (
        !["SUP", "SUB"].includes(clone.nodeName)
        && !PRESERVE_INLINE_TEXT_TAGS.has(deepestElement.nodeName)
      ) {
        deepestElement.textContent = part.text;
      }
      fragment.append(clone);
    }
    return fragment;
  }

  function isSpecialText(value) {
    const text = Core.normalizeText(value);
    return (
      text.length < 2
      || /^(.){0,3}(\d*[,:._-])*\d+(.){0,5}$/u.test(text)
      || /^(([A-Z0-9]+[_-])*[A-Z0-9]){1,8}$/u.test(text)
      || /^\w+@\w+[.]\w+$/u.test(text)
      || /^(https?:\/\/|www\.)\S+$/iu.test(text)
      || /^@[\S]+$/u.test(text)
      || /^[-`~!@#$%^&*()_+=[\]{};:'",<.>/?]+$/u.test(text)
    );
  }

  function isBrandLogoText(textNodes) {
    const firstParent = textNodes[0]?.parentElement;
    if (!firstParent) return false;
    const labelledHost = firstParent.closest("[aria-label]");
    if (!labelledHost || !textNodes.every((node) => labelledHost.contains(node))) return false;
    return /\blogo\b/iu.test(labelledHost.getAttribute("aria-label") || "");
  }

  function releaseCandidate(candidate) {
    if (!candidate || translations.has(candidate.key)) return;
    for (const node of candidate.textNodes) indexedTextNodes.delete(node);
  }

  function addTranslationNode(candidate, translation) {
    const inline = shouldUseInlineTranslation(candidate.text);
    const node = document.createElement(TRANSLATION_NODE_NAME);
    node.className = "lyt-translation";
    if (inline) node.classList.add("lyt-translation--inline");
    node.dataset.lytState = translation ? "ready" : "loading";
    node.setAttribute("role", "note");
    node.setAttribute("lang", settings.targetLanguage);
    node.setAttribute("dir", "auto");

    const layout = document.createElement(inline ? TRANSLATION_INLINE_NODE_NAME : TRANSLATION_BLOCK_NODE_NAME);
    layout.className = inline
      ? "lyt-translation__layout lyt-translation__layout--inline"
      : "lyt-translation__layout lyt-translation__layout--block";
    const body = document.createElement(TRANSLATION_TEXT_NODE_NAME);
    body.className = "lyt-translation__body";
    layout.append(body);
    node.append(layout);
    if (translation) body.textContent = translation;
    else renderTranslationLoading(node);

    const lastTextNode = candidate.textNodes[candidate.textNodes.length - 1];
    const anchor = candidate.textNodes.length === 1
      ? lastTextNode
      : (findTopMostInlineContainer(lastTextNode, candidate.blockContainer) || lastTextNode);
    anchor.parentNode?.insertBefore(node, anchor.nextSibling);
    loadingNodes.add(node);
    return node;
  }

  function shouldUseInlineTranslation(text) {
    const raw = Core.normalizeText(text);
    if (/\p{Script=Han}/u.test(raw)) return raw.length <= 3;
    return raw.length <= 15 && raw.split(/\s+/u).filter(Boolean).length <= 2;
  }

  function fillTranslationNode(candidate, node, translation) {
    loadingNodes.delete(node);
    failedNodes.delete(candidate.key);
    if (isUnchangedTranslation(candidate, translation)) {
      node.remove();
      return;
    }

    node.dataset.lytState = "ready";
    node.setAttribute("role", "note");
    node.removeAttribute("aria-label");
    const body = node.querySelector(".lyt-translation__body");
    body.replaceChildren(buildTranslatedFragment(candidate, translation));
    translations.set(candidate.key, node);
    translatedCandidates.set(candidate.key, candidate);
    if (settings.translationOnly && phase !== "hidden") backupCandidateSource(candidate);
  }

  function isUnchangedTranslation(candidate, translation) {
    const source = String(candidate.translationText || extractCandidateText(candidate)).trim();
    const translated = String(translation || "").trim();
    return translated === source || translated.toLocaleLowerCase() === source.toLocaleLowerCase();
  }

  function renderTranslationLoading(node) {
    node.dataset.lytState = "loading";
    node.setAttribute("role", "status");
    node.setAttribute("aria-label", t("content.loading"));
    const body = node.querySelector(".lyt-translation__body");
    if (!body) return;

    const status = document.createElement("span");
    status.className = "lyt-translation__loading";
    status.innerHTML = '<svg class="lyt-translation__spinner" style="display:inline" width="12" height="12" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M10.034 1.621a.6.6 0 01-.716.455A6.07 6.07 0 003.53 12.103a.6.6 0 11-.884.812A7.27 7.27 0 019.58.905a.6.6 0 01.455.716zm2.473 1.428a.6.6 0 01.848.036 7.27 7.27 0 01-6.934 12.01.6.6 0 11.26-1.171 6.07 6.07 0 005.79-10.027.6.6 0 01.036-.848z" fill="currentColor"></path></svg>';
    body.replaceChildren(status);
  }

  function showTranslationError(candidate, node, error) {
    if (!candidate || !node) return;
    loadingNodes.delete(node);
    failedNodes.set(candidate.key, node);
    node.dataset.lytState = "error";
    node.setAttribute("role", "alert");
    node.removeAttribute("aria-label");

    const reason = humanizeError(error);
    const body = node.querySelector(".lyt-translation__body");
    if (!body) return;
    const failure = document.createElement("span");
    failure.className = "lyt-translation__failure";

    const retry = document.createElement("button");
    retry.type = "button";
    retry.className = "lyt-translation__retry";
    retry.setAttribute("aria-label", t("content.retryAria", { reason }));
    retry.title = t("content.retryTitle", { reason });
    retry.innerHTML = '<svg viewBox="0 0 16 16" width="12" height="12" aria-hidden="true"><path d="M1.705 8.005a.75.75 0 0 1 .834.656 5.5 5.5 0 0 0 9.592 2.97l-1.204-1.204a.25.25 0 0 1 .177-.427h3.646a.25.25 0 0 1 .25.25v3.646a.25.25 0 0 1-.427.177l-1.38-1.38A7.002 7.002 0 0 1 1.05 8.84a.75.75 0 0 1 .656-.834ZM8 2.5a5.487 5.487 0 0 0-4.131 1.869l1.204 1.204A.25.25 0 0 1 4.896 6H1.25A.25.25 0 0 1 1 5.75V2.104a.25.25 0 0 1 .427-.177l1.38 1.38A7.002 7.002 0 0 1 14.95 7.16a.75.75 0 0 1-1.49.178A5.5 5.5 0 0 1 8 2.5Z" fill="currentColor"></path></svg>';
    retry.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      retryFailedCandidate(candidate, node);
    });

    const message = document.createElement("span");
    message.className = "lyt-translation__failure-reason";
    message.textContent = t("content.failure", { reason });
    failure.append(retry, message);
    body.replaceChildren(failure);
  }

  async function retryFailedCandidate(candidate, node) {
    if (!node?.isConnected || activeCandidates.has(candidate.key)) return;
    const retryRun = runId;
    const text = candidate.translationText || extractCandidateText(candidate);
    const context = isContextAwareTranslationEnabled() ? candidate.translationContext : null;
    const item = {
      id: `retry_${Core.stableHash(`${settings.sourceLanguage}_${settings.targetLanguage}_${settings.aiExpert}_${text}_${JSON.stringify(context || null)}`)}`,
      text,
      context,
      candidates: [candidate],
    };

    failedNodes.delete(candidate.key);
    loadingNodes.add(node);
    activeCandidates.set(candidate.key, candidate);
    renderTranslationLoading(node);

    try {
      const response = await requestTranslation([item]);
      if (retryRun !== runId || !node.isConnected) return;
      const translation = response.translations?.find((entry) => entry.id === item.id)?.translation;
      if (!translation) {
        const failure = response.failures?.find((entry) => entry.id === item.id);
        const error = new Error(failure?.message || t("error.EMPTY_TRANSLATION"));
        error.code = failure?.code || "EMPTY_TRANSLATION";
        throw error;
      }
      fillTranslationNode(candidate, node, translation);
      if (pageTranslationActive) {
        progressDone = Math.min(progressTotal, progressDone + 1);
        if (phase === "error" || phase === "idle") {
          setPhase("translated", { done: progressDone, total: progressTotal });
        } else {
          updateDock();
        }
      }
    } catch (error) {
      if (retryRun === runId && node.isConnected) showTranslationError(candidate, node, error);
    } finally {
      activeCandidates.delete(candidate.key);
    }
  }

  function backupCandidateSource(candidate) {
    if (!candidate || sourceBackups.has(candidate.key)) return;
    const node = translations.get(candidate.key);
    if (!node?.parentNode) return;

    const backups = [];
    let previous = node.previousSibling;
    while (
      previous
      && !(previous instanceof Element && previous.classList.contains("lyt-translation"))
      && previous.nodeName !== "BR"
      && previous.nodeName !== "LI"
      && !(previous instanceof Element && isBlockBox(previous))
    ) {
      const beforePrevious = previous.previousSibling;
      if (previous.nodeType === Node.TEXT_NODE) {
        backups.push({ node: previous, type: "text", value: previous.nodeValue || "" });
        previous.nodeValue = "";
      } else if (previous instanceof HTMLElement) {
        backups.push({ node: previous, type: "element", value: previous.style.display });
        previous.style.display = "none";
      }
      previous = beforePrevious;
    }
    sourceBackups.set(candidate.key, backups);
    node.classList.add("lyt-translation--replacement");
  }

  function restoreAllCandidateSources() {
    for (const candidateKey of [...sourceBackups.keys()]) restoreCandidateSource(candidateKey);
  }

  function restoreCandidateSource(candidateKey) {
    const backups = sourceBackups.get(candidateKey);
    if (!backups) return;
    const translationNode = translations.get(candidateKey);
    translationNode?.classList.remove("lyt-translation--replacement");
    for (const backup of backups) {
      if (backup.type === "text") backup.node.nodeValue = backup.value;
      else if (backup.type === "element" && backup.node instanceof HTMLElement) {
        backup.node.style.display = backup.value;
      }
    }
    sourceBackups.delete(candidateKey);
  }

  function removeLoadingNode(node) {
    loadingNodes.delete(node);
    if (node?.dataset?.lytState === "loading") node.remove();
  }

  function hideTranslations() {
    if (settings.translationOnly) restoreAllCandidateSources();
    document.documentElement.classList.add("lyt-hide-translations");
    setPhase("hidden", { done: progressDone, total: progressTotal });
  }

  function showTranslations() {
    document.documentElement.classList.remove("lyt-hide-translations");
    if (settings.translationOnly) {
      for (const candidate of translatedCandidates.values()) backupCandidateSource(candidate);
    }
    setPhase("translated", { done: progressDone, total: progressTotal });
  }

  function getSiteAutoTranslateOverride() {
    const host = String(location.hostname || "").toLowerCase();
    if (host && Object.prototype.hasOwnProperty.call(settings.autoTranslateHosts || {}, host)) {
      return settings.autoTranslateHosts[host] === true;
    }
    return null;
  }

  function hasAutomaticTranslationRule() {
    const siteOverride = getSiteAutoTranslateOverride();
    if (siteOverride !== null) return siteOverride;
    return settings.autoTranslate === true
      || Object.values(settings.autoTranslateLanguages || {}).some((enabled) => enabled === true);
  }

  function shouldAutoTranslatePage(pageLanguage) {
    const siteOverride = getSiteAutoTranslateOverride();
    if (siteOverride !== null) return siteOverride;
    return settings.autoTranslate === true
      || settings.autoTranslateLanguages?.[Core.normalizeLanguage(pageLanguage)] === true;
  }

  function collectPageLanguageSample(maxChars = 4000) {
    const root = document.body || document.documentElement;
    if (!root) return "";
    const parts = [];
    let length = 0;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (length < maxChars) {
      const node = walker.nextNode();
      if (!node) break;
      const parent = node.parentElement;
      if (!parent || parent.closest(SKIP_SELECTOR)) continue;
      const text = Core.normalizeText(node.nodeValue);
      if (!text) continue;
      const separatorLength = parts.length ? 1 : 0;
      const available = maxChars - length - separatorLength;
      if (available <= 0) break;
      parts.push(text.slice(0, available));
      length += separatorLength + Math.min(text.length, available);
    }
    return parts.join(" ");
  }

  async function detectPageLanguage() {
    const htmlLanguage = Core.normalizeLanguage(document.documentElement.lang);
    const sample = collectPageLanguageSample();
    if (sample.length >= 30 && chrome.i18n?.detectLanguage) {
      try {
        const result = await chrome.i18n.detectLanguage(sample);
        const detected = result?.languages?.[0];
        if (detected && (result.isReliable || detected.percentage >= 80)) {
          const language = Core.normalizeLanguage(detected.language);
          if (language && language !== "und") {
            lastDetectedPageLanguage = language;
            notifyPageTranslationStatus();
            return language;
          }
        }
      } catch {
        // HTML lang remains a useful fallback when browser detection is unavailable.
      }
    }
    lastDetectedPageLanguage = htmlLanguage;
    notifyPageTranslationStatus();
    return htmlLanguage;
  }

  function scheduleAutoTranslation(delay = 450) {
    window.clearTimeout(autoTranslationTimer);
    if (!hasAutomaticTranslationRule() || phase !== "idle") return;
    const routeKey = currentRouteKey;
    const targetLanguage = Core.normalizeLanguage(settings.targetLanguage);
    const signature = `${routeKey}|${targetLanguage}`;
    if (autoTranslationCheckedSignature === signature) return;
    autoTranslationTimer = window.setTimeout(async () => {
      if (!hasAutomaticTranslationRule() || phase !== "idle") return;
      const pageLanguage = await detectPageLanguage();
      if (
        routeKey !== currentRouteKey
        || !hasAutomaticTranslationRule()
        || phase !== "idle"
      ) return;
      if (pageLanguage) autoTranslationCheckedSignature = signature;
      if (!pageLanguage || !shouldAutoTranslatePage(pageLanguage) || pageLanguage === targetLanguage) return;
      startPageTranslation({ automatic: true });
    }, delay);
  }

  function getCurrentRouteKey() {
    return `${location.origin}${location.pathname}${location.search}`;
  }

  function handleRouteChange() {
    const nextRouteKey = getCurrentRouteKey();
    if (nextRouteKey === currentRouteKey) return false;
    currentRouteKey = nextRouteKey;
    autoTranslationCheckedSignature = "";
    lastDetectedPageLanguage = "";
    window.clearTimeout(autoTranslationTimer);
    window.clearTimeout(dynamicTimer);
    cancelTranslation();
    removeAllTranslations();
    resetImageTranslationRecords();
    setPhase("idle", { done: 0, total: 0 });
    window.setTimeout(async () => {
      await detectPageLanguage();
      scheduleAutoTranslation(0);
    }, 500);
    return true;
  }

  function observeRouteChanges() {
    window.addEventListener("popstate", handleRouteChange, { passive: true });
    window.setInterval(handleRouteChange, 500);
  }

  function cancelTranslation() {
    pageTranslationActive = false;
    dynamicDirty = false;
    window.clearTimeout(dynamicTimer);
    runId += 1;
    if (phase === "preparing") indexedTextNodes = new WeakSet();
    resetLazyTranslation({ releasePending: true });
    for (const node of [...loadingNodes]) removeLoadingNode(node);
  }

  function removeAllTranslations() {
    pageTranslationActive = false;
    dynamicDirty = false;
    window.clearTimeout(dynamicTimer);
    resetLazyTranslation();
    restoreAllCandidateSources();
    for (const node of translations.values()) node.remove();
    for (const node of [...loadingNodes]) node.remove();
    for (const node of failedNodes.values()) node.remove();
    translations.clear();
    translatedCandidates.clear();
    loadingNodes.clear();
    failedNodes.clear();
    indexedTextNodes = new WeakSet();
    document.documentElement.classList.remove("lyt-hide-translations");
  }

  function configuredSourceAlreadyInTargetLanguage() {
    if (settings.sourceLanguage === "auto") return false;
    return Core.normalizeLanguage(settings.sourceLanguage) === Core.normalizeLanguage(settings.targetLanguage);
  }

  function observeDynamicContent() {
    const observer = new MutationObserver((mutations) => {
      if (handleRouteChange()) return;
      if (!pageTranslationActive && !hasAutomaticTranslationRule()) return;
      for (const mutation of mutations) {
        if (mutation.type === "characterData") indexedTextNodes.delete(mutation.target);
      }
      if (!mutations.some(isRelevantDynamicMutation)) return;
      if (!pageTranslationActive) {
        scheduleAutoTranslation(250);
        return;
      }
      if (phase === "translating") dynamicDirty = true;
      else scheduleDynamicTranslation();
    });
    observer.observe(document.body || document.documentElement, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class", "style", "hidden", "open", "aria-expanded"],
      characterData: true,
    });
  }

  function isRelevantDynamicMutation(mutation) {
    if (mutation.type === "childList") {
      return [...mutation.addedNodes].some(isRelevantDynamicNode);
    }
    if (mutation.type === "characterData") {
      return isRelevantDynamicNode(mutation.target);
    }
    if (mutation.type !== "attributes") return false;

    const element = mutation.target;
    if (!(element instanceof Element) || isOwnedTranslationUi(element)) return false;
    if (element === document.documentElement && mutation.attributeName === "class") return false;
    if (mutation.attributeName === "hidden" && element.hasAttribute("hidden")) return false;
    if (mutation.attributeName === "open" && element instanceof HTMLDetailsElement && !element.open) return false;
    if (mutation.attributeName === "aria-expanded" && element.getAttribute("aria-expanded") === "false") return false;
    if (!Core.normalizeText(element.textContent)) return false;

    const style = getComputedStyle(element);
    return style.display !== "none"
      && style.visibility !== "hidden"
      && style.visibility !== "collapse"
      && Number(style.opacity) !== 0
      && element.getClientRects().length > 0;
  }

  function isRelevantDynamicNode(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      return Boolean(
        Core.normalizeText(node.nodeValue)
        && node.parentElement
        && !isOwnedTranslationUi(node.parentElement),
      );
    }
    if (!(node instanceof Element) || isOwnedTranslationUi(node)) return false;
    return Boolean(Core.normalizeText(node.textContent));
  }

  function isOwnedTranslationUi(element) {
    const selector = ".lyt-translation,#lyt-floating-root,#lyt-selection-root,#lyt-image-translation-root";
    return element.matches(selector) || Boolean(element.closest(selector));
  }

  function scheduleDynamicTranslation() {
    window.clearTimeout(dynamicTimer);
    if (!pageTranslationActive) return;
    dynamicTimer = window.setTimeout(async () => {
      if (!pageTranslationActive || !["translated", "hidden"].includes(phase)) return;
      const currentRun = runId;
      const scan = await collectCandidates(document, {
        targetLanguage: settings.targetLanguage,
        isCurrent: () => (
          currentRun === runId
          && pageTranslationActive
          && ["translated", "hidden"].includes(phase)
        ),
      });
      if (scan.aborted) return;
      const candidates = scan.candidates.filter((candidate) => (
          !deferredCandidates.has(candidate.key)
          && !readyCandidates.has(candidate.key)
          && !activeCandidates.has(candidate.key)
        ));
      if (currentRun !== runId || !pageTranslationActive || !["translated", "hidden"].includes(phase)) {
        candidates.forEach(releaseCandidate);
        return;
      }
      if (!candidates.length) return;

      const immediate = [];
      const deferred = [];
      const prefetchMargin = getViewportPrefetchMargin();
      for (const candidate of candidates) {
        if (Core.isNearViewport(candidate.blockContainer.getBoundingClientRect(), window.innerHeight, prefetchMargin)) {
          immediate.push(candidate);
        } else {
          deferred.push(candidate);
        }
      }
      progressTotal += candidates.length;
      registerDeferredCandidates(deferred, currentRun);
      queueLazyCandidates(immediate, currentRun);
      updateDock();
    }, DYNAMIC_SCAN_DELAY);
  }

  function getViewportPrefetchMargin() {
    return window.innerHeight * VIEWPORT_PREFETCH_RATIO;
  }

  function clearHoverTimers() {
    window.clearTimeout(hoverImmediateTimer);
    window.clearTimeout(hoverHoldTimer);
    hoverImmediateTimer = null;
    hoverHoldTimer = null;
  }

  function bindHoverTranslation() {
    document.addEventListener("pointerover", (event) => {
      if (!settings.hoverTranslateEnabled) return;
      const element = event.target instanceof Element ? event.target : event.target?.parentElement;
      if (!element || element.closest("#lyt-floating-root,#lyt-selection-root")) return;
      hoveredElement = element;
      if (settings.hoverTranslateTrigger !== "immediate") return;
      window.clearTimeout(hoverImmediateTimer);
      hoverImmediateTimer = window.setTimeout(() => {
        translateHoveredParagraph(element, { allowRestore: false });
      }, 180);
    }, true);

    document.addEventListener("keydown", (event) => {
      if (!settings.hoverTranslateEnabled || event.repeat || isEditableEventTarget(event.target)) return;
      const triggerMatches = (
        (settings.hoverTranslateTrigger === "ctrl" && event.key === "Control")
        || (settings.hoverTranslateTrigger === "shift" && event.key === "Shift")
        || (settings.hoverTranslateTrigger === "alt" && event.key === "Alt")
        || (settings.hoverTranslateTrigger === "backquote" && event.code === "Backquote")
      );
      if (triggerMatches && selectionOwnsModifierKey(event.key)) return;
      if (triggerMatches) toggleHoveredParagraph();
    }, true);

    document.addEventListener("pointerdown", (event) => {
      if (!settings.hoverTranslateEnabled || settings.hoverTranslateTrigger !== "hold" || event.button !== 0) return;
      const element = event.target instanceof Element ? event.target : event.target?.parentElement;
      if (!element || isEditableEventTarget(element)) return;
      window.clearTimeout(hoverHoldTimer);
      hoverHoldTimer = window.setTimeout(() => {
        suppressNextClick = true;
        hoveredElement = element;
        toggleHoveredParagraph();
      }, 520);
    }, true);

    for (const eventName of ["pointerup", "pointercancel", "dragstart"]) {
      document.addEventListener(eventName, () => window.clearTimeout(hoverHoldTimer), true);
    }
    document.addEventListener("click", (event) => {
      if (!suppressNextClick) return;
      suppressNextClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }

  function isEditableEventTarget(target) {
    const element = target instanceof Element ? target : target?.parentElement;
    return Boolean(element?.closest("input,textarea,select,[contenteditable='true']"));
  }

  function findHoverField(element) {
    const translationNode = element?.closest?.(".lyt-translation");
    if (translationNode) {
      for (const [candidateKey, node] of translations) {
        if (node === translationNode) return translatedCandidates.get(candidateKey)?.blockContainer || null;
      }
    }

    let current = element;
    while (current && current !== document.body && current !== document.documentElement) {
      if (current.matches(SKIP_SELECTOR)) return null;
      // Use the smallest actual element under the pointer. collectCandidates()
      // below only accepts candidates whose container is exactly this field, so
      // hovering a link or label cannot expand into its surrounding paragraph.
      if (Core.shouldTranslateText(current.textContent, { minLength: 2 })) return current;
      current = current.parentElement;
    }
    return null;
  }

  function translatedCandidatesInField(field) {
    return [...translatedCandidates.values()].filter((candidate) => candidate.blockContainer === field);
  }

  function removeCandidateTranslation(candidate) {
    if (!candidate) return;
    restoreCandidateSource(candidate.key);
    translations.get(candidate.key)?.remove();
    failedNodes.get(candidate.key)?.remove();
    translations.delete(candidate.key);
    translatedCandidates.delete(candidate.key);
    failedNodes.delete(candidate.key);
    activeCandidates.delete(candidate.key);
    for (const textNode of candidate.textNodes) indexedTextNodes.delete(textNode);
  }

  function toggleHoveredParagraph() {
    return translateHoveredParagraph(hoveredElement, { allowRestore: true });
  }

  async function translateHoveredParagraph(element, { allowRestore }) {
    if (!(element instanceof Element) || ["preparing", "translating"].includes(phase)) return;
    const field = findHoverField(element);
    if (!field) return;

    const existing = translatedCandidatesInField(field);
    if (existing.length) {
      if (!allowRestore) return;
      existing.forEach(removeCandidateTranslation);
      if (pageTranslationActive) {
        progressDone = Math.max(0, progressDone - existing.length);
        progressTotal = Math.max(progressDone, progressTotal - existing.length);
        updateDock();
      }
      return;
    }

    const currentRun = runId;
    const targetLanguage = settings.targetLanguage;
    const scan = await collectCandidates(field, {
      targetLanguage,
      isCurrent: () => currentRun === runId && settings.targetLanguage === targetLanguage,
    });
    if (scan.aborted) return;
    const candidates = scan.candidates.filter((candidate) => candidate.blockContainer === field);
    if (currentRun !== runId || settings.targetLanguage !== targetLanguage) {
      candidates.forEach(releaseCandidate);
      return;
    }
    if (!candidates.length) return;
    const trackPageProgress = pageTranslationActive;
    if (trackPageProgress) progressTotal += candidates.length;
    try {
      await translateCandidateGroup(candidates, currentRun, { trackPageProgress });
      if (currentRun === runId && trackPageProgress) updateDock();
    } catch {
      // translateCandidateGroup renders retry controls and the failure reason in the field.
    }
  }

  function createImageTranslationUi() {
    const host = document.createElement("div");
    host.id = IMAGE_TRANSLATION_ROOT_ID;
    host.setAttribute("data-light-translate", "ui");
    const shadow = host.attachShadow({ mode: "closed" });
    const imageTranslationIconUrl = chrome.runtime.getURL("assets/icon-128.png");
    shadow.innerHTML = `
      <style>
        :host {
          all: initial;
          position: fixed;
          inset: 0;
          z-index: 2147483645;
          width: 100vw;
          height: 100vh;
          overflow: hidden;
          pointer-events: none;
          color-scheme: light;
        }
        *, *::before, *::after { box-sizing: border-box; }
        [hidden] { display: none !important; }
        .stage { position: fixed; inset: 0; overflow: hidden; pointer-events: none; }
        .surface {
          --accent: #e85e3d;
          --accent-hover: #d94f31;
          --paper: rgba(255, 255, 255, .97);
          --ink: #1d2b24;
          --muted: #707a72;
          --danger: #b84f39;
          position: fixed;
          overflow: hidden;
          pointer-events: none;
          contain: layout paint style;
          font-family: "Avenir Next", "PingFang SC", "Microsoft YaHei", sans-serif;
        }
        .regions { position: absolute; inset: 0; overflow: hidden; pointer-events: none; }
        .composite {
          position: absolute;
          z-index: 1;
          display: block;
          max-width: none;
          max-height: none;
          pointer-events: none;
          object-fit: fill;
        }
        .region {
          position: absolute;
          z-index: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          min-width: 2px;
          min-height: 2px;
          padding: 1px 2px;
          overflow: hidden;
          border-radius: 1px;
          background: var(--paper);
          color: var(--ink);
          box-shadow: 0 0 0 1px rgba(28, 29, 32, .05);
          backdrop-filter: blur(4px);
          font-weight: 650;
          line-height: 1.12;
          letter-spacing: 0;
          text-align: center;
          text-wrap: balance;
          overflow-wrap: anywhere;
          white-space: pre-wrap;
          pointer-events: none;
        }
        .region[data-vertical="true"] { writing-mode: vertical-rl; text-orientation: mixed; }
        .region-text { display: block; max-width: 100%; max-height: 100%; overflow: hidden; }
        .control {
          position: absolute;
          top: 8px;
          right: 8px;
          z-index: 3;
          width: 32px;
          height: 32px;
          display: grid;
          place-items: center;
          padding: 0;
          border: 1px solid rgba(255, 255, 255, .72);
          border-radius: 50%;
          background: var(--accent);
          color: #fff;
          box-shadow: 0 5px 15px rgba(35, 28, 24, .24);
          cursor: pointer;
          pointer-events: auto;
          -webkit-tap-highlight-color: transparent;
        }
        .control:hover { background: var(--accent-hover); transform: translateY(-1px); }
        .control:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }
        .control svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
        .control img { width: 20px; height: 20px; display: block; border-radius: 5px; object-fit: contain; }
        .control-icon { display: none; place-items: center; }
        .surface[data-state="idle"] .control-icon--translate,
        .surface[data-state="restored"] .control-icon--translate,
        .surface[data-state="translated"] .control-icon--restore,
        .surface[data-state="error"] .control-icon--retry,
        .surface[data-state="unsupported"] .control-icon--retry,
        .surface[data-state="loading"] .control-icon--loading { display: grid; }
        .spinner {
          width: 15px;
          height: 15px;
          border: 2px solid rgba(255, 255, 255, .38);
          border-top-color: #fff;
          border-radius: 50%;
          animation: image-spin .68s linear infinite;
        }
        .failure {
          position: absolute;
          z-index: 2;
          right: 8px;
          bottom: 8px;
          left: 8px;
          min-height: 38px;
          display: flex;
          align-items: center;
          gap: 8px;
          padding: 6px 7px 6px 10px;
          border: 1px solid color-mix(in srgb, var(--danger) 26%, transparent);
          border-radius: 7px;
          background: rgba(255, 255, 255, .97);
          color: var(--danger);
          box-shadow: 0 8px 22px rgba(35, 28, 24, .18);
          pointer-events: auto;
          backdrop-filter: blur(10px);
        }
        .surface[data-state="unsupported"] .failure { pointer-events: none; }
        .failure-reason {
          min-width: 0;
          flex: 1;
          display: -webkit-box;
          overflow: hidden;
          font-size: 12px;
          line-height: 1.35;
          -webkit-box-orient: vertical;
          -webkit-line-clamp: 2;
        }
        .retry {
          width: 28px;
          height: 28px;
          display: grid;
          place-items: center;
          flex: 0 0 auto;
          padding: 0;
          border: 0;
          border-radius: 6px;
          background: color-mix(in srgb, var(--danger) 10%, transparent);
          color: var(--danger);
          cursor: pointer;
        }
        .retry:hover { background: color-mix(in srgb, var(--danger) 17%, transparent); }
        .retry:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
        .retry svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
        @keyframes image-spin { to { transform: rotate(1turn); } }
        @media (prefers-color-scheme: dark) {
          .surface { --paper: rgba(29, 43, 36, .96); --ink: #fffaf0; --muted: #b3bdb5; --accent: #f27a5d; --accent-hover: #e86a4d; --danger: #ff9077; }
          .region { box-shadow: 0 0 0 1px rgba(255, 255, 255, .08); }
          .failure { background: rgba(29, 43, 36, .97); }
        }
        @media (prefers-reduced-motion: reduce) {
          .control { transition: none; }
          .spinner { animation: none; }
        }
        @media print { :host { display: none !important; } }
      </style>
      <div class="stage"></div>
    `;
    (document.documentElement || document.body).append(host);
    return {
      host,
      stage: shadow.querySelector(".stage"),
      iconUrl: imageTranslationIconUrl,
    };
  }

  function imageText(name, variables = {}) {
    const key = {
      translate: "content.image.translate",
      restore: "content.image.restore",
      retry: "content.image.retry",
      loading: "content.image.loading",
      failed: "content.image.failed",
      unsupported: "content.image.unsupported",
      permissionHint: "content.image.permissionHint",
    }[name] || `content.image.${name}`;
    const localized = t(key, variables);
    if (localized !== key) return localized;
    const zh = I18n.getLocale() === "zh-CN";
    const fallbacks = {
      translate: zh ? "翻译图片" : "Translate image",
      restore: zh ? "还原图片" : "Restore image",
      retry: zh ? "重试" : "Retry",
      loading: zh ? "正在翻译图片" : "Translating image",
      failed: zh ? "图片翻译失败：{reason}" : "Image translation failed: {reason}",
      unsupported: zh ? "这张图片暂不支持翻译" : "This image cannot be translated",
      permissionHint: zh
        ? "无法读取图片，请允许轻译访问该网站后重试"
        : "Allow Qingyi to access this site, then retry",
    };
    return String(fallbacks[name] || key).replace(/\{([\w]+)\}/g, (match, variable) => (
      Object.prototype.hasOwnProperty.call(variables, variable) ? String(variables[variable]) : match
    ));
  }

  function localizeImageTranslationUi() {
    for (const record of imageTranslationRecords.values()) renderImageTranslationRecord(record);
  }

  function bindImageTranslation() {
    const { signal } = imageTranslationAbortController;
    document.addEventListener("pointerover", handleImagePointerOver, { capture: true, passive: true, signal });
    document.addEventListener("pointerout", handleImagePointerOut, { capture: true, passive: true, signal });
    document.addEventListener("pointermove", reconcileImagePointer, { capture: true, passive: true, signal });
    document.addEventListener("pointercancel", cancelImagePointer, { capture: true, passive: true, signal });
    document.addEventListener("contextmenu", rememberContextImage, { capture: true, passive: true, signal });
    document.addEventListener("load", handleImageLoad, { capture: true, passive: true, signal });
    document.addEventListener("error", handleImageError, { capture: true, passive: true, signal });
    window.addEventListener("scroll", scheduleImageTranslationPositions, { capture: true, passive: true, signal });
    window.addEventListener("resize", scheduleImageTranslationPositions, { passive: true, signal });
    window.visualViewport?.addEventListener("scroll", scheduleImageTranslationPositions, { passive: true, signal });
    window.visualViewport?.addEventListener("resize", scheduleImageTranslationPositions, { passive: true, signal });
    window.addEventListener("blur", () => {
      if (imageHoveredTarget) leaveHoveredImage(imageHoveredTarget);
    }, { passive: true, signal });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden && imageHoveredTarget) leaveHoveredImage(imageHoveredTarget);
    }, { passive: true, signal });
    window.addEventListener("pagehide", (event) => {
      if (!event.persisted) destroyImageTranslation();
    }, { signal });

    imageSourceObserver = new MutationObserver((mutations) => {
      let layoutChanged = false;
      let mangaImagesChanged = false;
      const mangaDiscoveryEnabled = isMangaPageFeatureEnabled();
      for (const mutation of mutations) {
        if (mutation.type === "attributes") {
          if (!(mutation.target instanceof HTMLImageElement)) continue;
          const record = imageTranslationRecords.get(mutation.target);
          if (record) removeImageTranslationRecord(record);
          if (mangaDiscoveryEnabled) mangaImagesChanged = true;
          continue;
        }
        if (mutation.type !== "childList") continue;
        if (imageTranslationRecords.size) layoutChanged = true;
        if (
          mangaDiscoveryEnabled
          && [...mutation.addedNodes, ...mutation.removedNodes].some(nodeContainsImage)
        ) {
          mangaImagesChanged = true;
        }
      }
      if (layoutChanged && imageTranslationRecords.size) scheduleImageTranslationPositions();
      if (mangaImagesChanged) scheduleMangaPageScan();
    });
    imageSourceObserver.observe(document.documentElement, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["src", "srcset", "sizes"],
    });
  }

  function handleImagePointerOver(event) {
    if (event.pointerType && event.pointerType !== "mouse") return;
    if (event.composedPath().includes(imageTranslationUi.host)) return;
    const image = findImageFromEvent(event);
    const existing = image ? imageTranslationRecords.get(image) : null;
    if (
      !settings.imageHoverButtonEnabled
      && !settings.imageTranslateOnHover
      && !["translated", "restored"].includes(existing?.status)
    ) return;
    if (!image || !getImageEligibility(image).eligible) return;

    if (imageHoveredTarget && imageHoveredTarget !== image) leaveHoveredImage(imageHoveredTarget);
    imageHoveredTarget = image;
    const record = getImageTranslationRecord(image);
    record.hovered = true;
    window.clearTimeout(record.hideTimer);
    record.hideTimer = null;
    window.clearTimeout(imageHoverTimer);
    const delay = normalizeImageHoverDelay(settings.imageHoverDelayMs);
    imageHoverTimer = window.setTimeout(() => {
      imageHoverTimer = null;
      if (imageHoveredTarget !== image || !record.hovered || !image.isConnected) return;
      record.showControl = settings.imageHoverButtonEnabled === true
        || record.status === "translated"
        || record.status === "restored";
      renderImageTranslationRecord(record);
      scheduleImageTranslationPositions();
      if (settings.imageTranslateOnHover && record.status === "idle") {
        void translateImageRecord(record);
      }
    }, delay);
  }

  function handleImagePointerOut(event) {
    if (!imageHoveredTarget || event.composedPath().includes(imageTranslationUi.host)) return;
    if (event.relatedTarget === imageTranslationUi.host) return;
    leaveHoveredImage(imageHoveredTarget);
  }

  function reconcileImagePointer(event) {
    if (!imageHoveredTarget) return;
    if (event.pointerType && event.pointerType !== "mouse") {
      leaveHoveredImage(imageHoveredTarget);
      return;
    }
    if (event.composedPath().includes(imageTranslationUi.host)) return;
    if (findImageFromEvent(event) === imageHoveredTarget) return;
    leaveHoveredImage(imageHoveredTarget);
  }

  function cancelImagePointer() {
    if (imageHoveredTarget) leaveHoveredImage(imageHoveredTarget);
  }

  function leaveHoveredImage(image) {
    const record = imageTranslationRecords.get(image);
    if (record) record.hovered = false;
    if (imageHoveredTarget === image) imageHoveredTarget = null;
    window.clearTimeout(imageHoverTimer);
    imageHoverTimer = null;
    scheduleHideImageControl(record);
  }

  function scheduleHideImageControl(record) {
    if (!record) return;
    window.clearTimeout(record.hideTimer);
    record.hideTimer = window.setTimeout(() => {
      record.hideTimer = null;
      if (record.hovered || record.controlHovered) return;
      record.showControl = false;
      record.forceControl = false;
      if (
        (record.status === "idle" && !record.regions.length && !record.error)
        || record.status === "unsupported"
      ) {
        removeImageTranslationRecord(record);
        return;
      }
      renderImageTranslationRecord(record);
      scheduleImageTranslationPositions();
    }, record.status === "unsupported" ? IMAGE_UNSUPPORTED_HIDE_DELAY : IMAGE_CONTROL_HIDE_DELAY);
  }

  function rememberContextImage(event) {
    if (event.composedPath().includes(imageTranslationUi.host)) return;
    imageLastContextTarget = findImageFromEvent(event);
  }

  function findImageFromEvent(event) {
    const pathImage = event.composedPath().find((node) => node instanceof HTMLImageElement);
    if (pathImage) return pathImage;
    const target = event.target;
    if (target instanceof HTMLImageElement) return target;
    if (target instanceof Element) {
      const nested = target.closest("img");
      if (nested instanceof HTMLImageElement) return nested;
    }
    return null;
  }

  function findContextImage(imageUrl) {
    const requestedUrl = normalizeImageUrl(imageUrl);
    if (imageLastContextTarget?.isConnected) {
      const contextUrl = normalizeImageUrl(getImageSource(imageLastContextTarget));
      if (!requestedUrl || requestedUrl === contextUrl) return imageLastContextTarget;
    }
    if (requestedUrl) {
      for (const image of document.images) {
        const candidates = [image.currentSrc, image.src, image.getAttribute("src")]
          .map(normalizeImageUrl)
          .filter(Boolean);
        if (candidates.includes(requestedUrl)) return image;
      }
    }
    return imageLastContextTarget?.isConnected ? imageLastContextTarget : null;
  }

  function normalizeImageUrl(value) {
    const raw = String(value || "").trim();
    if (!raw) return "";
    if (/^(?:data|blob):/i.test(raw)) return raw;
    try {
      return new URL(raw, document.baseURI).href;
    } catch {
      return raw;
    }
  }

  function getImageSource(image) {
    return String(image?.currentSrc || image?.src || image?.getAttribute?.("src") || "").trim();
  }

  function normalizeImageHoverDelay(value) {
    const delay = Number(value);
    if (!Number.isFinite(delay)) return DEFAULT_SETTINGS.imageHoverDelayMs;
    return Math.min(IMAGE_HOVER_DELAY_MAX, Math.max(0, Math.round(delay)));
  }

  function nodeContainsImage(node) {
    return node instanceof HTMLImageElement
      || (node instanceof Element && Boolean(node.querySelector("img")));
  }

  function isMangaPageFeatureEnabled() {
    return settings.mangaPageButtonEnabled === true
      && settings.floatingBallEnabled === true
      && Boolean(dock && !dock.host.hidden);
  }

  function clearMangaPageDiscovery() {
    window.clearTimeout(mangaPageScanTimer);
    mangaPageScanTimer = null;
    mangaPageOfferAvailable = false;
    mangaPageCandidates.clear();
    mangaPageObserver?.disconnect();
    mangaPageObserver = null;
    mangaPageObservedImages.clear();
  }

  function scheduleMangaPageScan(delay = MANGA_PAGE_SCAN_DELAY) {
    window.clearTimeout(mangaPageScanTimer);
    if (imageTranslationDestroyed || !isMangaPageFeatureEnabled()) {
      clearMangaPageDiscovery();
      updateMangaPageButton();
      return;
    }
    mangaPageScanTimer = window.setTimeout(() => {
      mangaPageScanTimer = null;
      scanMangaPageImages();
    }, Math.max(0, delay));
  }

  function scanMangaPageImages() {
    if (imageTranslationDestroyed || !isMangaPageFeatureEnabled()) {
      clearMangaPageDiscovery();
      updateMangaPageButton();
      return;
    }
    const profiles = Array.from(document.images || []).map((image) => {
      const eligibility = getImageEligibility(image);
      if (!eligibility.eligible) return null;
      return {
        image,
        renderedWidth: eligibility.rect.width,
        renderedHeight: eligibility.rect.height,
        naturalWidth: image.naturalWidth,
        naturalHeight: image.naturalHeight,
        viewportWidth: window.innerWidth,
      };
    }).filter(Boolean);
    const nextCandidates = new Set(profiles
      .filter((profile) => Core.isMangaImageCandidate(profile))
      .map((profile) => profile.image));
    mangaPageOfferAvailable = Core.shouldOfferMangaTranslation(profiles);
    mangaPageCandidates = nextCandidates;

    for (const image of [...mangaPageObservedImages]) {
      if (nextCandidates.has(image) && image.isConnected) continue;
      mangaPageObserver?.unobserve(image);
      mangaPageObservedImages.delete(image);
    }

    if (mangaPageTranslationActive) {
      ensureMangaPageObserver();
      const margin = window.innerHeight * MANGA_PAGE_PREFETCH_RATIO;
      for (const image of nextCandidates) {
        if (!mangaPageObservedImages.has(image)) {
          mangaPageObservedImages.add(image);
          mangaPageObserver?.observe(image);
        }
        if (Core.isNearViewport(image.getBoundingClientRect(), window.innerHeight, margin)) {
          queueMangaPageImage(image);
        }
      }
    }
    updateMangaPageButton();
  }

  function ensureMangaPageObserver() {
    if (mangaPageObserver || !("IntersectionObserver" in window)) return;
    mangaPageObserver = new IntersectionObserver((entries) => {
      if (!mangaPageTranslationActive) return;
      for (const entry of entries) {
        if (entry.isIntersecting || entry.intersectionRatio > 0) queueMangaPageImage(entry.target);
      }
    }, {
      root: null,
      rootMargin: `${Math.round(window.innerHeight * MANGA_PAGE_PREFETCH_RATIO)}px 0px`,
      threshold: 0.01,
    });
  }

  function toggleMangaPageTranslation() {
    if (mangaPageTranslationActive) stopMangaPageTranslation();
    else startMangaPageTranslation();
  }

  function startMangaPageTranslation() {
    if (!settings.mangaPageButtonEnabled || settings.floatingBallEnabled !== true) return;
    mangaPageTranslationActive = true;
    for (const record of imageTranslationRecords.values()) {
      if (record.mangaManaged) record.mangaAttempted = false;
    }
    scanMangaPageImages();
    updateMangaPageButton();
  }

  function stopMangaPageTranslation() {
    if (!mangaPageTranslationActive && !mangaPageActiveTasks && !mangaPagePendingImages.length) {
      updateMangaPageButton();
      return;
    }
    mangaPageTranslationActive = false;
    mangaPagePendingImages.splice(0);
    mangaPageQueuedImages.clear();
    mangaPageObserver?.disconnect();
    mangaPageObserver = null;
    mangaPageObservedImages.clear();

    for (const record of [...imageTranslationRecords.values()]) {
      if (!record.mangaManaged) continue;
      if (record.status === "loading") {
        cancelImageTranslationRequest(record);
        record.requestId = ++imageRequestSequence;
      }
      record.mangaAttempted = false;
      record.forceControl = false;
      record.showControl = record.hovered;
      record.error = "";
      record.status = record.regions.length ? "restored" : "idle";
      if (record.status === "idle" && !record.hovered && !record.controlHovered) {
        removeImageTranslationRecord(record);
      } else {
        renderImageTranslationRecord(record);
      }
    }
    scheduleImageTranslationPositions();
    updateMangaPageButton();
  }

  function queueMangaPageImage(image) {
    if (!mangaPageTranslationActive || !mangaPageCandidates.has(image) || mangaPageQueuedImages.has(image)) return;
    const record = getImageTranslationRecord(image);
    record.mangaManaged = true;
    if (record.status === "translated" || record.status === "loading") {
      updateMangaPageButton();
      return;
    }
    if (record.status === "restored" && record.regions.length) {
      record.status = "translated";
      record.error = "";
      renderImageTranslationRecord(record);
      scheduleImageTranslationPositions();
      return;
    }
    if (record.mangaAttempted && ["error", "unsupported"].includes(record.status)) return;
    mangaPageQueuedImages.add(image);
    mangaPagePendingImages.push(image);
    pumpMangaPageQueue();
    updateMangaPageButton();
  }

  function pumpMangaPageQueue() {
    while (
      mangaPageTranslationActive
      && mangaPageActiveTasks < MANGA_PAGE_CONCURRENCY
      && mangaPagePendingImages.length
    ) {
      const image = mangaPagePendingImages.shift();
      if (!image?.isConnected || !mangaPageCandidates.has(image)) {
        mangaPageQueuedImages.delete(image);
        continue;
      }
      const record = getImageTranslationRecord(image);
      record.mangaManaged = true;
      record.mangaAttempted = true;
      mangaPageActiveTasks += 1;
      Promise.resolve(translateImageRecord(record)).finally(() => {
        mangaPageActiveTasks = Math.max(0, mangaPageActiveTasks - 1);
        mangaPageQueuedImages.delete(image);
        updateMangaPageButton();
        pumpMangaPageQueue();
      });
    }
  }

  function updateMangaPageButton() {
    if (!dock?.mangaAction) return;
    const managed = [...imageTranslationRecords.values()].filter((record) => record.mangaManaged);
    const translated = managed.filter((record) => record.status === "translated").length;
    const loading = managed.filter((record) => record.status === "loading").length + mangaPagePendingImages.length;
    const failed = managed.filter((record) => ["error", "unsupported"].includes(record.status)).length;
    const total = Math.max(mangaPageCandidates.size, managed.length);
    const shouldShow = settings.mangaPageButtonEnabled === true
      && settings.floatingBallEnabled === true
      && (mangaPageTranslationActive || mangaPageOfferAvailable);
    dock.mangaAction.hidden = !shouldShow;
    dock.mangaAction.dataset.active = String(mangaPageTranslationActive);
    dock.mangaAction.dataset.loading = String(mangaPageTranslationActive && loading > 0);
    dock.mangaAction.setAttribute("aria-pressed", String(mangaPageTranslationActive));
    let label = t("content.manga.translate");
    if (mangaPageTranslationActive && loading > 0) {
      label = t("content.manga.loading", { done: translated, total: Math.max(total, translated + loading) });
    } else if (mangaPageTranslationActive) {
      label = t("content.manga.restore");
      if (failed) label += ` · ${t("content.manga.failed", { count: failed })}`;
    }
    dock.mangaAction.setAttribute("aria-label", label);
    dock.mangaAction.title = label;
  }

  function getImageEligibility(image) {
    if (!(image instanceof HTMLImageElement) || !image.isConnected || !image.complete) {
      return { eligible: false, reason: imageText("unsupported") };
    }
    const source = getImageSource(image);
    if (!source || image.naturalWidth <= 0 || image.naturalHeight <= 0) {
      return { eligible: false, reason: imageText("unsupported") };
    }
    if (/^data:image\/(?:svg\+xml|gif)[;,]/i.test(source) || /\.(?:svg|gif)(?:$|[?#])/i.test(source)) {
      return { eligible: false, reason: imageText("unsupported") };
    }
    const rect = image.getBoundingClientRect();
    if (
      rect.width < IMAGE_MIN_WIDTH
      || rect.height < IMAGE_MIN_HEIGHT
      || image.naturalWidth < IMAGE_MIN_WIDTH
      || image.naturalHeight < IMAGE_MIN_HEIGHT
    ) {
      return { eligible: false, reason: imageText("unsupported") };
    }
    const style = getComputedStyle(image);
    if (
      style.display === "none"
      || style.visibility === "hidden"
      || style.visibility === "collapse"
      || Number(style.opacity) === 0
      || image.getClientRects().length === 0
    ) {
      return { eligible: false, reason: imageText("unsupported") };
    }
    return { eligible: true, source, rect };
  }

  function activateImageTranslation(image, { forceControl = false, source = "" } = {}) {
    const eligibility = getImageEligibility(image);
    const record = getImageTranslationRecord(image);
    record.showControl = true;
    record.forceControl = forceControl;
    if (!eligibility.eligible) {
      record.status = "unsupported";
      record.error = eligibility.reason;
      renderImageTranslationRecord(record);
      scheduleImageTranslationPositions();
      scheduleHideImageControl(record);
      return;
    }
    renderImageTranslationRecord(record);
    scheduleImageTranslationPositions();
    if (record.status === "translated") {
      if (source === "context-menu") {
        record.status = "restored";
        renderImageTranslationRecord(record);
        scheduleImageTranslationPositions();
      }
      return;
    }
    if (record.status === "restored" && record.regions.length) {
      record.status = "translated";
      renderImageTranslationRecord(record);
      return;
    }
    void translateImageRecord(record);
  }

  function getImageTranslationRecord(image) {
    const existing = imageTranslationRecords.get(image);
    if (existing && existing.source === getImageSource(image)) return existing;
    if (existing) removeImageTranslationRecord(existing);

    const surface = document.createElement("div");
    surface.className = "surface";
    surface.dataset.state = "idle";
    surface.hidden = true;
    surface.innerHTML = `
      <img class="composite" alt="" hidden>
      <div class="regions"></div>
      <button class="control" type="button">
        <span class="control-icon control-icon--translate" aria-hidden="true"><img src="${imageTranslationUi.iconUrl}" alt=""></span>
        <span class="control-icon control-icon--restore" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M8 7H4v-4M4.5 7A8 8 0 1 1 4 16"/></svg></span>
        <span class="control-icon control-icon--retry" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 7v5h-5M4 17v-5h5M6.1 8.4A7 7 0 0 1 18.7 9M17.9 15.6A7 7 0 0 1 5.3 15"/></svg></span>
        <span class="control-icon control-icon--loading" aria-hidden="true"><span class="spinner"></span></span>
      </button>
      <div class="failure" role="status" hidden>
        <span class="failure-reason"></span>
        <button class="retry" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5M6.1 8.4A7 7 0 0 1 18.7 9M17.9 15.6A7 7 0 0 1 5.3 15"/></svg></button>
      </div>
    `;
    const record = {
      image,
      source: getImageSource(image),
      surface,
      composite: surface.querySelector(".composite"),
      regionsLayer: surface.querySelector(".regions"),
      action: surface.querySelector(".control"),
      failure: surface.querySelector(".failure"),
      failureReason: surface.querySelector(".failure-reason"),
      retry: surface.querySelector(".retry"),
      status: "idle",
      error: "",
      regions: [],
      regionElements: [],
      overlayUrl: "",
      hovered: false,
      controlHovered: false,
      showControl: false,
      forceControl: false,
      requestId: 0,
      requestToken: "",
      requestAbortController: null,
      hideTimer: null,
      lastLayoutKey: "",
      mangaSegmentation: null,
      mangaManaged: false,
      mangaAttempted: false,
      resizeObserver: null,
    };
    record.action.addEventListener("click", () => handleImageTranslationAction(record));
    record.retry.addEventListener("click", () => void translateImageRecord(record));
    record.composite.addEventListener("load", scheduleImageTranslationPositions);
    record.composite.addEventListener("error", () => {
      record.overlayUrl = "";
      record.lastLayoutKey = "";
      record.composite.removeAttribute("src");
      renderImageTranslationRecord(record);
      scheduleImageTranslationPositions();
    });
    for (const element of [record.action, record.failure]) {
      element.addEventListener("pointerenter", () => {
        record.controlHovered = true;
        window.clearTimeout(record.hideTimer);
        record.hideTimer = null;
      });
      element.addEventListener("pointerleave", (event) => {
        record.controlHovered = false;
        const stillOverImage = document.elementsFromPoint(event.clientX, event.clientY).includes(record.image);
        record.hovered = stillOverImage;
        if (!stillOverImage && imageHoveredTarget === record.image) imageHoveredTarget = null;
        scheduleHideImageControl(record);
      });
    }
    if ("ResizeObserver" in window) {
      record.resizeObserver = new ResizeObserver(scheduleImageTranslationPositions);
      record.resizeObserver.observe(image);
    }
    imageTranslationUi.stage.append(surface);
    imageTranslationRecords.set(image, record);
    return record;
  }

  function handleImageTranslationAction(record) {
    if (record.status === "loading") return;
    if (record.status === "translated") {
      record.status = "restored";
      renderImageTranslationRecord(record);
      scheduleImageTranslationPositions();
      return;
    }
    if (record.status === "restored" && record.regions.length) {
      record.status = "translated";
      renderImageTranslationRecord(record);
      scheduleImageTranslationPositions();
      return;
    }
    void translateImageRecord(record);
  }

  function renderImageTranslationRecord(record) {
    if (!record?.surface) return;
    record.surface.dataset.state = record.status;
    const compositeVisible = record.status === "translated" && Boolean(record.overlayUrl);
    record.composite.hidden = !compositeVisible;
    record.regionsLayer.hidden = record.status !== "translated" || compositeVisible;
    const actionVisible = record.status === "loading"
      || (record.forceControl && record.status !== "unsupported")
      || (record.showControl && (
        settings.imageHoverButtonEnabled === true
        || record.status === "translated"
        || record.status === "restored"
      ))
      || (record.status === "error" && record.showControl);
    record.action.hidden = !actionVisible;
    record.failure.hidden = !["error", "unsupported"].includes(record.status);
    record.failureReason.textContent = record.error || imageText("unsupported");
    record.retry.hidden = record.status === "unsupported";
    const actionName = record.status === "translated"
      ? "restore"
      : ["error", "unsupported"].includes(record.status)
        ? "retry"
        : record.status === "loading"
          ? "loading"
          : "translate";
    const actionLabel = imageText(actionName);
    record.action.setAttribute("aria-label", actionLabel);
    record.action.title = actionLabel;
    record.retry.setAttribute("aria-label", imageText("retry"));
    record.retry.title = imageText("retry");
    updateMangaPageButton();
  }

  function refreshImageTranslationControls() {
    for (const record of imageTranslationRecords.values()) {
      if (!settings.imageHoverButtonEnabled && !record.forceControl && record.status !== "loading") {
        record.showControl = false;
      }
      renderImageTranslationRecord(record);
    }
    scheduleImageTranslationPositions();
  }

  async function translateImageRecord(record) {
    if (!record || record.status === "loading" || !record.image.isConnected) return;
    const eligibility = getImageEligibility(record.image);
    if (!eligibility.eligible) {
      record.status = "unsupported";
      record.error = eligibility.reason;
      record.showControl = true;
      renderImageTranslationRecord(record);
      scheduleImageTranslationPositions();
      return;
    }
    if (record.source !== eligibility.source) {
      const image = record.image;
      removeImageTranslationRecord(record);
      record = getImageTranslationRecord(image);
    }

    const requestId = ++imageRequestSequence;
    record.requestId = requestId;
    const requestAbortController = new AbortController();
    record.requestAbortController = requestAbortController;
    record.status = "loading";
    record.error = "";
    record.showControl = true;
    record.forceControl = true;
    renderImageTranslationRecord(record);
    scheduleImageTranslationPositions();

    try {
      const payload = await createImageTranslationPayload(record.image, requestAbortController.signal);
      if (!record.image.isConnected || record.requestId !== requestId) return;
      throwIfImageTranslationAborted(requestAbortController.signal);
      const requestToken = createImageTranslationRequestToken();
      record.requestToken = requestToken;
      const response = await chrome.runtime.sendMessage({
        type: "LIGHT_TRANSLATE_IMAGE",
        requestToken,
        payload,
      });
      if (!response?.ok) throw createImageResponseError(response?.error);
      if (!record.image.isConnected || record.requestId !== requestId) return;
      const regions = normalizeImageTranslationRegions(response.data?.regions, record.image, response.data);
      if (!regions.length) {
        const error = new Error(imageText("unsupported"));
        error.code = "EMPTY_IMAGE_TRANSLATION";
        throw error;
      }
      record.regions = regions;
      record.overlayUrl = imageTranslationOverlayUrl(response.data?.overlay);
      if (record.overlayUrl) record.composite.src = record.overlayUrl;
      else record.composite.removeAttribute("src");
      record.mangaSegmentation = payload.mangaSegmentation;
      mountImageTranslationRegions(record);
      record.status = "translated";
      record.forceControl = false;
      record.error = "";
      renderImageTranslationRecord(record);
      scheduleImageTranslationPositions();
      if (!record.hovered && !record.controlHovered) scheduleHideImageControl(record);
    } catch (error) {
      if (record.requestId !== requestId || !record.image.isConnected) return;
      if (requestAbortController.signal.aborted) return;
      record.status = "error";
      record.error = humanizeImageTranslationError(error);
      record.showControl = true;
      record.forceControl = false;
      renderImageTranslationRecord(record);
      scheduleImageTranslationPositions();
    } finally {
      if (record.requestId === requestId) {
        record.requestToken = "";
        record.requestAbortController = null;
      }
    }
  }

  function createImageTranslationRequestToken() {
    if (typeof globalThis.crypto?.randomUUID === "function") return globalThis.crypto.randomUUID();
    return `${Date.now().toString(36)}-${(++imageRequestSequence).toString(36)}`;
  }

  function createImageTranslationAbortError(reason) {
    if (reason instanceof Error) return reason;
    return new DOMException("Image translation canceled", "AbortError");
  }

  function throwIfImageTranslationAborted(signal) {
    if (signal?.aborted) throw createImageTranslationAbortError(signal.reason);
  }

  function cancelImageTranslationRequest(record) {
    if (!record) return;
    record.requestAbortController?.abort();
    record.requestAbortController = null;
    const requestToken = record.requestToken;
    record.requestToken = "";
    if (!requestToken) return;
    void chrome.runtime.sendMessage({
      type: "LIGHT_TRANSLATE_IMAGE_CANCEL",
      requestToken,
    }).catch(() => null);
  }

  async function createImageTranslationPayload(image, signal) {
    throwIfImageTranslationAborted(signal);
    let imageUrl = getImageSource(image);
    if (!imageUrl) throw new Error(imageText("unsupported"));
    if (/^blob:/i.test(imageUrl)) {
      const response = await fetch(imageUrl, { signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blob = await readLimitedImageResponseBlob(response, IMAGE_PAGE_FETCH_MAX_BYTES, signal);
      throwIfImageTranslationAborted(signal);
      if (/image\/(?:svg\+xml|gif)/i.test(blob.type)) {
        const error = new Error(imageText("unsupported"));
        error.code = "UNSUPPORTED_IMAGE";
        throw error;
      }
      imageUrl = await blobToDataUrl(blob, signal);
    } else if (/^https?:/i.test(imageUrl)) {
      imageUrl = await readSameOriginImageData(imageUrl, signal) || imageUrl;
    }
    throwIfImageTranslationAborted(signal);
    return {
      imageUrl,
      sourceLanguage: settings.sourceLanguage,
      targetLanguage: settings.targetLanguage,
      mangaSegmentation: settings.imageMangaSegmentationEnabled === true,
      imageWidth: image.naturalWidth,
      imageHeight: image.naturalHeight,
    };
  }

  async function readSameOriginImageData(imageUrl, signal) {
    let url;
    try {
      url = new URL(imageUrl, document.baseURI);
    } catch {
      return "";
    }
    if (url.origin !== location.origin) return "";

    try {
      const response = await fetch(url.href, {
        cache: "force-cache",
        credentials: "same-origin",
        signal,
      });
      if (!response.ok) return "";
      const blob = await readLimitedImageResponseBlob(response, IMAGE_PAGE_FETCH_MAX_BYTES, signal);
      if (
        blob.size > IMAGE_PAGE_FETCH_MAX_BYTES
        || !IMAGE_PAGE_FETCH_MIME.test(String(blob.type || "").split(";", 1)[0].trim())
      ) return "";
      return await blobToDataUrl(blob, signal);
    } catch (error) {
      if (signal?.aborted) throw error;
      if (error?.code === "IMAGE_TOO_LARGE") throw error;
      // The background fetch remains the fallback for public and cross-origin images.
      return "";
    }
  }

  async function readLimitedImageResponseBlob(response, maximumBytes, signal) {
    const declaredSize = Number(response.headers.get("content-length") || 0);
    if (declaredSize > maximumBytes) {
      const error = new Error(imageText("tooLarge"));
      error.code = "IMAGE_TOO_LARGE";
      throw error;
    }
    const mimeType = String(response.headers.get("content-type") || "").split(";", 1)[0].trim();
    if (!response.body?.getReader) {
      const buffer = await response.arrayBuffer();
      throwIfImageTranslationAborted(signal);
      if (buffer.byteLength > maximumBytes) {
        const error = new Error(imageText("tooLarge"));
        error.code = "IMAGE_TOO_LARGE";
        throw error;
      }
      return new Blob([buffer], { type: mimeType });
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
          const error = new Error(imageText("tooLarge"));
          error.code = "IMAGE_TOO_LARGE";
          throw error;
        }
        chunks.push(value);
      }
    } finally {
      reader.releaseLock();
    }
    return new Blob(chunks, { type: mimeType });
  }

  function blobToDataUrl(blob, signal) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      const cleanup = () => signal?.removeEventListener("abort", handleAbort);
      const handleAbort = () => {
        if (reader.readyState === FileReader.LOADING) reader.abort();
        cleanup();
        reject(createImageTranslationAbortError(signal?.reason));
      };
      reader.addEventListener("load", () => {
        cleanup();
        resolve(String(reader.result || ""));
      }, { once: true });
      reader.addEventListener("error", () => {
        cleanup();
        reject(reader.error || new Error(imageText("unsupported")));
      }, { once: true });
      reader.addEventListener("abort", () => {
        cleanup();
        reject(createImageTranslationAbortError(signal?.reason));
      }, { once: true });
      if (signal?.aborted) {
        handleAbort();
        return;
      }
      signal?.addEventListener("abort", handleAbort, { once: true });
      reader.readAsDataURL(blob);
    });
  }

  function createImageResponseError(serialized) {
    const error = new Error(serialized?.message || imageText("unsupported"));
    if (serialized && typeof serialized === "object") Object.assign(error, serialized);
    return error;
  }

  function humanizeImageTranslationError(error) {
    const code = String(error?.code || "").toUpperCase();
    const message = String(error?.message || "");
    if (/PERMISSION|HOST_ACCESS|CORS/.test(code) || /permission|host access|cors|failed to fetch/i.test(message)) {
      return imageText("permissionHint");
    }
    const reason = message && message !== imageText("unsupported")
      ? message.slice(0, 180)
      : humanizeError(error);
    return imageText("failed", { reason: reason || imageText("unsupported") });
  }

  function mountImageTranslationRegions(record) {
    record.regionsLayer.replaceChildren();
    record.regionElements = record.regions.map((region) => {
      const element = document.createElement("div");
      element.className = "region";
      element.dataset.vertical = String(region.vertical);
      if (region.backgroundColor) element.style.backgroundColor = region.backgroundColor;
      if (region.textColor) element.style.color = region.textColor;
      const text = document.createElement("span");
      text.className = "region-text";
      text.textContent = region.text;
      element.append(text);
      record.regionsLayer.append(element);
      return { element, text, region };
    });
    record.lastLayoutKey = "";
  }

  function normalizeImageTranslationRegions(rawRegions, image, responseData = {}) {
    if (!Array.isArray(rawRegions)) return [];
    const sourceWidth = firstFiniteNumber(
      responseData.imageWidth,
      responseData.sourceWidth,
      responseData.width,
      image.naturalWidth,
    );
    const sourceHeight = firstFiniteNumber(
      responseData.imageHeight,
      responseData.sourceHeight,
      responseData.height,
      image.naturalHeight,
    );
    return rawRegions.map((region) => {
      if (!region || typeof region !== "object") return null;
      const text = getImageRegionTranslation(region);
      if (!text) return null;
      const rawBox = extractImageRegionBox(region, responseData);
      if (!rawBox) return null;
      const box = normalizeImageRegionBox(rawBox, region, responseData, sourceWidth, sourceHeight);
      if (!box) return null;
      const vertical = region.vertical === true
        || /vertical/i.test(String(region.writingMode || region.orientation || ""))
        || (box.height > box.width * 1.8 && [...text].length <= 30);
      const angle = firstFiniteNumber(region.rotation, region.angle, 0);
      const rawFontSize = firstFiniteNumber(region.fontSize, region.font_size);
      const fontSize = rawFontSize > 0 && sourceHeight > 0
        ? Math.min(0.25, rawFontSize / sourceHeight)
        : 0;
      return {
        ...box,
        text,
        vertical,
        angle: Math.max(-180, Math.min(180, angle || 0)),
        fontSize,
        backgroundColor: safeCssColor(
          region.backgroundColor || region.background_color || region.style?.backgroundColor,
        ),
        textColor: safeCssColor(region.textColor || region.text_color || region.style?.color),
      };
    }).filter(Boolean);
  }

  function imageTranslationOverlayUrl(overlay) {
    const mimeType = String(overlay?.mimeType || "").toLowerCase();
    const data = String(overlay?.data || "").replace(/\s+/g, "");
    if (!["image/webp", "image/png"].includes(mimeType)) return "";
    if (!data || data.length > 6 * 1024 * 1024 || data.length % 4 === 1) return "";
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(data)) return "";
    return `data:${mimeType};base64,${data}`;
  }

  function getImageRegionTranslation(region) {
    const candidates = [
      region.translatedText,
      region.translated_text,
      region.translationText,
      region.translation_text,
      region.targetText,
      region.target_text,
      region.translation?.text,
      typeof region.translation === "string" ? region.translation : "",
      region.text,
    ];
    return String(candidates.find((value) => typeof value === "string" && value.trim()) || "").trim();
  }

  function extractImageRegionBox(region, responseData) {
    const value = region.boundingBox
      || region.bounding_box
      || region.bbox
      || region.bounds
      || region.rect
      || region.box
      || region.position
      || region.polygon
      || region.boundingPoly
      || region.bounding_poly;
    if (Array.isArray(value)) return imageBoxFromArray(value, region.boxFormat || responseData.boxFormat);
    if (value && typeof value === "object") {
      const vertices = value.vertices || value.points || value.normalizedVertices || value.normalized_vertices;
      if (Array.isArray(vertices)) return imageBoxFromPoints(vertices);
      return imageBoxFromObject(value);
    }
    return imageBoxFromObject(region);
  }

  function imageBoxFromArray(values, format = "") {
    if (values.length >= 6) {
      const points = [];
      for (let index = 0; index + 1 < values.length; index += 2) {
        points.push({ x: Number(values[index]), y: Number(values[index + 1]) });
      }
      return imageBoxFromPoints(points);
    }
    if (values.length < 4) return null;
    const [a, b, c, d] = values.map(Number);
    if (![a, b, c, d].every(Number.isFinite)) return null;
    const normalizedFormat = String(format || "").toLowerCase().replace(/[^a-z]/g, "");
    if (["xyxy", "ltrb", "lefttoprightbottom"].includes(normalizedFormat)) {
      return { x: a, y: b, width: c - a, height: d - b };
    }
    if (["yxyx", "topbottom", "yminxminymaxxmax"].includes(normalizedFormat)) {
      return { x: b, y: a, width: d - b, height: c - a };
    }
    return { x: a, y: b, width: c, height: d };
  }

  function imageBoxFromPoints(points) {
    const normalized = points.map((point) => {
      if (Array.isArray(point)) return { x: Number(point[0]), y: Number(point[1]) };
      return {
        x: firstFiniteNumber(point?.x, point?.left),
        y: firstFiniteNumber(point?.y, point?.top),
      };
    }).filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
    if (!normalized.length) return null;
    const xs = normalized.map((point) => point.x);
    const ys = normalized.map((point) => point.y);
    const left = Math.min(...xs);
    const top = Math.min(...ys);
    return {
      x: left,
      y: top,
      width: Math.max(...xs) - left,
      height: Math.max(...ys) - top,
    };
  }

  function imageBoxFromObject(box) {
    const x = firstFiniteNumber(box.x, box.left, box.xMin, box.xmin, box.minX);
    const y = firstFiniteNumber(box.y, box.top, box.yMin, box.ymin, box.minY);
    let width = firstFiniteNumber(box.width, box.w);
    let height = firstFiniteNumber(box.height, box.h);
    const right = firstFiniteNumber(box.right, box.xMax, box.xmax, box.maxX);
    const bottom = firstFiniteNumber(box.bottom, box.yMax, box.ymax, box.maxY);
    if (!Number.isFinite(width) && Number.isFinite(right) && Number.isFinite(x)) width = right - x;
    if (!Number.isFinite(height) && Number.isFinite(bottom) && Number.isFinite(y)) height = bottom - y;
    if (![x, y, width, height].every(Number.isFinite)) return null;
    return { x, y, width, height };
  }

  function normalizeImageRegionBox(box, region, responseData, sourceWidth, sourceHeight) {
    let { x, y, width, height } = box;
    if (![x, y, width, height].every(Number.isFinite) || width === 0 || height === 0) return null;
    if (width < 0) {
      x += width;
      width = Math.abs(width);
    }
    if (height < 0) {
      y += height;
      height = Math.abs(height);
    }
    const unit = String(region.unit || responseData.coordinateUnit || responseData.unit || "").toLowerCase();
    const normalized = region.normalized === true
      || responseData.normalized === true
      || unit === "normalized"
      || Math.max(Math.abs(x), Math.abs(y), Math.abs(width), Math.abs(height)) <= 1.001;
    if (!normalized) {
      if (unit === "percent" || unit === "percentage" || unit === "%") {
        x /= 100;
        y /= 100;
        width /= 100;
        height /= 100;
      } else {
        const coordinateScale = firstFiniteNumber(
          region.coordinateScale,
          region.coordinate_scale,
          responseData.coordinateScale,
          responseData.coordinate_scale,
        );
        const divisorX = coordinateScale > 0 ? coordinateScale : sourceWidth;
        const divisorY = coordinateScale > 0 ? coordinateScale : sourceHeight;
        if (!(divisorX > 0) || !(divisorY > 0)) return null;
        x /= divisorX;
        width /= divisorX;
        y /= divisorY;
        height /= divisorY;
      }
    }
    const left = clampNumber(x, 0, 1);
    const top = clampNumber(y, 0, 1);
    const right = clampNumber(x + width, 0, 1);
    const bottom = clampNumber(y + height, 0, 1);
    if (right - left < 0.001 || bottom - top < 0.001) return null;
    return { x: left, y: top, width: right - left, height: bottom - top };
  }

  function firstFiniteNumber(...values) {
    for (const value of values) {
      if (value === null || value === "" || typeof value === "boolean") continue;
      const number = Number(value);
      if (Number.isFinite(number)) return number;
    }
    return Number.NaN;
  }

  function clampNumber(value, minimum, maximum) {
    return Math.min(maximum, Math.max(minimum, value));
  }

  function safeCssColor(value) {
    const color = String(value || "").trim();
    if (!color || color.length > 64) return "";
    try {
      return globalThis.CSS?.supports?.("color", color) ? color : "";
    } catch {
      return "";
    }
  }

  function scheduleImageTranslationPositions() {
    if (imageTranslationDestroyed || imagePositionFrame !== null) return;
    imagePositionFrame = window.requestAnimationFrame(() => {
      imagePositionFrame = null;
      for (const record of [...imageTranslationRecords.values()]) updateImageTranslationPosition(record);
    });
  }

  function updateImageTranslationPosition(record) {
    const image = record.image;
    if (!image.isConnected || record.source !== getImageSource(image)) {
      removeImageTranslationRecord(record);
      return;
    }
    const rect = image.getBoundingClientRect();
    const style = getComputedStyle(image);
    const onscreen = rect.width >= 1
      && rect.height >= 1
      && rect.bottom > 0
      && rect.right > 0
      && rect.top < window.innerHeight
      && rect.left < window.innerWidth
      && style.display !== "none"
      && style.visibility !== "hidden"
      && style.visibility !== "collapse"
      && Number(style.opacity) !== 0;
    const renderable = record.status === "translated"
      || record.status === "loading"
      || record.status === "error"
      || record.status === "unsupported"
      || !record.action.hidden;
    record.surface.hidden = !onscreen || !renderable;
    if (record.surface.hidden) return;

    record.surface.style.left = `${rect.left}px`;
    record.surface.style.top = `${rect.top}px`;
    record.surface.style.width = `${rect.width}px`;
    record.surface.style.height = `${rect.height}px`;
    if (
      record.status !== "translated"
      || (!record.overlayUrl && !record.regionElements.length)
    ) return;
    const contentBox = computeRenderedImageBox(image, rect, style);
    const layoutKey = [
      rect.width.toFixed(2),
      rect.height.toFixed(2),
      contentBox.x.toFixed(2),
      contentBox.y.toFixed(2),
      contentBox.width.toFixed(2),
      contentBox.height.toFixed(2),
    ].join(":");
    if (layoutKey === record.lastLayoutKey) return;
    record.lastLayoutKey = layoutKey;
    if (record.overlayUrl) {
      record.composite.style.left = `${contentBox.x}px`;
      record.composite.style.top = `${contentBox.y}px`;
      record.composite.style.width = `${contentBox.width}px`;
      record.composite.style.height = `${contentBox.height}px`;
      return;
    }
    for (const entry of record.regionElements) {
      const { region, element } = entry;
      const width = region.width * contentBox.width;
      const height = region.height * contentBox.height;
      element.style.left = `${contentBox.x + region.x * contentBox.width}px`;
      element.style.top = `${contentBox.y + region.y * contentBox.height}px`;
      element.style.width = `${width}px`;
      element.style.height = `${height}px`;
      element.style.transform = region.angle ? `rotate(${region.angle}deg)` : "";
      fitImageRegionText(entry, width, height, contentBox.height);
    }
  }

  function computeRenderedImageBox(image, rect, style = getComputedStyle(image)) {
    const naturalWidth = image.naturalWidth || rect.width;
    const naturalHeight = image.naturalHeight || rect.height;
    const borderBoxWidth = image.offsetWidth || rect.width;
    const borderBoxHeight = image.offsetHeight || rect.height;
    const scaleX = borderBoxWidth > 0 ? rect.width / borderBoxWidth : 1;
    const scaleY = borderBoxHeight > 0 ? rect.height / borderBoxHeight : 1;
    const insetLeft = (cssPixelValue(style.borderLeftWidth) + cssPixelValue(style.paddingLeft)) * scaleX;
    const insetRight = (cssPixelValue(style.borderRightWidth) + cssPixelValue(style.paddingRight)) * scaleX;
    const insetTop = (cssPixelValue(style.borderTopWidth) + cssPixelValue(style.paddingTop)) * scaleY;
    const insetBottom = (cssPixelValue(style.borderBottomWidth) + cssPixelValue(style.paddingBottom)) * scaleY;
    const contentWidth = Math.max(0, rect.width - insetLeft - insetRight);
    const contentHeight = Math.max(0, rect.height - insetTop - insetBottom);
    const fit = style.objectFit || "fill";
    if (fit === "fill" || !naturalWidth || !naturalHeight) {
      return { x: insetLeft, y: insetTop, width: contentWidth, height: contentHeight };
    }
    let scale = 1;
    if (fit === "contain") scale = Math.min(contentWidth / naturalWidth, contentHeight / naturalHeight);
    else if (fit === "cover") scale = Math.max(contentWidth / naturalWidth, contentHeight / naturalHeight);
    else if (fit === "scale-down") scale = Math.min(1, contentWidth / naturalWidth, contentHeight / naturalHeight);
    const width = naturalWidth * scale;
    const height = naturalHeight * scale;
    const [positionX, positionY] = parseImageObjectPosition(style.objectPosition);
    return {
      x: insetLeft + resolveImageObjectPosition(positionX, contentWidth - width, "x"),
      y: insetTop + resolveImageObjectPosition(positionY, contentHeight - height, "y"),
      width,
      height,
    };
  }

  function cssPixelValue(value) {
    const parsed = Number.parseFloat(String(value || "0"));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function parseImageObjectPosition(value) {
    const tokens = String(value || "50% 50%").trim().split(/\s+/).filter(Boolean);
    if (tokens.length === 1) {
      if (["top", "bottom"].includes(tokens[0])) return ["50%", tokens[0]];
      return [tokens[0], "50%"];
    }
    if (["top", "bottom"].includes(tokens[0]) || ["left", "right"].includes(tokens[1])) {
      return [tokens[1], tokens[0]];
    }
    return [tokens[0], tokens[1]];
  }

  function resolveImageObjectPosition(token, remaining, axis) {
    const value = String(token || "50%").toLowerCase();
    if (value === "center") return remaining / 2;
    if (value === "left" || value === "top") return 0;
    if (value === "right" || value === "bottom") return remaining;
    if (value.endsWith("%")) return remaining * (Number.parseFloat(value) / 100 || 0);
    if (value.endsWith("px")) return Number.parseFloat(value) || 0;
    const calculated = value.match(/^calc\(\s*(-?[\d.]+)%\s*([+-])\s*([\d.]+)px\s*\)$/);
    if (calculated) {
      const percentage = Number(calculated[1]) / 100;
      const offset = Number(calculated[3]) * (calculated[2] === "-" ? -1 : 1);
      return remaining * percentage + offset;
    }
    return axis === "x" || axis === "y" ? remaining / 2 : 0;
  }

  function fitImageRegionText(entry, width, height, renderedImageHeight) {
    const { element, text, region } = entry;
    const estimatedByLength = region.vertical
      ? width * 0.72
      : (width / Math.max(2, Math.min(region.text.length, 14))) * 1.65;
    const specified = region.fontSize > 0 ? region.fontSize * renderedImageHeight : Number.POSITIVE_INFINITY;
    let fontSize = Math.max(8, Math.min(32, height * 0.48, estimatedByLength, specified));
    element.style.fontSize = `${fontSize}px`;
    window.requestAnimationFrame(() => {
      if (!element.isConnected || element.hidden) return;
      for (let index = 0; index < 10 && fontSize > 8; index += 1) {
        if (text.scrollWidth <= element.clientWidth + 1 && text.scrollHeight <= element.clientHeight + 1) break;
        fontSize = Math.max(8, fontSize - 1);
        element.style.fontSize = `${fontSize}px`;
      }
    });
  }

  function handleImageLoad(event) {
    if (!(event.target instanceof HTMLImageElement)) return;
    const record = imageTranslationRecords.get(event.target);
    if (record) {
      if (record.source !== getImageSource(event.target)) removeImageTranslationRecord(record);
      else scheduleImageTranslationPositions();
    }
    if (isMangaPageFeatureEnabled()) scheduleMangaPageScan();
  }

  function handleImageError(event) {
    if (!(event.target instanceof HTMLImageElement)) return;
    removeImageTranslationRecord(imageTranslationRecords.get(event.target));
    if (isMangaPageFeatureEnabled()) scheduleMangaPageScan();
  }

  function removeImageTranslationRecord(record) {
    if (!record) return;
    cancelImageTranslationRequest(record);
    record.requestId = ++imageRequestSequence;
    window.clearTimeout(record.hideTimer);
    record.resizeObserver?.disconnect();
    record.surface?.remove();
    imageTranslationRecords.delete(record.image);
    mangaPageObserver?.unobserve(record.image);
    mangaPageObservedImages.delete(record.image);
    mangaPageQueuedImages.delete(record.image);
    if (imageHoveredTarget === record.image) imageHoveredTarget = null;
    if (imageLastContextTarget === record.image) imageLastContextTarget = null;
    updateMangaPageButton();
  }

  function resetImageTranslationRecords() {
    clearImageHoverTimers();
    for (const record of [...imageTranslationRecords.values()]) removeImageTranslationRecord(record);
    if (mangaPageTranslationActive) scheduleMangaPageScan(0);
  }

  function clearImageHoverTimers() {
    window.clearTimeout(imageHoverTimer);
    imageHoverTimer = null;
    for (const record of imageTranslationRecords.values()) {
      window.clearTimeout(record.hideTimer);
      record.hideTimer = null;
    }
  }

  function destroyImageTranslation() {
    if (imageTranslationDestroyed) return;
    imageTranslationDestroyed = true;
    clearImageHoverTimers();
    imageTranslationAbortController.abort();
    imageSourceObserver?.disconnect();
    window.clearTimeout(mangaPageScanTimer);
    mangaPageObserver?.disconnect();
    if (imagePositionFrame !== null) window.cancelAnimationFrame(imagePositionFrame);
    imagePositionFrame = null;
    for (const record of [...imageTranslationRecords.values()]) removeImageTranslationRecord(record);
    imageTranslationUi.host.remove();
  }

  function createSelectionUi() {
    const host = document.createElement("div");
    host.id = "lyt-selection-root";
    host.hidden = true;
    host.style.display = "none";
    host.setAttribute("data-light-translate", "ui");
    const shadow = host.attachShadow({ mode: "closed" });
    const selectionIconUrl = chrome.runtime.getURL("assets/icon-128.png");
    const languageOptions = SELECTION_TARGET_LANGUAGES.map((language) => `
      <button class="language-option" type="button" role="option" data-language="${language}">
        <span class="language-option-copy">
          <strong class="language-option-name">${I18n.languageLabel(language)}</strong>
          <small class="language-option-native">${SELECTION_LANGUAGE_NATIVE_NAMES[language]}</small>
        </span>
        <svg class="language-check" viewBox="0 0 20 20" aria-hidden="true"><path d="m5 10 3 3 7-7"/></svg>
      </button>
    `).join("");
    shadow.innerHTML = `
      <style>
        :host { all: initial; color-scheme: light; }
        :host([hidden]) { display: none !important; }
        *, *::before, *::after { box-sizing: border-box; }
        .surface {
          --paper: #fffaf0;
          --panel: #ffffff;
          --ink: #1d2b24;
          --muted: #788178;
          --accent: #e85e3d;
          --accent-text: #b84029;
          --line: rgba(28, 29, 32, .12);
          position: fixed;
          z-index: 2147483647;
          font-family: "Avenir Next", "PingFang SC", "Microsoft YaHei", sans-serif;
        }
        button, input { font: inherit; }
        button:focus-visible, input:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
        [hidden] { display: none !important; }
        .selection-icon-trigger,
        .selection-dot-trigger {
          display: grid;
          place-items: center;
          padding: 0;
          border: 0;
          cursor: pointer;
          transition: transform .14s ease, box-shadow .14s ease;
        }
        .selection-icon-trigger {
          width: 42px;
          height: 42px;
          overflow: hidden;
          border: 1px solid var(--line);
          border-radius: 50%;
          background: var(--panel);
          box-shadow: 0 10px 28px rgba(28, 29, 32, .2);
        }
        .selection-icon-trigger img { display: block; width: 32px; height: 32px; border-radius: 50%; object-fit: cover; }
        .selection-dot-trigger {
          width: 20px;
          height: 20px;
          border-radius: 50%;
          background: var(--panel);
          box-shadow: 0 6px 18px rgba(28, 29, 32, .2);
        }
        .selection-dot-trigger::before { content: ""; width: 10px; height: 10px; border-radius: 50%; background: var(--accent); }
        .selection-icon-trigger:hover,
        .selection-dot-trigger:hover { transform: translateY(-1px) scale(1.04); box-shadow: 0 12px 30px rgba(28, 29, 32, .24); }
        .selection-icon-trigger:active,
        .selection-dot-trigger:active { transform: scale(.96); }
        .toolbar {
          height: 44px;
          display: flex;
          align-items: center;
          padding: 4px;
          border: 1px solid var(--line);
          border-radius: 12px;
          background: color-mix(in srgb, var(--panel) 96%, transparent);
          box-shadow: 0 12px 34px rgba(28, 29, 32, .19);
          backdrop-filter: blur(18px);
          -webkit-backdrop-filter: blur(18px);
        }
        .brand-mark {
          width: 34px;
          height: 34px;
          display: grid;
          place-items: center;
          flex: 0 0 auto;
          border-radius: 50%;
          overflow: hidden;
        }
        .brand-mark img { display: block; width: 30px; height: 30px; border-radius: 50%; object-fit: cover; }
        .translate-action,
        .language-toggle,
        .toolbar-close {
          height: 34px;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          border: 0;
          background: transparent;
          color: var(--ink);
          cursor: pointer;
        }
        .translate-action { min-width: 0; padding: 0 11px 0 10px; font-size: 14px; font-weight: 700; }
        .translate-action:hover,
        .language-toggle:hover,
        .toolbar-close:hover { background: rgba(28, 29, 32, .06); }
        .translate-action:active,
        .language-toggle:active,
        .toolbar-close:active { transform: scale(.97); }
        .language-toggle { width: 30px; padding: 0; border-radius: 7px; color: var(--muted); }
        .language-toggle svg,
        .card-language svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; transition: transform .14s ease; }
        .language-toggle[aria-expanded="true"] svg,
        .card-language[aria-expanded="true"] svg { transform: rotate(180deg); }
        .toolbar-divider { width: 1px; height: 22px; margin: 0 3px; background: var(--line); }
        .toolbar-close { width: 34px; padding: 0; border-radius: 8px; color: var(--muted); }
        .toolbar-close svg,
        .card-pin svg,
        .card-close svg,
        .copy svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
        .language-menu {
          position: absolute;
          z-index: 2;
          top: 50px;
          left: 0;
          width: min(236px, calc(100vw - 24px));
          padding: 8px;
          overflow: hidden;
          border: 1px solid var(--line);
          border-radius: 14px;
          background: var(--panel);
          box-shadow: 0 18px 48px rgba(28, 29, 32, .21);
        }
        .surface[data-view="card"] .language-menu { top: 55px; left: 12px; }
        .language-search {
          height: 34px;
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 0 8px;
          border-radius: 8px;
          background: rgba(28, 29, 32, .055);
          color: var(--muted);
        }
        .language-search svg { width: 15px; height: 15px; flex: 0 0 auto; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; }
        .language-search input { min-width: 0; width: 100%; padding: 0; border: 0; outline: 0; background: transparent; color: var(--ink); font-size: 12px; }
        .language-search input::placeholder { color: color-mix(in srgb, var(--muted) 72%, transparent); }
        .language-options { max-height: min(240px, calc(100vh - 96px)); margin-top: 5px; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin; }
        .language-option {
          width: 100%;
          min-height: 42px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 6px 8px;
          border: 0;
          border-radius: 9px;
          background: transparent;
          color: var(--ink);
          cursor: pointer;
          text-align: left;
        }
        .language-option:hover,
        .language-option:focus-visible { background: rgba(28, 29, 32, .055); }
        .language-option[aria-selected="true"] { background: color-mix(in srgb, var(--accent) 13%, transparent); color: var(--accent-text); }
        .language-option-copy { min-width: 0; display: grid; gap: 1px; }
        .language-option-name { font-size: 13px; font-weight: 700; line-height: 1.25; }
        .language-option-native { overflow: hidden; color: var(--muted); font-size: 11px; line-height: 1.25; text-overflow: ellipsis; white-space: nowrap; }
        .language-option-native:empty { display: none; }
        .language-check { width: 18px; height: 18px; flex: 0 0 auto; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; opacity: 0; }
        .language-option[aria-selected="true"] .language-check { opacity: 1; }
        .language-empty { margin: 13px 6px 7px; color: var(--muted); font-size: 12px; text-align: center; }
        .card {
          position: relative;
          display: flex;
          flex-direction: column;
          width: min(420px, calc(100vw - 24px));
          min-width: min(400px, calc(100vw - 24px));
          min-height: min(240px, calc(100vh - 24px));
          max-width: calc(100vw - 24px);
          max-height: calc(100vh - 24px);
          border: 1px solid var(--line);
          border-radius: 14px;
          background: var(--panel);
          color: var(--ink);
          box-shadow: 0 18px 52px rgba(28, 29, 32, .2);
          overflow: hidden;
        }
        .head { min-height: 54px; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 9px 8px 14px; border-bottom: 1px solid var(--line); cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
        .card[data-dragging="true"] .head { cursor: grabbing; }
        .head button { cursor: pointer; }
        .card-heading { min-width: 0; display: flex; align-items: center; gap: 8px; }
        .card-title { flex: 0 0 auto; color: var(--ink); font-size: 14px; font-weight: 800; }
        .card-language { min-width: 0; height: 34px; display: flex; align-items: center; gap: 6px; padding: 0 9px; overflow: hidden; border: 0; border-radius: 8px; background: rgba(28, 29, 32, .055); color: var(--ink); cursor: pointer; font-size: 12px; font-weight: 650; }
        .card-language-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
        .actions { display: flex; align-items: center; gap: 2px; }
        .card-pin,
        .card-close { width: 34px; height: 34px; display: inline-flex; align-items: center; justify-content: center; padding: 0; border: 0; border-radius: 8px; background: transparent; color: var(--muted); cursor: pointer; }
        .card-pin:hover,
        .card-close:hover { background: rgba(28, 29, 32, .06); color: var(--ink); }
        .card-pin[aria-pressed="true"] { background: color-mix(in srgb, var(--accent) 13%, transparent); color: var(--accent-text); }
        .translation { min-height: 76px; max-height: min(380px, calc(100vh - 100px)); flex: 1 1 auto; padding: 15px 22px 22px 16px; overflow-y: auto; font-family: "Avenir Next", "PingFang SC", "Microsoft YaHei", sans-serif; font-size: 14px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
        .card[data-resized="true"] .translation { min-height: 0; max-height: none; }
        .card-footer { position: relative; z-index: 1; min-height: 48px; flex: 0 0 auto; display: flex; align-items: center; justify-content: flex-end; padding: 7px 32px 7px 10px; border-top: 1px solid var(--line); background: var(--panel); }
        .copy { height: 34px; display: inline-flex; align-items: center; justify-content: center; gap: 6px; padding: 0 11px; border: 0; border-radius: 8px; background: rgba(28, 29, 32, .045); color: var(--ink); cursor: pointer; font-size: 12px; }
        .copy:hover { background: rgba(28, 29, 32, .08); }
        .copy:disabled { cursor: default; opacity: .6; }
        .resize-handle {
          position: absolute;
          right: 0;
          bottom: 0;
          width: 26px;
          height: 26px;
          padding: 0;
          border: 0;
          background: transparent;
          color: var(--muted);
          cursor: nwse-resize;
          touch-action: none;
          z-index: 2;
        }
        .resize-handle::before {
          content: "";
          position: absolute;
          right: 5px;
          bottom: 5px;
          width: 10px;
          height: 10px;
          border-right: 3px solid currentColor;
          border-bottom: 3px solid currentColor;
          border-radius: 0 0 4px;
          opacity: .48;
          transition: opacity .14s ease;
        }
        .resize-handle:hover::before,
        .resize-handle:focus-visible::before,
        .card[data-resizing="true"] .resize-handle::before { opacity: .9; }
        .loading { color: var(--muted); }
        .error { color: #c45f42; }
        @media (prefers-color-scheme: dark) {
          .surface { --paper: #1d2b24; --panel: #20221f; --ink: #fffaf0; --muted: #aab5aa; --accent: #f27a5d; --accent-text: #ff9d83; --line: rgba(255,255,255,.12); }
          .toolbar, .card, .language-menu, .selection-icon-trigger, .selection-dot-trigger { box-shadow: 0 18px 48px rgba(0,0,0,.34); }
          .translate-action:hover, .language-toggle:hover, .toolbar-close:hover, .copy:hover, .card-pin:hover, .card-close:hover, .language-option:hover { background: rgba(255,255,255,.07); }
          .card-pin[aria-pressed="true"] { background: color-mix(in srgb, var(--accent) 18%, transparent); color: var(--accent-text); }
        }
        @media (prefers-reduced-motion: no-preference) {
          .surface { animation: appear .14s ease-out both; }
          @keyframes appear { from { opacity: 0; transform: translateY(5px) scale(.98); } }
        }
      </style>
      <div class="surface" data-view="toolbar">
        <button class="selection-icon-trigger" type="button" aria-label="${t("content.selection.translate")}" title="${t("content.selection.translate")}" hidden><img src="${selectionIconUrl}" alt=""></button>
        <button class="selection-dot-trigger" type="button" aria-label="${t("content.selection.translate")}" title="${t("content.selection.translate")}" hidden></button>
        <div class="toolbar">
          <span class="brand-mark" aria-hidden="true"><img src="${selectionIconUrl}" alt=""></span>
          <button class="translate-action" type="button"><span class="translate-label">${t("content.selection.toolbarTranslate")}</span></button>
          <button class="language-toggle" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="lyt-selection-language-menu"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7 5 5 5-5"/></svg></button>
          <span class="toolbar-divider" aria-hidden="true"></span>
          <button class="toolbar-close" type="button" aria-label="${t("common.close")}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button>
        </div>
        <div class="language-menu" id="lyt-selection-language-menu" role="dialog" hidden>
          <label class="language-search">
            <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 4 4"/></svg>
            <input class="language-search-input" type="search" autocomplete="off" spellcheck="false" placeholder="${t("popup.language.searchPlaceholder")}">
          </label>
          <div class="language-options" role="listbox">${languageOptions}</div>
          <p class="language-empty" hidden>${t("popup.language.noResults")}</p>
        </div>
        <div class="card" role="dialog" hidden>
          <div class="head">
            <span class="card-heading">
              <strong class="card-title">${t("content.selection.resultTitle")}</strong>
              <button class="card-language" type="button" aria-haspopup="listbox" aria-expanded="false" aria-controls="lyt-selection-language-menu"><span class="card-language-label"></span><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 7 5 5 5-5"/></svg></button>
            </span>
            <span class="actions">
              <button class="card-pin" type="button" aria-pressed="false" aria-label="${t("content.selection.pinPanel")}" title="${t("content.selection.pinPanel")}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 17v5M5 17h14M17 3v5.5a2 2 0 0 0 .586 1.414L19 11.328V13H5v-1.672l1.414-1.414A2 2 0 0 0 7 8.5V3M5 3h14"/></svg></button>
              <button class="card-close" type="button" aria-label="${t("common.close")}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15"/></svg></button>
            </span>
          </div>
          <div class="translation" role="status" aria-live="polite"></div>
          <div class="card-footer" hidden>
            <button class="copy" type="button"><svg viewBox="0 0 20 20" aria-hidden="true"><rect x="7" y="7" width="9" height="9" rx="2"/><path d="M13 7V6a2 2 0 0 0-2-2H6a2 2 0 0 0 2 2v5a2 2 0 0 0 2 2h1"/></svg><span class="copy-label">${t("common.copy")}</span></button>
          </div>
          <button class="resize-handle" type="button"></button>
        </div>
      </div>
    `;

    const ui = {
      host,
      surface: shadow.querySelector(".surface"),
      toolbar: shadow.querySelector(".toolbar"),
      iconTrigger: shadow.querySelector(".selection-icon-trigger"),
      dotTrigger: shadow.querySelector(".selection-dot-trigger"),
      translate: shadow.querySelector(".translate-action"),
      translateLabel: shadow.querySelector(".translate-label"),
      languageToggle: shadow.querySelector(".language-toggle"),
      toolbarClose: shadow.querySelector(".toolbar-close"),
      languageMenu: shadow.querySelector(".language-menu"),
      languageSearch: shadow.querySelector(".language-search-input"),
      languageOptions: [...shadow.querySelectorAll(".language-option")],
      languageEmpty: shadow.querySelector(".language-empty"),
      card: shadow.querySelector(".card"),
      head: shadow.querySelector(".head"),
      body: shadow.querySelector(".translation"),
      cardTitle: shadow.querySelector(".card-title"),
      cardLanguage: shadow.querySelector(".card-language"),
      cardLanguageLabel: shadow.querySelector(".card-language-label"),
      footer: shadow.querySelector(".card-footer"),
      copy: shadow.querySelector(".copy"),
      copyLabel: shadow.querySelector(".copy-label"),
      cardPin: shadow.querySelector(".card-pin"),
      cardClose: shadow.querySelector(".card-close"),
      resizeHandle: shadow.querySelector(".resize-handle"),
      selectedText: "",
      translatedText: "",
      anchorRect: null,
      targetLanguage: settings.targetLanguage,
      requestId: 0,
      dismissedSelection: null,
      cardSize: null,
      cardDrag: null,
      cardResize: null,
      manuallyPositioned: false,
      pinned: false,
    };
    bindSelectionCardInteractions(ui);
    ui.translate.addEventListener("click", () => translateSelection(ui, ui.targetLanguage));
    ui.iconTrigger.addEventListener("click", () => translateSelection(ui, ui.targetLanguage));
    ui.dotTrigger.addEventListener("click", () => translateSelection(ui, ui.targetLanguage));
    ui.languageToggle.addEventListener("click", () => toggleSelectionLanguageMenu(ui));
    ui.cardLanguage.addEventListener("click", () => toggleSelectionLanguageMenu(ui));
    ui.cardPin.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      setSelectionPinned(ui, !ui.pinned);
    });
    bindSelectionDismissControl(ui.toolbarClose, ui);
    bindSelectionDismissControl(ui.cardClose, ui);
    ui.languageSearch.addEventListener("input", () => filterSelectionLanguages(ui));
    for (const option of ui.languageOptions) {
      option.addEventListener("click", () => selectSelectionTargetLanguage(ui, option.dataset.language));
    }
    shadow.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (!ui.languageMenu.hidden) closeSelectionLanguageMenu(ui);
      else dismissSelectionUi(ui);
    });
    ui.copy.addEventListener("click", () => copySelectionTranslation(ui));
    (document.documentElement || document.body).append(host);
    return ui;
  }

  function bindSelectionDismissControl(button, ui) {
    button.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      dismissSelectionUi(ui);
    });
    button.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (!ui.host.hidden) dismissSelectionUi(ui);
    });
  }

  function localizeSelectionUi() {
    if (!selectionUi) return;
    selectionUi.translateLabel.textContent = t("content.selection.toolbarTranslate");
    selectionUi.translate.setAttribute("aria-label", t("content.selection.translate"));
    selectionUi.iconTrigger.setAttribute("aria-label", t("content.selection.translate"));
    selectionUi.iconTrigger.title = t("content.selection.translate");
    selectionUi.dotTrigger.setAttribute("aria-label", t("content.selection.translate"));
    selectionUi.dotTrigger.title = t("content.selection.translate");
    selectionUi.cardTitle.textContent = t("content.selection.resultTitle");
    selectionUi.card.setAttribute("aria-label", t("content.selection.resultTitle"));
    selectionUi.head.title = t("content.selection.dragPanel");
    selectionUi.resizeHandle.setAttribute("aria-label", t("content.selection.resizePanel"));
    selectionUi.resizeHandle.title = t("content.selection.resizePanel");
    selectionUi.copyLabel.textContent = t("common.copy");
    selectionUi.copy.setAttribute("aria-label", t("content.selection.copyTranslation"));
    updateSelectionPinControl(selectionUi);
    selectionUi.toolbarClose.setAttribute("aria-label", t("common.close"));
    selectionUi.cardClose.setAttribute("aria-label", t("common.close"));
    selectionUi.languageSearch.placeholder = t("popup.language.searchPlaceholder");
    selectionUi.languageSearch.setAttribute("aria-label", t("popup.language.searchPlaceholder"));
    selectionUi.languageMenu.setAttribute("aria-label", t("content.selection.languageMenu"));
    selectionUi.languageEmpty.textContent = t("popup.language.noResults");
    for (const option of selectionUi.languageOptions) {
      const language = option.dataset.language;
      const localized = I18n.languageLabel(language);
      const nativeName = SELECTION_LANGUAGE_NATIVE_NAMES[language];
      option.querySelector(".language-option-name").textContent = localized;
      option.querySelector(".language-option-native").textContent = nativeName === localized ? "" : nativeName;
    }
    syncSelectionTargetLanguage(selectionUi, selectionUi.targetLanguage || settings.targetLanguage);
  }

  function syncSelectionTargetLanguage(ui, targetLanguage) {
    const language = SELECTION_TARGET_LANGUAGES.includes(targetLanguage) ? targetLanguage : settings.targetLanguage;
    ui.targetLanguage = language;
    const label = I18n.languageLabel(language);
    const ariaLabel = t("content.selection.chooseLanguage", { language: label });
    ui.languageToggle.setAttribute("aria-label", ariaLabel);
    ui.cardLanguage.setAttribute("aria-label", ariaLabel);
    ui.cardLanguageLabel.textContent = label;
    for (const option of ui.languageOptions) {
      const selected = option.dataset.language === language;
      option.setAttribute("aria-selected", String(selected));
    }
  }

  function updateSelectionPinControl(ui) {
    const label = t(ui.pinned ? "content.selection.unpinPanel" : "content.selection.pinPanel");
    ui.cardPin.setAttribute("aria-pressed", String(ui.pinned));
    ui.cardPin.setAttribute("aria-label", label);
    ui.cardPin.title = label;
    if (ui.pinned) ui.card.dataset.pinned = "true";
    else delete ui.card.dataset.pinned;
  }

  function setSelectionPinned(ui, pinned) {
    ui.pinned = Boolean(pinned);
    updateSelectionPinControl(ui);
  }

  function selectSelectionTargetLanguage(ui, language) {
    syncSelectionTargetLanguage(ui, language);
    closeSelectionLanguageMenu(ui);
    void translateSelection(ui, ui.targetLanguage);
  }

  async function copySelectionTranslation(ui) {
    if (!ui.translatedText || ui.copy.disabled) return;
    ui.copy.disabled = true;
    try {
      await writeTextToClipboard(ui.translatedText);
      ui.copyLabel.textContent = t("common.copied");
    } catch {
      ui.copyLabel.textContent = t("content.selection.copyFailed");
    }
    window.setTimeout(() => {
      ui.copyLabel.textContent = t("common.copy");
      ui.copy.disabled = false;
    }, 1200);
  }

  async function writeTextToClipboard(text) {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch {
        // Fall through for pages that block the async Clipboard API.
      }
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.readOnly = true;
    textarea.setAttribute("aria-hidden", "true");
    textarea.style.cssText = "position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none";
    (document.body || document.documentElement).append(textarea);
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } finally {
      textarea.remove();
    }
    if (!copied) throw new Error("Clipboard write failed");
  }

  function toggleSelectionLanguageMenu(ui) {
    if (!ui.languageMenu.hidden) {
      closeSelectionLanguageMenu(ui);
      return;
    }
    ui.languageSearch.value = "";
    filterSelectionLanguages(ui);
    ui.languageMenu.hidden = false;
    ui.languageToggle.setAttribute("aria-expanded", "true");
    ui.cardLanguage.setAttribute("aria-expanded", "true");
    const cardOpen = !ui.card.hidden;
    if (cardOpen && ui.manuallyPositioned) clampSelectionSurface(ui);
    else positionSelectionUi(
      ui.anchorRect,
      cardOpen ? (ui.cardSize?.width || SELECTION_CARD_DEFAULT_WIDTH) : SELECTION_LANGUAGE_MENU_WIDTH,
      cardOpen
        ? Math.max(ui.cardSize?.height || SELECTION_CARD_DEFAULT_HEIGHT, SELECTION_LANGUAGE_MENU_HEIGHT + 55)
        : SELECTION_LANGUAGE_MENU_HEIGHT + 50,
    );
    clampSelectionSurface(ui);
    window.requestAnimationFrame(() => ui.languageSearch.focus({ preventScroll: true }));
  }

  function closeSelectionLanguageMenu(ui) {
    ui.languageMenu.hidden = true;
    ui.languageToggle.setAttribute("aria-expanded", "false");
    ui.cardLanguage.setAttribute("aria-expanded", "false");
  }

  function filterSelectionLanguages(ui) {
    const query = ui.languageSearch.value.normalize("NFKD").toLocaleLowerCase().trim();
    let visible = 0;
    for (const option of ui.languageOptions) {
      const language = option.dataset.language;
      const searchText = `${language} ${I18n.languageLabel(language)} ${SELECTION_LANGUAGE_NATIVE_NAMES[language]}`
        .normalize("NFKD")
        .toLocaleLowerCase();
      option.hidden = Boolean(query && !searchText.includes(query));
      if (!option.hidden) visible += 1;
    }
    ui.languageEmpty.hidden = visible > 0;
  }

  function bindSelectionCardInteractions(ui) {
    const handlePointerMove = (event) => {
      if (ui.cardDrag?.pointerId === event.pointerId) {
        event.preventDefault();
        ui.manuallyPositioned = true;
        const bounds = selectionSurfaceBounds(ui);
        setSelectionSurfacePoint(
          ui,
          ui.cardDrag.startLeft + event.clientX - ui.cardDrag.startX,
          ui.cardDrag.startTop + event.clientY - ui.cardDrag.startY,
          bounds,
        );
        return;
      }
      if (ui.cardResize?.pointerId !== event.pointerId) return;
      event.preventDefault();
      ui.manuallyPositioned = true;
      setSelectionCardSize(
        ui,
        ui.cardResize.startWidth + event.clientX - ui.cardResize.startX,
        ui.cardResize.startHeight + event.clientY - ui.cardResize.startY,
        { left: ui.cardResize.startLeft, top: ui.cardResize.startTop },
      );
    };

    const finishPointerInteraction = (event) => {
      if (ui.cardDrag?.pointerId === event.pointerId) {
        releaseSelectionPointer(ui.head, event.pointerId);
        ui.cardDrag = null;
        delete ui.card.dataset.dragging;
      }
      if (ui.cardResize?.pointerId === event.pointerId) {
        releaseSelectionPointer(ui.resizeHandle, event.pointerId);
        ui.cardResize = null;
        delete ui.card.dataset.resizing;
      }
    };

    ui.head.addEventListener("pointerdown", (event) => {
      const path = event.composedPath();
      if (event.button !== 0 || path.includes(ui.cardLanguage) || path.includes(ui.cardPin) || path.includes(ui.cardClose)) return;
      const rect = ui.surface.getBoundingClientRect();
      ui.cardDrag = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startLeft: rect.left,
        startTop: rect.top,
      };
      ui.card.dataset.dragging = "true";
      event.preventDefault();
      captureSelectionPointer(ui.head, event.pointerId);
    });

    ui.resizeHandle.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      const cardRect = ui.card.getBoundingClientRect();
      const surfaceRect = ui.surface.getBoundingClientRect();
      ui.cardResize = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startWidth: cardRect.width,
        startHeight: cardRect.height,
        startLeft: surfaceRect.left,
        startTop: surfaceRect.top,
      };
      ui.card.dataset.resizing = "true";
      event.preventDefault();
      event.stopPropagation();
      captureSelectionPointer(ui.resizeHandle, event.pointerId);
    });

    ui.resizeHandle.addEventListener("keydown", (event) => {
      const step = event.shiftKey ? 30 : 10;
      const delta = {
        ArrowLeft: [-step, 0],
        ArrowRight: [step, 0],
        ArrowUp: [0, -step],
        ArrowDown: [0, step],
      }[event.key];
      if (!delta) return;
      event.preventDefault();
      const cardRect = ui.card.getBoundingClientRect();
      const surfaceRect = ui.surface.getBoundingClientRect();
      ui.manuallyPositioned = true;
      setSelectionCardSize(ui, cardRect.width + delta[0], cardRect.height + delta[1], {
        left: surfaceRect.left,
        top: surfaceRect.top,
      });
    });

    window.addEventListener("pointermove", handlePointerMove, true);
    window.addEventListener("pointerup", finishPointerInteraction, true);
    window.addEventListener("pointercancel", finishPointerInteraction, true);
  }

  function captureSelectionPointer(element, pointerId) {
    try {
      element.setPointerCapture(pointerId);
    } catch {
      // Window-level listeners keep drag and resize functional without pointer capture.
    }
  }

  function releaseSelectionPointer(element, pointerId) {
    try {
      if (element.hasPointerCapture(pointerId)) element.releasePointerCapture(pointerId);
    } catch {
      // Pointer capture may already be released when the page loses focus.
    }
  }

  function selectionSurfaceBounds(ui) {
    const surfaceRect = ui.surface.getBoundingClientRect();
    const visibleElements = [ui.iconTrigger, ui.dotTrigger, ui.toolbar, ui.card, ui.languageMenu]
      .filter((element) => !element.hidden);
    let leftOffset = 0;
    let topOffset = 0;
    let rightOffset = surfaceRect.width;
    let bottomOffset = surfaceRect.height;
    for (const element of visibleElements) {
      const rect = element.getBoundingClientRect();
      leftOffset = Math.min(leftOffset, rect.left - surfaceRect.left);
      topOffset = Math.min(topOffset, rect.top - surfaceRect.top);
      rightOffset = Math.max(rightOffset, rect.right - surfaceRect.left);
      bottomOffset = Math.max(bottomOffset, rect.bottom - surfaceRect.top);
    }
    return { leftOffset, topOffset, rightOffset, bottomOffset };
  }

  function setSelectionSurfacePoint(ui, left, top, bounds = selectionSurfaceBounds(ui)) {
    const minLeft = SELECTION_VIEWPORT_GAP - bounds.leftOffset;
    const minTop = SELECTION_VIEWPORT_GAP - bounds.topOffset;
    const maxLeft = Math.max(minLeft, window.innerWidth - SELECTION_VIEWPORT_GAP - bounds.rightOffset);
    const maxTop = Math.max(minTop, window.innerHeight - SELECTION_VIEWPORT_GAP - bounds.bottomOffset);
    ui.surface.style.left = `${Math.min(maxLeft, Math.max(minLeft, left))}px`;
    ui.surface.style.top = `${Math.min(maxTop, Math.max(minTop, top))}px`;
  }

  function clampSelectionSurface(ui) {
    if (ui.host.hidden) return;
    const rect = ui.surface.getBoundingClientRect();
    setSelectionSurfacePoint(ui, rect.left, rect.top);
  }

  function setSelectionCardSize(ui, width, height, { left, top } = {}) {
    const maxViewportWidth = Math.max(1, window.innerWidth - SELECTION_VIEWPORT_GAP * 2);
    const maxViewportHeight = Math.max(1, window.innerHeight - SELECTION_VIEWPORT_GAP * 2);
    const minWidth = Math.min(SELECTION_CARD_MIN_WIDTH, maxViewportWidth);
    const minHeight = Math.min(SELECTION_CARD_MIN_HEIGHT, maxViewportHeight);
    const surfaceRect = ui.surface.getBoundingClientRect();
    const surfaceLeft = Number.isFinite(left) ? left : surfaceRect.left;
    const surfaceTop = Number.isFinite(top) ? top : surfaceRect.top;
    const maxWidth = Math.max(minWidth, Math.min(maxViewportWidth, window.innerWidth - SELECTION_VIEWPORT_GAP - surfaceLeft));
    const maxHeight = Math.max(minHeight, Math.min(maxViewportHeight, window.innerHeight - SELECTION_VIEWPORT_GAP - surfaceTop));
    const safeWidth = Math.min(maxWidth, Math.max(minWidth, width));
    const safeHeight = Math.min(maxHeight, Math.max(minHeight, height));
    ui.card.style.width = `${safeWidth}px`;
    ui.card.style.height = `${safeHeight}px`;
    ui.card.dataset.resized = "true";
    ui.cardSize = { width: safeWidth, height: safeHeight };
    updateSelectionFooter(ui);
    clampSelectionSurface(ui);
  }

  function constrainSelectionCard(ui) {
    if (ui.cardSize) {
      const maxWidth = Math.max(1, window.innerWidth - SELECTION_VIEWPORT_GAP * 2);
      const maxHeight = Math.max(1, window.innerHeight - SELECTION_VIEWPORT_GAP * 2);
      const width = Math.min(maxWidth, Math.max(Math.min(SELECTION_CARD_MIN_WIDTH, maxWidth), ui.cardSize.width));
      const height = Math.min(maxHeight, Math.max(Math.min(SELECTION_CARD_MIN_HEIGHT, maxHeight), ui.cardSize.height));
      ui.card.style.width = `${width}px`;
      ui.card.style.height = `${height}px`;
      ui.cardSize = { width, height };
    }
    updateSelectionFooter(ui);
    clampSelectionSurface(ui);
  }

  function updateSelectionFooter(ui) {
    const translationReady = Boolean(ui.translatedText)
      && ui.body.className === "translation"
      && !ui.card.hidden;
    ui.footer.hidden = !translationReady;
  }

  function positionSelectionCard(ui) {
    if (ui.manuallyPositioned) {
      constrainSelectionCard(ui);
      return;
    }
    positionSelectionUi(
      ui.anchorRect,
      ui.cardSize?.width || SELECTION_CARD_DEFAULT_WIDTH,
      ui.cardSize?.height || SELECTION_CARD_DEFAULT_HEIGHT,
    );
    clampSelectionSurface(ui);
  }

  function bindSelectionTranslation() {
    document.addEventListener("mouseup", (event) => {
      if (!settings.selectionEnabled || event.composedPath().includes(selectionUi.host)) return;
      if (selectionUi.pinned && !selectionUi.host.hidden) return;
      const dismissedSelection = selectionUi.dismissedSelection;
      if (dismissedSelection && selectionMatchesSnapshot(dismissedSelection)) return;
      selectionUi.dismissedSelection = null;
      window.setTimeout(showSelectionTrigger, 10);
    }, true);
    document.addEventListener("keydown", (event) => {
      const triggerKey = SELECTION_TRIGGER_KEYS[normalizedSelectionMode()];
      if (!settings.selectionEnabled || !triggerKey) {
        selectionModifierGesture = null;
        return;
      }
      if (event.key === triggerKey) {
        if (!event.repeat) selectionModifierGesture = { key: triggerKey, disqualified: false };
        return;
      }
      if (
        selectionModifierGesture
        && !(selectionModifierGesture.key === "Shift" && event.key.startsWith("Arrow"))
      ) {
        selectionModifierGesture.disqualified = true;
      }
    }, true);
    document.addEventListener("keyup", (event) => {
      const mode = normalizedSelectionMode();
      const gesture = selectionModifierGesture;
      if (gesture?.key === event.key) selectionModifierGesture = null;
      if (!settings.selectionEnabled) return;
      if (event.key.startsWith("Arrow")) window.setTimeout(showSelectionTrigger, 10);
      if (
        SELECTION_TRIGGER_KEYS[mode] === event.key
        && gesture?.key === event.key
        && !gesture.disqualified
        && selectionUi.host.hidden
      ) {
        window.setTimeout(() => showSelectionTrigger({ triggerKey: true }), 10);
      }
    }, true);
    document.addEventListener("mousedown", (event) => {
      if (event.composedPath().includes(selectionUi.host)) return;
      if (!selectionUi.host.hidden && !selectionUi.pinned) dismissSelectionUi(selectionUi);
    }, true);
    window.addEventListener("scroll", () => {
      if (!selectionUi.host.hidden && !selectionUi.pinned) dismissSelectionUi(selectionUi);
    }, { passive: true, capture: true });
    window.addEventListener("resize", () => constrainSelectionCard(selectionUi), { passive: true });
  }

  function captureSelectionSnapshot() {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return null;
    const range = selection.getRangeAt(0);
    return {
      startContainer: range.startContainer,
      startOffset: range.startOffset,
      endContainer: range.endContainer,
      endOffset: range.endOffset,
    };
  }

  function selectionMatchesSnapshot(snapshot) {
    const selection = window.getSelection();
    if (!selection?.rangeCount) return false;
    const range = selection.getRangeAt(0);
    return range.startContainer === snapshot.startContainer
      && range.startOffset === snapshot.startOffset
      && range.endContainer === snapshot.endContainer
      && range.endOffset === snapshot.endOffset;
  }

  function normalizedSelectionMode() {
    return SELECTION_TRIGGER_MODES.has(settings.selectionMode) ? settings.selectionMode : "button";
  }

  function selectionOwnsModifierKey(key) {
    return settings.selectionEnabled && SELECTION_TRIGGER_KEYS[normalizedSelectionMode()] === key;
  }

  function showSelectionTrigger({ triggerKey = false } = {}) {
    if (selectionUi.pinned && !selectionUi.host.hidden) return;
    if (selectionUi.dismissedSelection && selectionMatchesSnapshot(selectionUi.dismissedSelection)) return;
    const selection = window.getSelection();
    const text = Core.normalizeText(selection?.toString());
    if (!Core.shouldTranslateText(text, { minLength: 2, maxLength: 1800 })) {
      hideSelectionUi(selectionUi);
      return;
    }

    const range = selection.rangeCount ? selection.getRangeAt(0) : null;
    const rect = range?.getBoundingClientRect();
    if (!rect || (!rect.width && !rect.height)) return;

    selectionUi.selectedText = text;
    selectionUi.translatedText = "";
    selectionUi.anchorRect = rect;
    selectionUi.dismissedSelection = null;
    selectionUi.manuallyPositioned = false;
    selectionUi.requestId += 1;
    const mode = normalizedSelectionMode();
    selectionUi.surface.dataset.view = "trigger";
    selectionUi.iconTrigger.hidden = true;
    selectionUi.dotTrigger.hidden = true;
    selectionUi.toolbar.hidden = true;
    selectionUi.card.hidden = true;
    updateSelectionFooter(selectionUi);
    closeSelectionLanguageMenu(selectionUi);
    syncSelectionTargetLanguage(selectionUi, settings.targetLanguage);

    if (SELECTION_TRIGGER_KEYS[mode] && !triggerKey) {
      selectionUi.host.hidden = true;
      selectionUi.host.style.display = "none";
      return;
    }

    selectionUi.host.hidden = false;
    selectionUi.host.style.removeProperty("display");
    if (mode === "button") {
      selectionUi.iconTrigger.hidden = false;
      positionSelectionUi(rect, 42, 42, { preferAbove: true });
      return;
    }
    if (mode === "dot") {
      selectionUi.dotTrigger.hidden = false;
      positionSelectionUi(rect, 20, 20, { preferAbove: true });
      return;
    }
    void translateSelection(selectionUi);
  }

  async function translateSelection(ui, targetLanguage = ui.targetLanguage || settings.targetLanguage) {
    if (!ui.selectedText) return;
    ui.host.hidden = false;
    ui.host.style.removeProperty("display");
    syncSelectionTargetLanguage(ui, targetLanguage);
    closeSelectionLanguageMenu(ui);
    ui.surface.dataset.view = "card";
    ui.iconTrigger.hidden = true;
    ui.dotTrigger.hidden = true;
    ui.toolbar.hidden = true;
    ui.card.hidden = false;
    ui.copy.disabled = false;
    ui.copyLabel.textContent = t("common.copy");
    ui.translatedText = "";
    ui.body.className = "translation loading";
    ui.body.textContent = t("content.selection.translating", { language: I18n.languageLabel(ui.targetLanguage) });
    updateSelectionFooter(ui);
    positionSelectionCard(ui);
    const requestId = ++ui.requestId;

    try {
      const id = `selection_${Core.stableHash(`${ui.targetLanguage}_${ui.selectedText}`)}`;
      const response = await requestTranslation(
        [{ id, text: ui.selectedText }],
        {
          targetLanguage: ui.targetLanguage,
          translationChoice: resolveScopedTranslationChoice(settings.selectionTranslationService),
        },
      );
      if (requestId !== ui.requestId) return;
      const translated = response.translations?.[0]?.translation;
      if (!translated) throw new Error(t("content.error.noTranslation"));
      ui.translatedText = translated;
      ui.body.className = "translation";
      ui.body.textContent = translated;
      updateSelectionFooter(ui);
      clampSelectionSurface(ui);
    } catch (error) {
      if (requestId !== ui.requestId) return;
      ui.body.className = "translation error";
      ui.body.textContent = humanizeError(error);
      updateSelectionFooter(ui);
      clampSelectionSurface(ui);
    }
  }

  function positionSelectionUi(rect, width, height, { preferAbove = false } = {}) {
    if (!rect) return;
    const gap = 9;
    const safeWidth = Math.min(width, window.innerWidth - 24);
    const left = Math.min(
      window.innerWidth - safeWidth - 12,
      Math.max(12, rect.left + rect.width / 2 - safeWidth / 2),
    );
    const belowTop = rect.bottom + gap;
    const aboveTop = rect.top - height - gap;
    const fitsBelow = belowTop + height <= window.innerHeight - 12;
    const fitsAbove = aboveTop >= 12;
    const top = preferAbove && fitsAbove
      ? aboveTop
      : fitsBelow
        ? belowTop
        : fitsAbove
          ? aboveTop
          : 12;
    selectionUi.surface.style.left = `${left}px`;
    selectionUi.surface.style.top = `${top}px`;
  }

  function hideSelectionUi(ui) {
    ui.requestId += 1;
    ui.cardDrag = null;
    ui.cardResize = null;
    delete ui.card.dataset.dragging;
    delete ui.card.dataset.resizing;
    closeSelectionLanguageMenu(ui);
    setSelectionPinned(ui, false);
    ui.host.hidden = true;
    ui.host.style.display = "none";
    ui.selectedText = "";
    ui.translatedText = "";
    ui.anchorRect = null;
    updateSelectionFooter(ui);
  }

  function dismissSelectionUi(ui) {
    ui.dismissedSelection = captureSelectionSnapshot();
    hideSelectionUi(ui);
  }

  function humanizeError(error) {
    const code = error?.code;
    const normalizedCode = code === "BING_TOKEN_ERROR" ? "BING_TRANSLATE_ERROR" : code;
    if (normalizedCode === "AI_PROVIDER_ERROR" && error?.message) {
      return String(error.message).slice(0, 160);
    }
    const key = `error.${normalizedCode || "UNKNOWN"}`;
    const localized = t(key);
    if (localized !== key) return localized;
    return I18n.getLocale() === "zh-CN"
      ? String(error?.message || t("error.UNKNOWN")).slice(0, 80)
      : t("error.UNKNOWN");
  }
})();
