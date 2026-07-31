const I18n = globalThis.LightTranslateI18n;
const t = (key, variables) => I18n.t(key, variables);
const ProviderBranding = globalThis.LightTranslateProviderBranding;
const IS_FLOATING_HOME = new URLSearchParams(window.location.search).get("surface") === "floating-ball";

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
  translationOnly: false,
  selectionEnabled: true,
  selectionMode: "button",
  hoverTranslateEnabled: false,
  hoverTranslateTrigger: "ctrl",
  floatingBallEnabled: true,
  floatingBallCompact: false,
  floatingBallDisabledHosts: {},
  floatingBallClickAction: "toggle",
  floatingBallSide: "right",
  floatingBallTransparency: 30,
  contextAwareTranslation: false,
  autoTranslate: false,
  autoTranslateHosts: {},
  autoTranslateLanguages: {},
};

const SERVICE_LABELS = {
  ai: "service.ai",
  google: "service.google",
  bing: "service.bing",
};

const NATIVE_LANGUAGE_NAMES = {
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
};

const LANGUAGE_SEARCH_ALIASES = {
  auto: "自动检测 自动识别 detect automatically auto",
  "zh-Hans": "简体中文 中文 汉语 chinese simplified",
  "zh-Hant": "繁体中文 繁體中文 台湾 香港 chinese traditional",
  en: "英语 英文 english",
  ja: "日语 日文 japanese 日本語",
  ko: "韩语 韩文 korean 한국어",
  es: "西班牙语 spanish español",
  fr: "法语 french français",
  de: "德语 german deutsch",
  pt: "葡萄牙语 portuguese português",
  ru: "俄语 russian русский",
  ar: "阿拉伯语 arabic العربية",
};
const NON_CHAT_MODEL_MARKER = /(?:^|[\/_.:\-\s])(?:tts|text-to-speech|speech(?:-to-text)?|voice|audio|asr|stt|transcrib[a-z]*|whisper|embed[a-z]*|moderation|rerank[a-z]*|ocr|image(?:gen|generation)?|dall-?e|flux|stable-diffusion|sdxl|midjourney|video|sora|veo|realtime|live|guard|shield|safety|safeguard|classif[a-z]*|babbage|davinci|computer-use)(?=$|[\/_.:\-\s])/i;
const SERVICE_PICKER_GAP = 4;
const SERVICE_PICKER_VIEWPORT_MARGIN = 8;
const SERVICE_PICKER_MAX_HEIGHT = 320;
const LEGACY_AI_EXPERT_IDS = Object.freeze({
  technical: "tech",
  academic: "paper",
  business: "financial",
  literary: "fiction",
});
const KNOWN_AI_EXPERT_IDS = new Set([
  "general",
  "smart",
  "paraphrase",
  "paragraph-summarizer-expert",
  "plain-english",
  "subliminal_lingo",
  "bilingual-mix",
  "wyw",
  "wordByWord",
  "classicalToModern",
  "dbh",
  "steam",
  "chess",
  "VocabularyAssistant",
  "web3",
  "twitter",
  "tech",
  "reddit",
  "paper",
  "news",
  "music",
  "medical",
  "legal",
  "github",
  "game",
  "ecommerce",
  "financial",
  "fiction",
  "ao3",
  "ebook",
  "design",
]);

const elements = {
  homeShell: document.querySelector("#home-shell"),
  sourceLanguage: document.querySelector("#source-language"),
  sourceLanguagePicker: document.querySelector("#source-language-picker"),
  sourceLanguageTrigger: document.querySelector("#source-language-trigger"),
  sourceLanguageValue: document.querySelector("#source-language-value"),
  sourceLanguageMenu: document.querySelector("#source-language-menu"),
  sourceLanguageSearch: document.querySelector("#source-language-search"),
  sourceLanguageOptions: document.querySelector("#source-language-options"),
  sourceLanguageEmpty: document.querySelector("#source-language-empty"),
  targetLanguage: document.querySelector("#target-language"),
  targetLanguagePicker: document.querySelector("#target-language-picker"),
  targetLanguageTrigger: document.querySelector("#target-language-trigger"),
  targetLanguageValue: document.querySelector("#target-language-value"),
  targetLanguageMenu: document.querySelector("#target-language-menu"),
  targetLanguageSearch: document.querySelector("#target-language-search"),
  targetLanguageOptions: document.querySelector("#target-language-options"),
  targetLanguageEmpty: document.querySelector("#target-language-empty"),
  engineCard: document.querySelector("#engine-card"),
  translationServicePicker: document.querySelector("#translation-service-picker"),
  translationServiceTrigger: document.querySelector("#translation-service-trigger"),
  translationServiceLabel: document.querySelector("#translation-service-label"),
  translationServiceIcon: document.querySelector("#translation-service-icon"),
  translationServiceValue: document.querySelector("#translation-service-value"),
  translationServiceMenu: document.querySelector("#translation-service-menu"),
  translationService: document.querySelector("#translation-service"),
  translationModeAi: document.querySelector("#translation-mode-ai"),
  translationModeDirect: document.querySelector("#translation-mode-direct"),
  aiSetupShortcut: document.querySelector("#ai-setup-shortcut"),
  aiOptionsSetting: document.querySelector("#ai-options-setting"),
  aiOptionsTrigger: document.querySelector("#ai-options-trigger"),
  aiOptionsPopover: document.querySelector("#ai-options-popover"),
  aiOptionsSummary: document.querySelector("#ai-options-summary"),
  aiExpertOptions: document.querySelector("#ai-expert-options"),
  aiExpertSearch: document.querySelector("#ai-expert-search"),
  aiExpertEmpty: document.querySelector("#ai-expert-empty"),
  aiExpertField: document.querySelector("#ai-expert-field"),
  aiExpert: document.querySelector("#ai-expert"),
  contextAwareField: document.querySelector("#context-aware-field"),
  contextAware: document.querySelector("#context-aware"),
  contextAwareLabel: document.querySelector("#context-aware-label"),
  bilingualDisplay: document.querySelector("#bilingual-display"),
  bilingualState: document.querySelector("#bilingual-state"),
  displayModeTooltipTitle: document.querySelector("#display-mode-tooltip-title"),
  displayModeTooltipHint: document.querySelector("#display-mode-tooltip-hint"),
  translatePage: document.querySelector("#translate-page"),
  primaryLabel: document.querySelector("#primary-label"),
  pageTranslationError: document.querySelector("#page-translation-error"),
  siteRuleControl: document.querySelector("#site-rule-control"),
  siteRuleTrigger: document.querySelector("#site-rule-trigger"),
  siteRuleValue: document.querySelector("#site-rule-value"),
  siteRuleMenu: document.querySelector("#site-rule-menu"),
  siteRuleOptions: [...document.querySelectorAll("[data-site-rule-value]")],
  siteAutoMode: document.querySelector("#site-auto-mode"),
  openAutoQuickSheet: document.querySelector("#open-auto-quick-sheet"),
  autoQuickSummary: document.querySelector("#auto-quick-summary"),
  autoQuickLayer: document.querySelector("#auto-quick-layer"),
  autoQuickBackdrop: document.querySelector("#auto-quick-backdrop"),
  autoQuickSheet: document.querySelector("#auto-quick-sheet"),
  closeAutoQuickSheet: document.querySelector("#close-auto-quick-sheet"),
  hoverTranslateEnabled: document.querySelector("#hover-translate-enabled"),
  hoverTranslateTrigger: document.querySelector("#hover-translate-trigger"),
  hoverTriggerField: document.querySelector("#hover-trigger-field"),
  selectionEnabled: document.querySelector("#selection-enabled"),
  selectionMode: document.querySelector("#selection-mode"),
  selectionModeField: document.querySelector("#selection-mode-field"),
  languageAutoField: document.querySelector("#language-auto-field"),
  languageAutoTranslate: document.querySelector("#language-auto-translate"),
  languageAutoLabel: document.querySelector("#language-auto-label"),
  languageAutoSummary: document.querySelector("#language-auto-summary"),
  resetAutoQuick: document.querySelector("#reset-auto-quick"),
  resetAutoQuickConfirmation: document.querySelector("#reset-auto-quick-confirmation"),
  cancelResetAutoQuick: document.querySelector("#cancel-reset-auto-quick"),
  confirmResetAutoQuick: document.querySelector("#confirm-reset-auto-quick"),
  liveRegion: document.querySelector("#popup-live-region"),
  popupToast: document.querySelector("#popup-toast"),
  openSettings: document.querySelector("#open-settings"),
  reloadPrompt: document.querySelector("#reload-prompt"),
  reloadPromptClose: document.querySelector("#reload-prompt-close"),
  reloadPromptCancel: document.querySelector("#reload-prompt-cancel"),
  reloadPromptConfirm: document.querySelector("#reload-prompt-confirm"),
};

let activeTab = null;
let currentPageLanguage = "";
let currentPagePhase = "idle";
let pageStatusReady = false;
let pageReloadRequired = false;
let currentSettings = { ...DEFAULT_SETTINGS };
let persistedTranslationChoice = {
  translationService: DEFAULT_SETTINGS.translationService,
  aiProvider: DEFAULT_SETTINGS.aiProvider,
  aiModel: DEFAULT_SETTINGS.aiModel,
};
let aiCatalog = [];
let allAiExpertCatalog = [];
let aiExpertCatalog = [];
let aiExpertCatalogLoaded = false;
let aiProviderModelCatalogs = {};
let configuredAiProviders = new Set();
const languagePickers = [];
let servicePicker = null;
let lastDirectService = "google";
let platformOs = "";
let siteRuleActiveIndex = 0;
let homeScrollTop = 0;
let resetConfirmationOpen = false;
let resetSaving = false;
let sheetCloseTimer = 0;
let toastTimer = 0;
let aiSettingsOpening = false;
const saveVersions = new Map();
let storageSaveQueue = Promise.resolve();

setupFloatingHomeBridge();
initialize().catch(() => showToast(t("popup.reload"), { tone: "error" }));

function setupFloatingHomeBridge() {
  if (!IS_FLOATING_HOME) return;
  document.documentElement.dataset.surface = "floating-ball";
  let scheduledFrame = 0;
  const reportSize = () => {
    window.cancelAnimationFrame(scheduledFrame);
    scheduledFrame = window.requestAnimationFrame(() => {
      const height = Math.max(1, Math.ceil(elements.homeShell.getBoundingClientRect().height));
      window.parent.postMessage({ type: "LIGHT_TRANSLATE_FLOATING_HOME_SIZE", height }, "*");
    });
  };
  new ResizeObserver(reportSize).observe(elements.homeShell);
  window.addEventListener("load", reportSize, { once: true });
  reportSize();
}

function closePopupSurface() {
  if (IS_FLOATING_HOME) {
    window.parent.postMessage({ type: "LIGHT_TRANSLATE_FLOATING_HOME_CLOSE" }, "*");
    return;
  }
  window.close();
}

async function initialize() {
  const [settings, localSettings, catalogResponse, platformInfo] = await Promise.all([
    chrome.storage.sync.get(DEFAULT_SETTINGS),
    chrome.storage.local.get({ aiProviderModelCatalogs: {}, aiProviderKeys: {} }),
    chrome.runtime.sendMessage({ type: "LIGHT_TRANSLATE_AI_CATALOG" }).catch(() => null),
    chrome.runtime.getPlatformInfo().catch(() => ({ os: "" })),
  ]);
  currentSettings = { ...DEFAULT_SETTINGS, ...settings };
  if (["google", "bing"].includes(currentSettings.translationService)) {
    lastDirectService = currentSettings.translationService;
  }
  aiCatalog = catalogResponse?.ok ? catalogResponse.data.providers || [] : [];
  allAiExpertCatalog = catalogResponse?.ok ? catalogResponse.data.experts || [] : [];
  aiExpertCatalogLoaded = allAiExpertCatalog.length > 0;
  const normalizedEnabledExperts = normalizeEnabledAiExperts(currentSettings.enabledAiExperts);
  const expertSettingsUpdate = {};
  if (
    aiExpertCatalogLoaded
    && !sameStringArray(normalizedEnabledExperts, currentSettings.enabledAiExperts)
  ) {
    currentSettings.enabledAiExperts = normalizedEnabledExperts;
    expertSettingsUpdate.enabledAiExperts = normalizedEnabledExperts;
  }
  aiProviderModelCatalogs = localSettings.aiProviderModelCatalogs || {};
  configuredAiProviders = new Set(Object.entries(localSettings.aiProviderKeys || {})
    .filter(([, apiKey]) => Boolean(String(apiKey || "").trim()))
    .map(([providerId]) => providerId));
  platformOs = platformInfo?.os || "";
  const fallbackModel = await ensureActiveAiSelection();
  persistedTranslationChoice = translationChoiceSnapshot(currentSettings);
  I18n.setLocale(settings.uiLanguage);
  I18n.applyDocument(document);
  renderPlatformLabels();
  renderAiExpertCatalog();
  elements.sourceLanguage.value = settings.sourceLanguage;
  elements.targetLanguage.value = settings.targetLanguage;
  initializeLanguagePickers();
  renderTranslationServiceOptions();
  initializeServicePicker();
  const normalizedExpert = normalizeAiExpertId(settings.aiExpert);
  currentSettings.aiExpert = normalizedExpert;
  elements.aiExpert.value = normalizedExpert;
  if (normalizedExpert !== settings.aiExpert) {
    expertSettingsUpdate.aiExpert = normalizedExpert;
  }
  if (Object.keys(expertSettingsUpdate).length) {
    void chrome.storage.sync.set(expertSettingsUpdate).catch(() => {});
  }
  elements.contextAware.checked = settings.contextAwareTranslation === true;
  initializeAiOptions();
  elements.selectionEnabled.checked = settings.selectionEnabled === true;
  elements.selectionMode.value = settings.selectionMode;
  elements.hoverTranslateEnabled.checked = settings.hoverTranslateEnabled === true;
  elements.hoverTranslateTrigger.value = settings.hoverTranslateTrigger;
  renderDisplayMode(settings.translationOnly);
  syncAiAvailability();

  [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!isTranslatableTab(activeTab)) pageStatusReady = true;
  renderSiteRule(settings.autoTranslateHosts);
  syncLanguageAutoTranslate();
  syncSheetDependentControls();
  renderAutoQuickSummary();
  bindEvents();
  bindStorageSynchronization();
  if (fallbackModel) showToast(t("popup.model.fallback", { model: fallbackModel }));
  await refreshPageStatus();
}

function bindEvents() {
  elements.sourceLanguage.addEventListener("change", () => updateSelectSetting(
    "sourceLanguage",
    elements.sourceLanguage,
    () => {
      syncLanguageAutoTranslate();
      renderAutoQuickSummary();
    },
  ));
  elements.targetLanguage.addEventListener("change", () => updateSelectSetting(
    "targetLanguage",
    elements.targetLanguage,
    syncLanguageAutoTranslate,
  ));
  elements.translationService.addEventListener("change", async () => {
    await saveTranslationChoice();
    syncAiAvailability();
  });
  elements.translationModeAi.addEventListener("click", () => selectTranslationMode("ai"));
  elements.translationModeDirect.addEventListener("click", () => selectTranslationMode("direct"));
  elements.translationModeAi.addEventListener("keydown", handleTranslationModeKeydown);
  elements.translationModeDirect.addEventListener("keydown", handleTranslationModeKeydown);
  elements.aiSetupShortcut.addEventListener("click", () => {
    void guideToAiProviderSettings(currentSettings.aiProvider, "popup.model.setupRequired");
  });
  elements.aiExpert.addEventListener("change", async () => {
    await updateSelectSetting("aiExpert", elements.aiExpert, renderAiOptions);
  });
  elements.contextAware.addEventListener("change", async () => {
    await updateBooleanSetting("contextAwareTranslation", elements.contextAware, renderAiOptions);
  });
  elements.bilingualDisplay.addEventListener("click", toggleBilingualDisplay);
  elements.hoverTranslateEnabled.addEventListener("change", () => updateBooleanSetting(
    "hoverTranslateEnabled",
    elements.hoverTranslateEnabled,
    () => {
      syncSheetDependentControls();
      renderAutoQuickSummary();
    },
  ));
  elements.hoverTranslateTrigger.addEventListener("change", updateHoverTranslateTrigger);
  elements.selectionEnabled.addEventListener("change", () => updateBooleanSetting(
    "selectionEnabled",
    elements.selectionEnabled,
    () => {
      syncSheetDependentControls();
      renderAutoQuickSummary();
    },
  ));
  elements.selectionMode.addEventListener("change", () => updateSelectSetting(
    "selectionMode",
    elements.selectionMode,
    syncSheetDependentControls,
  ));
  elements.translatePage.addEventListener("click", toggleCurrentPage);
  elements.siteRuleTrigger.addEventListener("click", toggleSiteRuleMenu);
  elements.siteRuleMenu.addEventListener("keydown", handleSiteRuleKeydown);
  for (const option of elements.siteRuleOptions) {
    option.addEventListener("click", () => updateSiteRule(option.dataset.siteRuleValue));
    option.addEventListener("mousemove", () => setSiteRuleActiveOption(
      elements.siteRuleOptions.indexOf(option),
    ));
  }
  elements.languageAutoTranslate.addEventListener("change", updateCurrentLanguageAutoTranslate);
  elements.openAutoQuickSheet.addEventListener("click", openAutoQuickSheet);
  elements.closeAutoQuickSheet.addEventListener("click", () => closeAutoQuickSheet());
  elements.autoQuickBackdrop.addEventListener("click", () => closeAutoQuickSheet());
  elements.resetAutoQuick.addEventListener("click", openResetConfirmation);
  elements.cancelResetAutoQuick.addEventListener("click", () => closeResetConfirmation(true));
  elements.confirmResetAutoQuick.addEventListener("click", resetAutoQuickSettings);
  elements.openSettings.addEventListener("click", openSettingsPage);
  elements.reloadPromptClose.addEventListener("click", hideReloadPrompt);
  elements.reloadPromptCancel.addEventListener("click", hideReloadPrompt);
  elements.reloadPromptConfirm.addEventListener("click", reloadCurrentPage);
  elements.reloadPrompt.addEventListener("click", (event) => {
    if (event.target === elements.reloadPrompt) hideReloadPrompt();
  });
  chrome.runtime.onMessage.addListener(handlePageStatusMessage);
  document.addEventListener("click", (event) => {
    if (!elements.siteRuleControl.contains(event.target)) closeSiteRuleMenu();
  });
  document.addEventListener("keydown", handleGlobalKeydown);
}

function bindStorageSynchronization() {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (
      areaName !== "sync"
      || (!changes.enabledAiExperts && !changes.aiExpert)
    ) return;

    if (changes.enabledAiExperts) {
      currentSettings.enabledAiExperts = changes.enabledAiExperts.newValue === undefined
        ? DEFAULT_SETTINGS.enabledAiExperts
        : changes.enabledAiExperts.newValue;
    }
    if (changes.aiExpert) {
      currentSettings.aiExpert = changes.aiExpert.newValue === undefined
        ? DEFAULT_SETTINGS.aiExpert
        : changes.aiExpert.newValue;
    }

    const repair = {};
    if (aiExpertCatalogLoaded) {
      const normalizedEnabled = normalizeEnabledAiExperts(currentSettings.enabledAiExperts);
      if (!sameStringArray(normalizedEnabled, currentSettings.enabledAiExperts)) {
        currentSettings.enabledAiExperts = normalizedEnabled;
        repair.enabledAiExperts = normalizedEnabled;
      }
    }
    renderAiExpertCatalog();
    const normalizedExpert = normalizeAiExpertId(currentSettings.aiExpert);
    if (normalizedExpert !== currentSettings.aiExpert) repair.aiExpert = normalizedExpert;
    currentSettings.aiExpert = normalizedExpert;
    elements.aiExpert.value = normalizedExpert;
    renderAiOptions();
    syncAiAvailability();
    if (Object.keys(repair).length) {
      void chrome.storage.sync.set(repair).catch(() => {});
    }
  });
}

function handlePageStatusMessage(message, sender) {
  if (
    message?.type !== "LIGHT_TRANSLATE_STATUS_CHANGED"
    || sender.tab?.id !== activeTab?.id
  ) return false;
  setCurrentPageLanguage(message.status?.pageLanguage);
  syncLanguageAutoTranslate();
  renderAutoQuickSummary();
  return false;
}

function initializeLanguagePickers() {
  const configs = [
    {
      control: "source-language-picker",
      isSource: true,
      select: elements.sourceLanguage,
      trigger: "source-language-trigger",
      value: "source-language-value",
      menu: "source-language-menu",
      search: "source-language-search",
      options: "source-language-options",
      empty: "source-language-empty",
    },
    {
      control: "target-language-picker",
      select: elements.targetLanguage,
      trigger: "target-language-trigger",
      value: "target-language-value",
      menu: "target-language-menu",
      search: "target-language-search",
      options: "target-language-options",
      empty: "target-language-empty",
    },
  ];

  for (const config of configs) {
    const picker = {
      ...config,
      control: document.querySelector(`#${config.control}`),
      trigger: document.querySelector(`#${config.trigger}`),
      value: document.querySelector(`#${config.value}`),
      menu: document.querySelector(`#${config.menu}`),
      search: document.querySelector(`#${config.search}`),
      options: document.querySelector(`#${config.options}`),
      empty: document.querySelector(`#${config.empty}`),
      optionButtons: [],
    };

    picker.optionButtons = [...picker.select.options].map((option) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "language-option";
      button.dataset.value = option.value;
      button.dataset.search = normalizeLanguageSearch([
        option.value,
        option.textContent,
        languageDisplayName(option.value),
        LANGUAGE_SEARCH_ALIASES[option.value] || "",
      ].join(" "));
      button.setAttribute("role", "option");
      button.textContent = languageDisplayName(option.value);
      button.addEventListener("click", () => selectLanguageOption(picker, option.value));
      return button;
    });
    picker.options.replaceChildren(...picker.optionButtons);
    picker.trigger.addEventListener("click", () => toggleLanguagePicker(picker));
    picker.search.addEventListener("input", () => filterLanguagePicker(picker));
    picker.search.addEventListener("keydown", (event) => handleLanguageSearchKeydown(event, picker));
    picker.select.addEventListener("change", () => renderLanguagePicker(picker));
    languagePickers.push(picker);
    renderLanguagePicker(picker);
  }

  document.addEventListener("click", (event) => {
    for (const picker of languagePickers) {
      if (!picker.control.contains(event.target)) closeLanguagePicker(picker);
    }
  });
}

function initializeServicePicker() {
  servicePicker = {
    control: elements.translationServicePicker,
    trigger: elements.translationServiceTrigger,
    value: elements.translationServiceValue,
    menu: elements.translationServiceMenu,
    select: elements.translationService,
    optionButtons: [],
  };
  const menuItems = [...servicePicker.select.children].map((item) => {
    if (item instanceof HTMLOptGroupElement) {
      const group = document.createElement("div");
      group.className = "engine-picker-group";
      group.dataset.serviceMode = item.label === t("service.ai")
        ? "ai"
        : "direct";
      group.setAttribute("role", "group");
      group.setAttribute("aria-label", item.label);
      const label = document.createElement("span");
      label.className = "engine-picker-group-label";
      label.setAttribute("aria-hidden", "true");
      label.textContent = item.label;
      const buttons = [...item.children].map(createServicePickerButton);
      group.append(label, ...buttons);
      return group;
    }
    return createServicePickerButton(item);
  });
  servicePicker.menu.replaceChildren(...menuItems);
  servicePicker.trigger.addEventListener("click", toggleServicePicker);
  servicePicker.select.addEventListener("change", renderServicePicker);
  window.addEventListener("resize", positionServicePickerMenu);
  elements.homeShell.addEventListener("scroll", positionServicePickerMenu, { passive: true });
  document.addEventListener("click", (event) => {
    if (!servicePicker.control.contains(event.target)) closeServicePicker();
  });
  renderServicePicker();
}

function initializeAiOptions() {
  elements.aiOptionsTrigger.addEventListener("click", toggleAiOptions);
  elements.aiExpertSearch.addEventListener("input", filterAiExpertOptions);
  elements.aiExpertSearch.addEventListener("keydown", handleAiExpertSearchKeydown);
  document.addEventListener("click", (event) => {
    if (!elements.aiOptionsSetting.contains(event.target)) closeAiOptions();
  });
  renderAiOptions();
}

function fallbackAiExperts() {
  const fallbackExperts = [
    { id: "general", name: t("expert.general"), nameEn: t("expert.general") },
    { id: "tech", name: t("expert.technical"), nameEn: t("expert.technical") },
    { id: "paper", name: t("expert.academic"), nameEn: t("expert.academic") },
    { id: "financial", name: t("expert.business"), nameEn: t("expert.business") },
    { id: "fiction", name: t("expert.literary"), nameEn: t("expert.literary") },
  ];
  const requested = String(currentSettings.aiExpert || "general");
  const canonical = LEGACY_AI_EXPERT_IDS[requested] || requested;
  const preserved = KNOWN_AI_EXPERT_IDS.has(canonical)
    && !fallbackExperts.some((expert) => expert.id === canonical)
    ? [{ id: canonical, name: canonical, nameEn: canonical }]
    : [];
  return [...fallbackExperts, ...preserved];
}

function getAllAiExpertCatalog() {
  return aiExpertCatalogLoaded
    ? allAiExpertCatalog.filter((expert) => expert?.id)
    : fallbackAiExperts();
}

function renderAiExpertCatalog() {
  const fullCatalog = getAllAiExpertCatalog();
  const enabledExperts = normalizeEnabledAiExperts(currentSettings.enabledAiExperts);
  const enabledIds = new Set(enabledExperts.length
    ? enabledExperts
    : fullCatalog.map((expert) => expert.id));
  aiExpertCatalog = fullCatalog.filter((expert) => enabledIds.has(expert.id));
  if (!aiExpertCatalog.length && fullCatalog.length) aiExpertCatalog = [fullCatalog[0]];

  const options = aiExpertCatalog.map((expert) => {
    const option = document.createElement("option");
    option.value = expert.id;
    option.textContent = aiExpertName(expert);
    return option;
  });
  elements.aiExpert.replaceChildren(...options);

  const buttons = aiExpertCatalog.map((expert, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.id = `ai-expert-option-${index}`;
    button.dataset.expertValue = expert.id;
    button.dataset.search = normalizeLanguageSearch([
      expert.id,
      expert.name,
      expert.nameEn,
      expert.author,
      expert.description,
      expert.descriptionEn,
      ...(Array.isArray(expert.searchAliases) ? expert.searchAliases : []),
    ].filter(Boolean).join(" "));
    button.setAttribute("role", "option");
    button.tabIndex = -1;
    button.textContent = aiExpertName(expert);
    button.title = aiExpertDescription(expert) || button.textContent;
    button.addEventListener("click", () => selectAiExpert(expert.id));
    button.addEventListener("keydown", handleAiExpertOptionKeydown);
    button.addEventListener("focus", () => syncAiExpertOptionFocus(button));
    return button;
  });
  elements.aiExpertOptions.replaceChildren(...buttons);
  filterAiExpertOptions();
}

function aiExpertName(expertOrId) {
  const expert = typeof expertOrId === "string"
    ? aiExpertCatalog.find((item) => item.id === expertOrId)
    : expertOrId;
  if (!expert) return t("expert.general");
  const localizedName = I18n.getLocale() === "en" ? expert.nameEn : expert.name;
  return localizedName || expert.name || expert.nameEn || expert.id;
}

function aiExpertDescription(expertOrId) {
  const expert = typeof expertOrId === "string"
    ? aiExpertCatalog.find((item) => item.id === expertOrId)
    : expertOrId;
  if (!expert) return "";
  const localizedDescription = I18n.getLocale() === "en"
    ? expert.descriptionEn
    : expert.description;
  return localizedDescription || expert.description || expert.descriptionEn || "";
}

function normalizeAiExpertId(value) {
  const requested = String(value || "general");
  const canonical = LEGACY_AI_EXPERT_IDS[requested] || requested;
  if (aiExpertCatalog.some((expert) => expert.id === canonical)) return canonical;
  if (
    !aiExpertCatalogLoaded
    && KNOWN_AI_EXPERT_IDS.has(canonical)
    && (!Array.isArray(currentSettings.enabledAiExperts) || currentSettings.enabledAiExperts.length === 0)
  ) {
    return canonical;
  }
  return aiExpertCatalog.some((expert) => expert.id === "general")
    ? "general"
    : aiExpertCatalog[0]?.id || "general";
}

function normalizeEnabledAiExperts(value) {
  if (!Array.isArray(value) || value.length === 0) return [];
  const requested = new Set(value.map((id) => {
    const stringId = String(id || "");
    return LEGACY_AI_EXPERT_IDS[stringId] || stringId;
  }));
  const fullCatalog = getAllAiExpertCatalog();
  const ordered = aiExpertCatalogLoaded
    ? fullCatalog.map((expert) => expert.id).filter((id) => requested.has(id))
    : [...requested].filter((id) => KNOWN_AI_EXPERT_IDS.has(id));
  if (ordered.length) return ordered;
  return [fullCatalog.find((expert) => expert.id === "general")?.id || fullCatalog[0]?.id || "general"];
}

function sameStringArray(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
  return left.every((value, index) => value === right[index]);
}

function selectAiExpert(value) {
  elements.aiExpert.value = normalizeAiExpertId(value);
  elements.aiExpert.dispatchEvent(new Event("change", { bubbles: true }));
  elements.aiExpertSearch.value = "";
  filterAiExpertOptions();
}

function filterAiExpertOptions() {
  const query = normalizeLanguageSearch(elements.aiExpertSearch.value);
  let visibleCount = 0;
  for (const button of elements.aiExpertOptions.querySelectorAll("[data-expert-value]")) {
    button.hidden = Boolean(query) && !button.dataset.search.includes(query);
    if (!button.hidden) visibleCount += 1;
  }
  elements.aiExpertOptions.hidden = visibleCount === 0;
  elements.aiExpertEmpty.hidden = visibleCount !== 0;
  syncAiExpertOptionFocus();
}

function visibleAiExpertButtons() {
  return [...elements.aiExpertOptions.querySelectorAll("[data-expert-value]")]
    .filter((button) => !button.hidden);
}

function syncAiExpertOptionFocus(preferredButton = null) {
  const visibleButtons = visibleAiExpertButtons();
  const selectedButton = visibleButtons.find(
    (button) => button.dataset.expertValue === elements.aiExpert.value,
  );
  const activeButton = visibleButtons.includes(preferredButton)
    ? preferredButton
    : selectedButton || visibleButtons[0] || null;
  for (const button of elements.aiExpertOptions.querySelectorAll("[data-expert-value]")) {
    button.tabIndex = button === activeButton ? 0 : -1;
  }
  if (activeButton) {
    elements.aiExpertSearch.setAttribute("aria-activedescendant", activeButton.id);
  } else {
    elements.aiExpertSearch.removeAttribute("aria-activedescendant");
  }
}

function scrollSelectedAiExpertIntoView() {
  const selected = elements.aiExpertOptions.querySelector('[aria-selected="true"]');
  if (!selected) return;
  const optionTop = selected.offsetTop;
  const optionBottom = optionTop + selected.offsetHeight;
  if (optionTop < elements.aiExpertOptions.scrollTop) {
    elements.aiExpertOptions.scrollTop = optionTop;
  } else if (optionBottom > elements.aiExpertOptions.scrollTop + elements.aiExpertOptions.clientHeight) {
    elements.aiExpertOptions.scrollTop = optionBottom - elements.aiExpertOptions.clientHeight;
  }
}

function handleAiExpertSearchKeydown(event) {
  if (event.key === "Escape") {
    event.preventDefault();
    closeAiOptions(true);
    return;
  }
  if (!["ArrowDown", "ArrowUp", "Enter"].includes(event.key)) return;
  const visibleButtons = visibleAiExpertButtons();
  if (!visibleButtons.length) return;
  if (event.key === "Enter") {
    if (visibleButtons.length !== 1) return;
    event.preventDefault();
    selectAiExpert(visibleButtons[0].dataset.expertValue);
    return;
  }
  event.preventDefault();
  const tabStop = visibleButtons.find((button) => button.tabIndex === 0);
  const nextButton = tabStop || (event.key === "ArrowUp"
    ? visibleButtons[visibleButtons.length - 1]
    : visibleButtons[0]);
  syncAiExpertOptionFocus(nextButton);
  nextButton.focus();
}

function handleAiExpertOptionKeydown(event) {
  if (event.key === "Escape") {
    event.preventDefault();
    closeAiOptions(true);
    return;
  }
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
  const visibleButtons = visibleAiExpertButtons();
  const currentIndex = visibleButtons.indexOf(event.currentTarget);
  if (currentIndex < 0) return;
  event.preventDefault();
  const nextIndex = event.key === "Home"
    ? 0
    : event.key === "End"
      ? visibleButtons.length - 1
      : (currentIndex + (event.key === "ArrowDown" ? 1 : -1) + visibleButtons.length)
        % visibleButtons.length;
  syncAiExpertOptionFocus(visibleButtons[nextIndex]);
  visibleButtons[nextIndex].focus();
}

function createServicePickerButton(option) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "engine-picker-option";
  button.dataset.value = option.value;
  button.dataset.serviceMode = option.value.startsWith("ai:") ? "ai" : "direct";
  button.disabled = option.disabled;
  button.setAttribute("role", "option");
  const label = document.createElement("span");
  label.className = "engine-picker-option-copy";
  label.textContent = serviceOptionLabel(option);
  const iconPath = serviceChoiceIconPath(option.value);
  if (iconPath) {
    const icon = createDecorativeIcon(iconPath, "engine-picker-brand-icon");
    button.append(icon, label);
  } else {
    button.append(label);
  }
  button.title = label.textContent;
  button.setAttribute("aria-label", label.textContent);
  button.addEventListener("click", () => selectServiceOption(option.value));
  servicePicker.optionButtons.push(button);
  return button;
}

function renderTranslationServiceOptions() {
  const enabledModels = getEnabledAiModels();
  const fragment = document.createDocumentFragment();
  const aiGroup = document.createElement("optgroup");
  aiGroup.label = t("service.ai");
  if (enabledModels.length) {
    aiGroup.append(...enabledModels.map(({ provider, model }) => {
      const option = document.createElement("option");
      option.value = encodeAiChoice(provider.id, model.id);
      option.textContent = `${provider.label} · ${model.name || model.id}`;
      return option;
    }));
  } else {
    const option = document.createElement("option");
    option.value = "ai-unavailable";
    option.textContent = t("settings.service.noAiModels");
    option.disabled = true;
    aiGroup.append(option);
  }
  fragment.append(aiGroup);
  const directGroup = document.createElement("optgroup");
  directGroup.label = t("common.browserDirect");
  for (const service of ["google", "bing"]) {
    const option = document.createElement("option");
    option.value = service;
    option.textContent = t(SERVICE_LABELS[service]);
    directGroup.append(option);
  }
  fragment.append(directGroup);
  elements.translationService.replaceChildren(fragment);
  elements.translationService.value = getCurrentTranslationChoice(enabledModels);
  renderAiSetupAvailability(enabledModels);
}

function renderAiSetupAvailability(enabledModels) {
  const setupRequired = enabledModels.length === 0;
  elements.aiSetupShortcut.hidden = !setupRequired;
  elements.translationModeAi.disabled = setupRequired
    && currentSettings.translationService !== "ai";
}

function getEnabledAiModels() {
  return aiCatalog.flatMap((provider) => {
    const stored = currentSettings.aiProviderSettings?.[provider.id];
    const isCurrent = provider.id === currentSettings.aiProvider;
    const enabled = typeof stored?.enabled === "boolean" ? stored.enabled : isCurrent;
    const enabledModelIds = Array.isArray(stored?.enabledModels)
      ? stored.enabledModels.map(String)
      : (isCurrent && currentSettings.aiModel ? [currentSettings.aiModel] : []);
    if (!enabled) return [];
    const source = Object.prototype.hasOwnProperty.call(aiProviderModelCatalogs, provider.id)
      ? aiProviderModelCatalogs[provider.id] || []
      : provider.models || [];
    const modelById = new Map(source
      .filter(isTranslationModel)
      .map((model) => [String(model.id), { id: String(model.id), name: String(model.name || model.id) }]));
    return enabledModelIds
      .filter((modelId) => modelById.has(modelId) && isTranslationModel(modelById.get(modelId)))
      .map((modelId) => ({
        provider,
        model: modelById.get(modelId),
      }));
  });
}

function isTranslationModel(model) {
  const id = String(model?.id || "");
  if (!id) return false;
  return !NON_CHAT_MODEL_MARKER.test(`${id} ${String(model?.name || id)}`);
}

function getCurrentTranslationChoice(enabledModels = getEnabledAiModels()) {
  if (["google", "bing"].includes(currentSettings.translationService)) return currentSettings.translationService;
  const active = enabledModels.find(({ provider, model }) => (
    provider.id === currentSettings.aiProvider && model.id === currentSettings.aiModel
  ));
  return active ? encodeAiChoice(active.provider.id, active.model.id) : "ai-unavailable";
}

function getPreferredAiChoice() {
  const enabledModels = getEnabledAiModels();
  const active = enabledModels.find(({ provider, model }) => (
    provider.id === currentSettings.aiProvider && model.id === currentSettings.aiModel
  ));
  const choice = active || enabledModels[0];
  return choice ? encodeAiChoice(choice.provider.id, choice.model.id) : "";
}

async function ensureActiveAiSelection() {
  if (currentSettings.translationService !== "ai") return "";
  const enabledModels = getEnabledAiModels();
  const active = enabledModels.some(({ provider, model }) => (
    provider.id === currentSettings.aiProvider && model.id === currentSettings.aiModel
  ));
  if (active || !enabledModels.length) return "";
  const previousProvider = currentSettings.aiProvider;
  const previousModel = currentSettings.aiModel;
  const fallback = enabledModels[0];
  currentSettings.aiProvider = fallback.provider.id;
  currentSettings.aiModel = fallback.model.id;
  try {
    await chrome.storage.sync.set({
      aiProvider: currentSettings.aiProvider,
      aiModel: currentSettings.aiModel,
    });
    return fallback.model.name || fallback.model.id;
  } catch {
    currentSettings.aiProvider = previousProvider;
    currentSettings.aiModel = previousModel;
    return "";
  }
}

function encodeAiChoice(provider, model) {
  return `ai:${encodeURIComponent(provider)}:${encodeURIComponent(model)}`;
}

function parseTranslationChoice(value) {
  if (["google", "bing"].includes(value)) return { service: value };
  const match = String(value || "").match(/^ai:([^:]+):(.+)$/);
  if (!match) return null;
  return { service: "ai", provider: decodeURIComponent(match[1]), model: decodeURIComponent(match[2]) };
}

function serviceOptionLabel(option) {
  return SERVICE_LABELS[option.value] ? t(SERVICE_LABELS[option.value]) : option.textContent;
}

function serviceChoiceIconPath(value) {
  const choice = parseTranslationChoice(value);
  if (choice?.service === "ai") return ProviderBranding?.iconPath(choice.provider) || "";
  return ["google", "bing"].includes(choice?.service)
    ? `../assets/service-${choice.service}.svg`
    : "";
}

function createDecorativeIcon(src, className) {
  const icon = document.createElement("img");
  icon.className = className;
  icon.src = src;
  icon.alt = "";
  icon.setAttribute("aria-hidden", "true");
  icon.addEventListener("error", () => {
    icon.hidden = true;
  }, { once: true });
  return icon;
}

function syncDecorativeIcon(icon, src) {
  if (!icon) return;
  if (!src) {
    icon.hidden = true;
    icon.removeAttribute("src");
    return;
  }
  icon.hidden = false;
  if (icon.getAttribute("src") !== src) icon.src = src;
}

function translationChoiceSnapshot(settings) {
  return {
    translationService: settings.translationService,
    aiProvider: settings.aiProvider,
    aiModel: settings.aiModel,
  };
}

async function saveTranslationChoice() {
  const choice = parseTranslationChoice(elements.translationService.value);
  if (!choice) return;
  const previousDirectService = lastDirectService;
  try {
    if (choice.service === "ai") {
      const next = {
        translationService: "ai",
        aiProvider: choice.provider,
        aiModel: choice.model,
      };
      Object.assign(currentSettings, next);
      renderServicePicker();
      await saveSettingsTransaction(next);
      persistedTranslationChoice = { ...next };
      return;
    }
    currentSettings.translationService = choice.service;
    lastDirectService = choice.service;
    renderServicePicker();
    await saveSettingsTransaction({ translationService: choice.service });
    persistedTranslationChoice = {
      ...persistedTranslationChoice,
      translationService: choice.service,
    };
  } catch (error) {
    if (error.isLatestSettingSave === false) return;
    Object.assign(currentSettings, persistedTranslationChoice);
    lastDirectService = ["google", "bing"].includes(persistedTranslationChoice.translationService)
      ? persistedTranslationChoice.translationService
      : previousDirectService;
    elements.translationService.value = ["google", "bing"].includes(persistedTranslationChoice.translationService)
      ? persistedTranslationChoice.translationService
      : encodeAiChoice(persistedTranslationChoice.aiProvider, persistedTranslationChoice.aiModel);
    renderServicePicker();
    showToast(t("popup.save.failed"), { tone: "error" });
  }
}

function selectTranslationMode(mode) {
  const nextValue = mode === "ai"
    ? getPreferredAiChoice()
    : (["google", "bing"].includes(lastDirectService) ? lastDirectService : "google");
  requestTranslationChoice(nextValue, { requestedMode: mode });
}

function handleTranslationModeKeydown(event) {
  if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
  event.preventDefault();
  const nextMode = ["ArrowLeft", "Home"].includes(event.key) ? "ai" : "direct";
  const nextButton = nextMode === "ai" ? elements.translationModeAi : elements.translationModeDirect;
  if (nextButton.disabled) return;
  selectTranslationMode(nextMode);
  nextButton.focus();
}

function toggleServicePicker() {
  if (!servicePicker.menu.hidden) {
    closeServicePicker();
    return;
  }
  closeAiOptions();
  closeSiteRuleMenu();
  for (const picker of languagePickers) closeLanguagePicker(picker);
  servicePicker.menu.hidden = false;
  servicePicker.trigger.setAttribute("aria-expanded", "true");
  positionServicePickerMenu();
  scrollSelectedServiceOptionIntoView();
}

function positionServicePickerMenu() {
  if (!servicePicker || servicePicker.menu.hidden) return;
  const triggerRect = servicePicker.trigger.getBoundingClientRect();
  const menu = servicePicker.menu;
  menu.style.left = `${triggerRect.left}px`;
  menu.style.width = `${triggerRect.width}px`;
  menu.style.maxHeight = `${SERVICE_PICKER_MAX_HEIGHT}px`;

  const desiredHeight = Math.min(menu.scrollHeight, SERVICE_PICKER_MAX_HEIGHT);
  const spaceBelow = Math.max(
    0,
    window.innerHeight - triggerRect.bottom - SERVICE_PICKER_GAP - SERVICE_PICKER_VIEWPORT_MARGIN,
  );
  const spaceAbove = Math.max(
    0,
    triggerRect.top - SERVICE_PICKER_GAP - SERVICE_PICKER_VIEWPORT_MARGIN,
  );
  const openAbove = spaceBelow < desiredHeight && spaceAbove > spaceBelow;
  const availableHeight = openAbove ? spaceAbove : spaceBelow;
  const menuHeight = Math.min(desiredHeight, availableHeight);

  menu.style.maxHeight = `${menuHeight}px`;
  menu.style.top = openAbove
    ? `${Math.max(SERVICE_PICKER_VIEWPORT_MARGIN, triggerRect.top - SERVICE_PICKER_GAP - menuHeight)}px`
    : `${triggerRect.bottom + SERVICE_PICKER_GAP}px`;
  menu.dataset.placement = openAbove ? "top" : "bottom";
}

function scrollSelectedServiceOptionIntoView() {
  const selected = servicePicker.optionButtons.find((button) => button.getAttribute("aria-selected") === "true");
  if (!selected) return;
  const optionTop = selected.offsetTop;
  const optionBottom = optionTop + selected.offsetHeight;
  if (optionTop < servicePicker.menu.scrollTop) {
    servicePicker.menu.scrollTop = optionTop;
  } else if (optionBottom > servicePicker.menu.scrollTop + servicePicker.menu.clientHeight) {
    servicePicker.menu.scrollTop = optionBottom - servicePicker.menu.clientHeight;
  }
}

function closeServicePicker(restoreFocus = false) {
  if (!servicePicker || servicePicker.menu.hidden) return;
  servicePicker.menu.hidden = true;
  servicePicker.trigger.setAttribute("aria-expanded", "false");
  if (restoreFocus) servicePicker.trigger.focus();
}

function selectServiceOption(value) {
  if (!requestTranslationChoice(value)) return;
  closeServicePicker();
  servicePicker.trigger.focus();
}

function requestTranslationChoice(value, { requestedMode = "" } = {}) {
  const choice = parseTranslationChoice(value);
  const isAiRequest = requestedMode === "ai" || choice?.service === "ai";
  if (isAiRequest) {
    const providerId = choice?.provider || currentSettings.aiProvider;
    if (!choice) {
      void guideToAiProviderSettings(providerId, "popup.model.setupRequired");
      return false;
    }
    if (!hasAiProviderKey(providerId)) {
      void guideToAiProviderSettings(providerId, "popup.model.apiKeyRequired");
      return false;
    }
  }
  if (!value || elements.translationService.value === value) return true;
  closeAiOptions();
  elements.translationService.value = value;
  elements.translationService.dispatchEvent(new Event("change", { bubbles: true }));
  return true;
}

function renderServicePicker() {
  const value = servicePicker.select.value;
  const selected = [...servicePicker.select.options].find((option) => option.value === value);
  const choice = parseTranslationChoice(value);
  const mode = choice?.service === "ai" || (!choice && currentSettings.translationService === "ai") ? "ai" : "direct";
  const selectedLabel = selected
    ? serviceTriggerLabel(selected, choice)
    : t("settings.service.noAiModels");
  servicePicker.value.textContent = selectedLabel;
  servicePicker.value.title = selectedLabel;
  syncDecorativeIcon(elements.translationServiceIcon, serviceChoiceIconPath(value));
  elements.translationServiceLabel.textContent = t(mode === "ai" ? "popup.model.label" : "popup.engine.label");
  elements.translationModeAi.setAttribute("aria-checked", String(mode === "ai"));
  elements.translationModeDirect.setAttribute("aria-checked", String(mode === "direct"));
  elements.translationModeAi.tabIndex = mode === "ai" ? 0 : -1;
  elements.translationModeDirect.tabIndex = mode === "direct" ? 0 : -1;
  for (const group of servicePicker.menu.querySelectorAll("[data-service-mode]")) {
    group.hidden = group.dataset.serviceMode !== mode;
  }
  for (const button of servicePicker.optionButtons) {
    button.setAttribute("aria-selected", String(button.dataset.value === value));
  }
}

function serviceTriggerLabel(option, choice) {
  if (choice?.service !== "ai") return serviceOptionLabel(option);
  const match = getEnabledAiModels().find(({ provider, model }) => (
    provider.id === choice.provider && model.id === choice.model
  ));
  return match
    ? match.model.name || match.model.id
    : serviceOptionLabel(option);
}

function hasAiProviderKey(providerId) {
  return configuredAiProviders.has(String(providerId || ""));
}

async function guideToAiProviderSettings(providerId, messageKey) {
  if (aiSettingsOpening) return;
  aiSettingsOpening = true;
  const apiKeyRequired = messageKey === "popup.model.apiKeyRequired";
  const providerLabel = aiCatalog.find((provider) => provider.id === providerId)?.label || providerId;
  showToast(t(messageKey, { provider: providerLabel }), {
    tone: apiKeyRequired ? "error" : "default",
  });
  try {
    const message = {
      type: "LIGHT_TRANSLATE_OPEN_SETTINGS",
      section: "translation-engine",
    };
    if (apiKeyRequired) {
      Object.assign(message, {
        provider: providerId,
        focus: "api-key",
        reason: "missing-api-key",
      });
    }
    const response = await chrome.runtime.sendMessage(message);
    if (!response?.ok) throw new Error("Could not open AI provider settings");
    closePopupSurface();
  } catch {
    aiSettingsOpening = false;
    showToast(t("popup.settings.openFailed"), { tone: "error" });
  }
}

function toggleAiOptions() {
  if (elements.aiOptionsTrigger.disabled) return;
  if (!elements.aiOptionsPopover.hidden) {
    closeAiOptions();
    return;
  }
  closeServicePicker();
  closeSiteRuleMenu();
  for (const picker of languagePickers) closeLanguagePicker(picker);
  elements.aiOptionsPopover.hidden = false;
  elements.aiOptionsTrigger.setAttribute("aria-expanded", "true");
  elements.aiExpertSearch.setAttribute("aria-expanded", "true");
  elements.aiExpertSearch.value = "";
  filterAiExpertOptions();
  scrollSelectedAiExpertIntoView();
  window.setTimeout(() => elements.aiExpertSearch.focus(), 0);
}

function closeAiOptions(restoreFocus = false) {
  if (elements.aiOptionsPopover.hidden) return;
  elements.aiOptionsPopover.hidden = true;
  elements.aiOptionsTrigger.setAttribute("aria-expanded", "false");
  elements.aiExpertSearch.setAttribute("aria-expanded", "false");
  elements.aiExpertSearch.value = "";
  filterAiExpertOptions();
  if (restoreFocus) elements.aiOptionsTrigger.focus();
}

function renderAiOptions() {
  if (elements.aiOptionsTrigger.disabled) {
    elements.aiOptionsSummary.textContent = t("popup.smartOptions.directUnavailable");
  } else {
    const expertLabel = aiExpertName(elements.aiExpert.value || "general");
    const contextKey = elements.contextAware.checked
      ? "popup.smartOptions.contextOn"
      : "popup.smartOptions.contextOff";
    elements.aiOptionsSummary.textContent = t("popup.smartOptions.summary", {
      expert: expertLabel,
      context: t(contextKey),
    });
  }
  for (const button of elements.aiExpertOptions.querySelectorAll("[data-expert-value]")) {
    button.setAttribute("aria-selected", String(button.dataset.expertValue === elements.aiExpert.value));
  }
  syncAiExpertOptionFocus();
}

function languageDisplayName(code) {
  const localized = code === "auto" ? t("language.autoDetect") : languageLabel(code);
  const nativeName = NATIVE_LANGUAGE_NAMES[code];
  return nativeName && nativeName.toLocaleLowerCase() !== localized.toLocaleLowerCase()
    ? `${localized} (${nativeName})`
    : localized;
}

function languageTriggerName(code) {
  if (code === "zh-Hans") return t("popup.language.shortSimplifiedChinese");
  if (code === "zh-Hant") return t("popup.language.shortTraditionalChinese");
  return code === "auto" ? t("language.autoDetect") : languageLabel(code);
}

function normalizeLanguageSearch(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .trim();
}

function toggleLanguagePicker(picker) {
  if (!picker.menu.hidden) {
    closeLanguagePicker(picker);
    return;
  }
  closeServicePicker();
  closeAiOptions();
  closeSiteRuleMenu();
  for (const other of languagePickers) closeLanguagePicker(other);
  picker.menu.hidden = false;
  picker.trigger.setAttribute("aria-expanded", "true");
  picker.search.value = "";
  filterLanguagePicker(picker);
  window.setTimeout(() => picker.search.focus(), 0);
}

function closeLanguagePicker(picker, restoreFocus = false) {
  if (picker.menu.hidden) return;
  picker.menu.hidden = true;
  picker.trigger.setAttribute("aria-expanded", "false");
  if (restoreFocus) picker.trigger.focus();
}

function filterLanguagePicker(picker) {
  const query = normalizeLanguageSearch(picker.search.value);
  let visibleCount = 0;
  for (const button of picker.optionButtons) {
    const visible = !query || button.dataset.search.includes(query);
    button.hidden = !visible;
    if (visible) visibleCount += 1;
  }
  picker.empty.hidden = visibleCount > 0;
}

function handleLanguageSearchKeydown(event, picker) {
  const visibleOptions = picker.optionButtons.filter((button) => !button.hidden);
  if (event.key === "ArrowDown" && visibleOptions.length) {
    event.preventDefault();
    visibleOptions[0].focus();
  } else if (event.key === "Enter" && visibleOptions.length === 1) {
    event.preventDefault();
    visibleOptions[0].click();
  }
}

function selectLanguageOption(picker, value) {
  picker.select.value = value;
  picker.select.dispatchEvent(new Event("change", { bubbles: true }));
  closeLanguagePicker(picker);
  picker.trigger.focus();
}

function renderLanguagePicker(picker) {
  picker.value.textContent = languageTriggerName(languagePickerTriggerCode(picker));
  for (const button of picker.optionButtons) {
    button.setAttribute("aria-selected", String(button.dataset.value === picker.select.value));
  }
}

function languagePickerTriggerCode(picker) {
  if (picker.isSource && picker.select.value === "auto" && currentPageLanguage) {
    return currentPageLanguage;
  }
  return picker.select.value;
}

function renderDisplayMode(translationOnly) {
  const translationOnlyEnabled = translationOnly === true;
  const bilingual = !translationOnlyEnabled;
  elements.bilingualDisplay.setAttribute("aria-pressed", String(translationOnlyEnabled));
  elements.bilingualState.textContent = t(bilingual ? "popup.display.bilingual" : "popup.display.translation");
  elements.displayModeTooltipTitle.textContent = t(bilingual ? "popup.display.bilingualTitle" : "popup.display.translationTitle");
  elements.displayModeTooltipHint.textContent = t(bilingual ? "popup.display.toTranslation" : "popup.display.toBilingual");
  elements.bilingualDisplay.setAttribute(
    "aria-label",
    t(bilingual ? "popup.display.bilingualAria" : "popup.display.translationAria"),
  );
}

function syncAiAvailability() {
  const available = parseTranslationChoice(elements.translationService.value)?.service === "ai";
  if (!available) closeAiOptions();
  elements.aiExpert.disabled = !available;
  elements.contextAware.disabled = !available;
  elements.aiOptionsTrigger.disabled = !available;
  elements.aiOptionsTrigger.setAttribute("aria-disabled", String(!available));
  elements.aiOptionsSetting.dataset.disabled = String(!available);
  elements.aiOptionsSetting.title = available
    ? ""
    : t("popup.smartOptions.directUnavailableTooltip");
  if (available) {
    elements.aiOptionsTrigger.removeAttribute("aria-describedby");
  } else {
    elements.aiOptionsTrigger.setAttribute("aria-describedby", "ai-options-unavailable-description");
  }
  elements.engineCard.dataset.aiEnabled = String(available);
  elements.aiExpertField.dataset.disabled = String(!available);
  elements.contextAwareField.dataset.disabled = String(!available);
  elements.contextAwareLabel.textContent = t("popup.context.label");
  renderServicePicker();
  renderAiOptions();
}

async function toggleBilingualDisplay() {
  const previous = currentSettings.translationOnly === true;
  const next = !previous;
  currentSettings.translationOnly = next;
  renderDisplayMode(next);
  try {
    await saveSetting("translationOnly", next);
    announce(t(next ? "popup.display.translationTitle" : "popup.display.bilingualTitle"));
  } catch (error) {
    if (error.isLatestSettingSave === false) return;
    currentSettings.translationOnly = previous;
    renderDisplayMode(previous);
    showToast(t("popup.save.failed"), { tone: "error" });
  }
}

async function updateHoverTranslateTrigger() {
  const value = elements.hoverTranslateTrigger.value;
  const saved = await updateSelectSetting(
    "hoverTranslateTrigger",
    elements.hoverTranslateTrigger,
    syncSheetDependentControls,
  );
  if (!saved || value !== "custom") return;
  try {
    await chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
    closePopupSurface();
  } catch {
    showToast(t("popup.autoQuick.shortcutOpenFailed"), { tone: "error" });
  }
}

function renderPlatformLabels() {
  const isMac = platformOs === "mac";
  const hoverAlt = [...elements.hoverTranslateTrigger.options]
    .find((option) => option.value === "alt");
  const selectionAlt = [...elements.selectionMode.options]
    .find((option) => option.value === "alt");
  if (hoverAlt) hoverAlt.textContent = t(isMac ? "popup.hover.altMac" : "popup.hover.altWindows");
  if (selectionAlt) selectionAlt.textContent = t(isMac ? "popup.selection.altMac" : "popup.selection.altWindows");
}

function getActiveTabHost() {
  try {
    return /^https?:\/\//i.test(activeTab?.url || "")
      ? new URL(activeTab.url).hostname.toLowerCase()
      : "";
  } catch {
    return "";
  }
}

function renderSiteRule(autoTranslateHosts = currentSettings.autoTranslateHosts || {}) {
  const host = getActiveTabHost();
  const available = isTranslatableTab(activeTab) && Boolean(host);
  const hasOverride = available && Object.prototype.hasOwnProperty.call(autoTranslateHosts || {}, host);
  const value = !hasOverride ? "follow" : (autoTranslateHosts[host] === true ? "always" : "never");
  const shortKeys = {
    follow: "popup.siteRule.followShort",
    always: "popup.siteRule.alwaysShort",
    never: "popup.siteRule.neverShort",
  };
  elements.siteAutoMode.value = value;
  elements.siteAutoMode.disabled = !available;
  elements.siteRuleTrigger.disabled = !available;
  elements.siteRuleTrigger.setAttribute("aria-disabled", String(!available));
  elements.siteRuleValue.textContent = available
    ? t(shortKeys[value])
    : t("popup.siteRule.unsupportedShort");
  elements.siteRuleTrigger.title = available ? activeTab.url : t("popup.siteRule.unsupported");
  elements.siteRuleTrigger.setAttribute(
    "aria-label",
    t("popup.aria.summary", {
      title: t("popup.siteRule.title"),
      summary: available ? t(shortKeys[value]) : t("popup.siteRule.unsupported"),
    }),
  );
  for (const option of elements.siteRuleOptions) {
    option.setAttribute("aria-selected", String(option.dataset.siteRuleValue === value));
  }
}

function toggleSiteRuleMenu() {
  if (elements.siteRuleTrigger.disabled) return;
  if (!elements.siteRuleMenu.hidden) {
    closeSiteRuleMenu();
    return;
  }
  closeServicePicker();
  closeAiOptions();
  for (const picker of languagePickers) closeLanguagePicker(picker);
  const selectedIndex = elements.siteRuleOptions.findIndex((option) => (
    option.dataset.siteRuleValue === elements.siteAutoMode.value
  ));
  setSiteRuleActiveOption(Math.max(0, selectedIndex));
  elements.siteRuleMenu.hidden = false;
  elements.siteRuleTrigger.setAttribute("aria-expanded", "true");
  window.setTimeout(() => elements.siteRuleMenu.focus(), 0);
}

function closeSiteRuleMenu(restoreFocus = false) {
  if (elements.siteRuleMenu.hidden) return;
  elements.siteRuleMenu.hidden = true;
  elements.siteRuleTrigger.setAttribute("aria-expanded", "false");
  elements.siteRuleMenu.removeAttribute("aria-activedescendant");
  if (restoreFocus) elements.siteRuleTrigger.focus();
}

function setSiteRuleActiveOption(index) {
  siteRuleActiveIndex = Math.max(0, Math.min(index, elements.siteRuleOptions.length - 1));
  for (const [optionIndex, option] of elements.siteRuleOptions.entries()) {
    option.dataset.active = String(optionIndex === siteRuleActiveIndex);
  }
  elements.siteRuleMenu.setAttribute(
    "aria-activedescendant",
    elements.siteRuleOptions[siteRuleActiveIndex].id,
  );
}

function handleSiteRuleKeydown(event) {
  const lastIndex = elements.siteRuleOptions.length - 1;
  if (event.key === "ArrowDown") {
    event.preventDefault();
    setSiteRuleActiveOption(siteRuleActiveIndex === lastIndex ? 0 : siteRuleActiveIndex + 1);
  } else if (event.key === "ArrowUp") {
    event.preventDefault();
    setSiteRuleActiveOption(siteRuleActiveIndex === 0 ? lastIndex : siteRuleActiveIndex - 1);
  } else if (event.key === "Home") {
    event.preventDefault();
    setSiteRuleActiveOption(0);
  } else if (event.key === "End") {
    event.preventDefault();
    setSiteRuleActiveOption(lastIndex);
  } else if (["Enter", " "].includes(event.key)) {
    event.preventDefault();
    updateSiteRule(elements.siteRuleOptions[siteRuleActiveIndex].dataset.siteRuleValue);
  } else if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    closeSiteRuleMenu(true);
  }
}

async function updateSiteRule(value) {
  const host = getActiveTabHost();
  if (!host) return;
  const previous = { ...(currentSettings.autoTranslateHosts || {}) };
  const next = { ...previous };
  if (value === "follow") {
    delete next[host];
  } else {
    next[host] = value === "always";
  }
  currentSettings.autoTranslateHosts = next;
  renderSiteRule(next);
  closeSiteRuleMenu();
  elements.siteRuleTrigger.dataset.saving = "true";
  elements.siteRuleTrigger.disabled = true;
  try {
    await saveSetting("autoTranslateHosts", next);
  } catch (error) {
    if (error.isLatestSettingSave !== false) {
      currentSettings.autoTranslateHosts = previous;
      renderSiteRule(previous);
      showToast(t("popup.save.failed"), { tone: "error" });
    }
  } finally {
    delete elements.siteRuleTrigger.dataset.saving;
    renderSiteRule(currentSettings.autoTranslateHosts);
    elements.siteRuleTrigger.focus();
  }
}

function getCurrentRuleLanguage() {
  if (currentPageLanguage) return currentPageLanguage;
  return elements.sourceLanguage.value === "auto" ? "" : elements.sourceLanguage.value;
}

function languageLabel(code) {
  const localized = I18n.languageLabel(code);
  if (localized && localized !== `language.${code}`) return localized;
  const option = [...elements.sourceLanguage.options].find((item) => item.value === code);
  return option?.textContent || code || t("language.current");
}

function syncLanguageAutoTranslate() {
  const language = getCurrentRuleLanguage();
  const pageAvailable = isTranslatableTab(activeTab);
  const globalEnabled = currentSettings.autoTranslate === true;
  const available = !globalEnabled && pageAvailable && Boolean(language);
  if (globalEnabled) {
    elements.languageAutoTranslate.checked = true;
    elements.languageAutoTranslate.disabled = true;
    elements.languageAutoLabel.textContent = t("popup.autoQuick.autoAll");
    elements.languageAutoSummary.textContent = t("popup.autoQuick.globalOn");
    elements.languageAutoSummary.hidden = false;
  } else if (pageAvailable && !pageStatusReady && !language) {
    elements.languageAutoTranslate.checked = false;
    elements.languageAutoTranslate.disabled = true;
    elements.languageAutoLabel.textContent = t("popup.autoQuick.detectingLanguage");
    elements.languageAutoSummary.hidden = true;
  } else if (available) {
    elements.languageAutoTranslate.checked = currentSettings.autoTranslateLanguages?.[language] === true;
    elements.languageAutoTranslate.disabled = false;
    elements.languageAutoLabel.textContent = t("popup.language.alwaysNamed", {
      language: languageTriggerName(language),
    });
    elements.languageAutoSummary.hidden = true;
  } else {
    elements.languageAutoTranslate.checked = false;
    elements.languageAutoTranslate.disabled = true;
    elements.languageAutoLabel.textContent = t("popup.autoQuick.languageUnavailable");
    elements.languageAutoSummary.hidden = true;
  }
  if (resetSaving) elements.languageAutoTranslate.disabled = true;
  elements.languageAutoField.dataset.disabled = String(elements.languageAutoTranslate.disabled);
}

async function updateCurrentLanguageAutoTranslate() {
  const language = getCurrentRuleLanguage();
  if (!language) return;
  const previous = { ...(currentSettings.autoTranslateLanguages || {}) };
  const next = { ...previous };
  if (elements.languageAutoTranslate.checked) next[language] = true;
  else delete next[language];
  currentSettings.autoTranslateLanguages = next;
  syncLanguageAutoTranslate();
  renderAutoQuickSummary();
  elements.languageAutoTranslate.disabled = true;
  elements.languageAutoField.dataset.saving = "true";
  try {
    await saveSetting("autoTranslateLanguages", next);
  } catch (error) {
    if (error.isLatestSettingSave !== false) {
      currentSettings.autoTranslateLanguages = previous;
      showToast(t("popup.save.failed"), { tone: "error" });
    }
  } finally {
    delete elements.languageAutoField.dataset.saving;
    syncLanguageAutoTranslate();
    renderAutoQuickSummary();
  }
}

function syncSheetDependentControls() {
  const hoverEnabled = currentSettings.hoverTranslateEnabled === true;
  const selectionEnabled = currentSettings.selectionEnabled === true;
  elements.hoverTranslateEnabled.disabled = resetSaving;
  elements.selectionEnabled.disabled = resetSaving;
  elements.hoverTranslateTrigger.disabled = resetSaving || !hoverEnabled;
  elements.hoverTranslateTrigger.tabIndex = resetSaving || !hoverEnabled ? -1 : 0;
  elements.hoverTriggerField.dataset.disabled = String(resetSaving || !hoverEnabled);
  elements.selectionMode.disabled = resetSaving || !selectionEnabled;
  elements.selectionMode.tabIndex = resetSaving || !selectionEnabled ? -1 : 0;
  elements.selectionModeField.dataset.disabled = String(resetSaving || !selectionEnabled);
}

function renderAutoQuickSummary() {
  const language = getCurrentRuleLanguage();
  const languageRuleAvailable = isTranslatableTab(activeTab) && Boolean(language);
  const autoLanguageEnabled = currentSettings.autoTranslate === true
    || (languageRuleAvailable && currentSettings.autoTranslateLanguages?.[language] === true);
  const count = [
    autoLanguageEnabled,
    currentSettings.hoverTranslateEnabled === true,
    currentSettings.selectionEnabled === true,
  ].filter(Boolean).length;
  const summary = count === 0
    ? t("popup.autoQuick.none")
    : (count === 1 ? t("popup.autoQuick.one") : t("popup.autoQuick.many", { count }));
  elements.autoQuickSummary.textContent = summary;
  elements.openAutoQuickSheet.setAttribute(
    "aria-label",
    t("popup.aria.summary", { title: t("popup.autoQuick.title"), summary }),
  );
}

function closeAllHomeOverlays() {
  for (const picker of languagePickers) closeLanguagePicker(picker);
  closeServicePicker();
  closeAiOptions();
  closeSiteRuleMenu();
}

function isAutoQuickSheetOpen() {
  return !elements.autoQuickLayer.hidden && elements.autoQuickLayer.dataset.open === "true";
}

function openAutoQuickSheet() {
  closeAllHomeOverlays();
  window.clearTimeout(sheetCloseTimer);
  homeScrollTop = elements.homeShell.scrollTop;
  closeResetConfirmation(false);
  elements.autoQuickLayer.dataset.open = "false";
  elements.autoQuickLayer.hidden = false;
  elements.homeShell.inert = true;
  elements.homeShell.classList.add("is-sheet-locked");
  elements.openAutoQuickSheet.setAttribute("aria-expanded", "true");
  void elements.autoQuickSheet.offsetHeight;
  elements.autoQuickLayer.dataset.open = "true";
  window.requestAnimationFrame(() => {
    if (!isAutoQuickSheetOpen()) return;
    elements.closeAutoQuickSheet.focus();
  });
}

function closeAutoQuickSheet({ restoreFocus = true, immediate = false } = {}) {
  if (elements.autoQuickLayer.hidden) return;
  closeResetConfirmation(false);
  elements.autoQuickLayer.dataset.open = "false";
  elements.openAutoQuickSheet.setAttribute("aria-expanded", "false");
  window.clearTimeout(sheetCloseTimer);
  const finish = () => {
    elements.autoQuickLayer.hidden = true;
    elements.homeShell.inert = false;
    elements.homeShell.classList.remove("is-sheet-locked");
    elements.homeShell.scrollTop = homeScrollTop;
    if (restoreFocus) elements.openAutoQuickSheet.focus();
  };
  if (immediate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    finish();
  } else {
    sheetCloseTimer = window.setTimeout(finish, 210);
  }
}

function getSheetFocusableElements() {
  return [...elements.autoQuickSheet.querySelectorAll([
    "button:not([disabled])",
    "select:not([disabled])",
    "input:not([disabled])",
    "[tabindex]:not([tabindex='-1'])",
  ].join(","))].filter((element) => (
    !element.closest("[hidden]")
    && window.getComputedStyle(element).visibility !== "hidden"
  ));
}

function trapSheetFocus(event) {
  if (event.key !== "Tab" || !isAutoQuickSheetOpen()) return;
  const focusable = getSheetFocusableElements();
  if (!focusable.length) {
    event.preventDefault();
    elements.autoQuickSheet.focus();
    return;
  }
  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function handleGlobalKeydown(event) {
  if (event.key === "Tab" && isAutoQuickSheetOpen()) {
    trapSheetFocus(event);
    return;
  }
  if (event.key !== "Escape") return;
  if (!elements.reloadPrompt.hidden) {
    event.preventDefault();
    hideReloadPrompt();
  } else if (resetConfirmationOpen) {
    event.preventDefault();
    closeResetConfirmation(true);
  } else if (isAutoQuickSheetOpen()) {
    event.preventDefault();
    closeAutoQuickSheet();
  } else if (!elements.siteRuleMenu.hidden) {
    event.preventDefault();
    closeSiteRuleMenu(true);
  } else if (!elements.aiOptionsPopover.hidden) {
    event.preventDefault();
    closeAiOptions(true);
  } else if (servicePicker && !servicePicker.menu.hidden) {
    event.preventDefault();
    closeServicePicker(true);
  } else {
    const openPicker = languagePickers.find((picker) => !picker.menu.hidden);
    if (openPicker) {
      event.preventDefault();
      closeLanguagePicker(openPicker, true);
    }
  }
}

function openResetConfirmation() {
  resetConfirmationOpen = true;
  elements.resetAutoQuick.hidden = true;
  elements.resetAutoQuickConfirmation.hidden = false;
  elements.cancelResetAutoQuick.focus();
}

function closeResetConfirmation(restoreFocus = false) {
  if (!resetConfirmationOpen && elements.resetAutoQuickConfirmation.hidden) return;
  resetConfirmationOpen = false;
  elements.resetAutoQuickConfirmation.hidden = true;
  elements.resetAutoQuick.hidden = false;
  if (restoreFocus) elements.resetAutoQuick.focus();
}

function setResetBusy(busy) {
  resetSaving = busy;
  elements.confirmResetAutoQuick.disabled = busy;
  elements.cancelResetAutoQuick.disabled = busy;
  if (busy) {
    elements.resetAutoQuickConfirmation.dataset.saving = "true";
  } else {
    delete elements.resetAutoQuickConfirmation.dataset.saving;
  }
  syncLanguageAutoTranslate();
  syncSheetDependentControls();
}

async function resetAutoQuickSettings() {
  const language = getCurrentRuleLanguage();
  const previous = {
    hoverTranslateEnabled: currentSettings.hoverTranslateEnabled,
    hoverTranslateTrigger: currentSettings.hoverTranslateTrigger,
    selectionEnabled: currentSettings.selectionEnabled,
    selectionMode: currentSettings.selectionMode,
    autoTranslateLanguages: { ...(currentSettings.autoTranslateLanguages || {}) },
  };
  const nextLanguages = { ...previous.autoTranslateLanguages };
  if (language) delete nextLanguages[language];
  Object.assign(currentSettings, {
    hoverTranslateEnabled: false,
    hoverTranslateTrigger: "ctrl",
    selectionEnabled: true,
    selectionMode: "button",
    autoTranslateLanguages: nextLanguages,
  });
  elements.hoverTranslateEnabled.checked = false;
  elements.hoverTranslateTrigger.value = "ctrl";
  elements.selectionEnabled.checked = true;
  elements.selectionMode.value = "button";
  syncLanguageAutoTranslate();
  syncSheetDependentControls();
  renderAutoQuickSummary();
  setResetBusy(true);
  try {
    await saveSettingsTransaction({
      hoverTranslateEnabled: false,
      hoverTranslateTrigger: "ctrl",
      selectionEnabled: true,
      selectionMode: "button",
      autoTranslateLanguages: nextLanguages,
    });
    closeResetConfirmation(false);
    announce(t("popup.autoQuick.resetDone"));
    showToast(t("popup.autoQuick.resetDone"));
    elements.closeAutoQuickSheet.focus();
  } catch {
    const persisted = await chrome.storage.sync.get({
      hoverTranslateEnabled: DEFAULT_SETTINGS.hoverTranslateEnabled,
      hoverTranslateTrigger: DEFAULT_SETTINGS.hoverTranslateTrigger,
      selectionEnabled: DEFAULT_SETTINGS.selectionEnabled,
      selectionMode: DEFAULT_SETTINGS.selectionMode,
      autoTranslateLanguages: DEFAULT_SETTINGS.autoTranslateLanguages,
    }).catch(() => previous);
    Object.assign(currentSettings, persisted);
    elements.hoverTranslateEnabled.checked = persisted.hoverTranslateEnabled === true;
    elements.hoverTranslateTrigger.value = persisted.hoverTranslateTrigger;
    elements.selectionEnabled.checked = persisted.selectionEnabled === true;
    elements.selectionMode.value = persisted.selectionMode;
    syncLanguageAutoTranslate();
    syncSheetDependentControls();
    renderAutoQuickSummary();
    showToast(t("popup.save.failed"), { tone: "error" });
  } finally {
    setResetBusy(false);
  }
}

async function refreshPageStatus() {
  if (!isTranslatableTab(activeTab)) {
    pageStatusReady = true;
    setCurrentPageLanguage("");
    currentPagePhase = "idle";
    clearPageTranslationError();
    elements.translatePage.disabled = true;
    elements.primaryLabel.textContent = t("popup.page.unsupported");
    renderSiteRule();
    syncLanguageAutoTranslate();
    renderAutoQuickSummary();
    return;
  }

  const response = await chrome.tabs.sendMessage(activeTab.id, { type: "LIGHT_TRANSLATE_STATUS" }).catch(() => null);
  if (!response?.ok) {
    pageStatusReady = true;
    setCurrentPageLanguage("");
    clearPageTranslationError();
    pageReloadRequired = true;
    elements.translatePage.disabled = true;
    elements.primaryLabel.textContent = t("popup.page.refresh");
    syncLanguageAutoTranslate();
    renderAutoQuickSummary();
    showReloadPrompt();
    return;
  }

  pageStatusReady = true;
  pageReloadRequired = false;
  const status = response.status || {};
  setCurrentPageLanguage(status.pageLanguage);
  currentPagePhase = status.phase || "idle";
  syncLanguageAutoTranslate();
  renderAutoQuickSummary();
  renderPageTranslationState(status);
}

function setCurrentPageLanguage(language) {
  const detectedLanguage = String(language || "").trim();
  currentPageLanguage = detectedLanguage.toLowerCase() === "und" ? "" : detectedLanguage;
  const sourcePicker = languagePickers.find((picker) => picker.isSource);
  if (sourcePicker) renderLanguagePicker(sourcePicker);
}

function renderPageTranslationState(status = {}) {
  const phase = status.phase || currentPagePhase || "idle";
  const labels = {
    preparing: t("popup.page.restore"),
    translating: t("popup.page.restore"),
    translated: t("popup.page.translated"),
    hidden: t("popup.page.hidden"),
    error: t("popup.page.retry"),
    idle: t("popup.translatePage"),
  };
  elements.primaryLabel.textContent = labels[phase] || t("popup.translatePage");
  elements.translatePage.disabled = false;
  if (phase === "error") {
    showPageTranslationError(status.error || t("popup.page.errorFallback"));
  } else {
    clearPageTranslationError();
  }
}

function showPageTranslationError(message) {
  elements.pageTranslationError.textContent = message || t("popup.page.errorFallback");
  elements.pageTranslationError.hidden = false;
}

function clearPageTranslationError() {
  elements.pageTranslationError.textContent = "";
  elements.pageTranslationError.hidden = true;
}

async function toggleCurrentPage() {
  if (!activeTab?.id) return;
  if (pageReloadRequired) {
    showReloadPrompt();
    return;
  }
  clearPageTranslationError();
  elements.translatePage.disabled = true;
  announce(currentPagePhase === "error" ? t("popup.page.retry") : elements.primaryLabel.textContent);

  const response = await chrome.tabs
    .sendMessage(activeTab.id, { type: "LIGHT_TRANSLATE_TOGGLE" })
    .catch(() => null);
  if (!response?.ok) {
    elements.translatePage.disabled = false;
    await refreshPageStatus();
    return;
  }

  currentPagePhase = response.status?.phase || currentPagePhase;
  closePopupSurface();
}

function showReloadPrompt() {
  closeAutoQuickSheet({ restoreFocus: false, immediate: true });
  closeAllHomeOverlays();
  elements.reloadPrompt.hidden = false;
  elements.homeShell.inert = true;
  elements.reloadPromptConfirm.focus();
}

function hideReloadPrompt() {
  elements.reloadPrompt.hidden = true;
  elements.homeShell.inert = false;
  elements.translatePage.disabled = false;
  elements.translatePage.focus();
}

async function reloadCurrentPage() {
  if (!activeTab?.id) return;
  elements.reloadPromptConfirm.disabled = true;
  try {
    await chrome.tabs.reload(activeTab.id);
    closePopupSurface();
  } catch {
    elements.reloadPromptConfirm.disabled = false;
  }
}

async function openSettingsPage() {
  try {
    await chrome.runtime.openOptionsPage();
    closePopupSurface();
  } catch {
    showToast(t("popup.settings.openFailed"), { tone: "error" });
  }
}

async function saveSettingsTransaction(settings) {
  const keys = Object.keys(settings);
  const versions = new Map(keys.map((key) => {
    const version = (saveVersions.get(key) || 0) + 1;
    saveVersions.set(key, version);
    return [key, version];
  }));
  const previousQueue = storageSaveQueue;
  const queuedSave = previousQueue
    .catch(() => undefined)
    .then(() => chrome.storage.sync.set(settings));
  storageSaveQueue = queuedSave;
  try {
    await queuedSave;
  } catch (cause) {
    const error = new Error(`Failed to save ${keys.join(", ")}`, { cause });
    error.isLatestSettingSave = keys.every((key) => saveVersions.get(key) === versions.get(key));
    throw error;
  } finally {
    if (storageSaveQueue === queuedSave) storageSaveQueue = Promise.resolve();
  }
}

async function saveSetting(key, value) {
  currentSettings[key] = value;
  await saveSettingsTransaction({ [key]: value });
}

async function updateBooleanSetting(key, control, renderAfter = () => {}) {
  const previous = currentSettings[key] === true;
  const next = control.checked;
  const initiallyDisabled = control.disabled;
  currentSettings[key] = next;
  renderAfter();
  const savingContainer = control.closest("label, .sheet-feature, .ai-options-setting");
  if (savingContainer) savingContainer.dataset.saving = "true";
  control.disabled = true;
  try {
    await saveSetting(key, next);
    return true;
  } catch (error) {
    if (error.isLatestSettingSave !== false) {
      currentSettings[key] = previous;
      control.checked = previous;
      renderAfter();
      showToast(t("popup.save.failed"), { tone: "error" });
    }
    return false;
  } finally {
    control.disabled = initiallyDisabled;
    if (savingContainer) delete savingContainer.dataset.saving;
    renderAfter();
  }
}

async function updateSelectSetting(key, control, renderAfter = () => {}) {
  const previous = currentSettings[key];
  const next = control.value;
  const initiallyDisabled = control.disabled;
  currentSettings[key] = next;
  renderAfter();
  control.disabled = true;
  try {
    await saveSetting(key, next);
    return true;
  } catch (error) {
    if (error.isLatestSettingSave !== false) {
      currentSettings[key] = previous;
      control.value = previous;
      const picker = languagePickers.find((item) => item.select === control);
      if (picker) renderLanguagePicker(picker);
      renderAfter();
      showToast(t("popup.save.failed"), { tone: "error" });
    }
    return false;
  } finally {
    control.disabled = initiallyDisabled;
    renderAfter();
  }
}

function announce(message) {
  elements.liveRegion.textContent = "";
  window.setTimeout(() => {
    elements.liveRegion.textContent = message;
  }, 0);
}

function showToast(message, { tone = "default" } = {}) {
  window.clearTimeout(toastTimer);
  elements.popupToast.textContent = message;
  elements.popupToast.dataset.tone = tone;
  elements.popupToast.hidden = false;
  announce(message);
  toastTimer = window.setTimeout(() => {
    elements.popupToast.hidden = true;
  }, 2600);
}

function isTranslatableTab(tab) {
  if (!tab?.id || !/^https?:\/\//i.test(tab.url || "")) return false;
  try {
    const url = new URL(tab.url);
    return !(
      url.hostname === "chromewebstore.google.com"
      || (url.hostname === "chrome.google.com" && url.pathname.startsWith("/webstore"))
    );
  } catch {
    return false;
  }
}
