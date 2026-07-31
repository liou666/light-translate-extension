const I18n = globalThis.LightTranslateI18n;
const t = (key, variables) => I18n.t(key, variables);
const ProviderBranding = globalThis.LightTranslateProviderBranding;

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
  youtubeBilingualTargetLanguage: "",
  youtubeTranslationService: "inherit",
  youtubeSubtitleDisplayMode: "bilingual",
  youtubeAiSubtitleProvider: "auto",
  translationTheme: "none",
};

const SERVICES = { ai: "service.ai", google: "service.google", bing: "service.bing" };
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
const AI_EXPERT_CATALOG_PRIORITY = [
  "paraphrase",
  "paragraph-summarizer-expert",
  "plain-english",
  "subliminal_lingo",
  "bilingual-mix",
  "wyw",
  "general",
  "smart",
];
const THEMES = [
  ["none", "theme.none"], ["dashed", "theme.dashed"], ["underline", "theme.underline"], ["dashedBorder", "theme.dashedBorder"],
  ["solidBorder", "theme.solidBorder"], ["mask", "theme.mask"], ["opacity", "theme.opacity"], ["dotted", "theme.dotted"],
  ["dividingLine", "theme.dividingLine"], ["highlight", "theme.highlight"], ["marker", "theme.marker"], ["marker2", "theme.marker2"],
  ["blockquote", "theme.blockquote"], ["weakening", "theme.weakening"], ["grey", "theme.grey"], ["paper", "theme.paper"], ["italic", "theme.italic"],
  ["bold", "theme.bold"], ["thinDashed", "theme.thinDashed"], ["wavy", "theme.wavy"], ["nativeDotted", "theme.nativeDotted"],
  ["nativeDashed", "theme.nativeDashed"], ["nativeUnderline", "theme.nativeUnderline"], ["background", "theme.background"],
];
const NON_CHAT_MODEL_MARKER = /(?:^|[\/_.:\-\s])(?:tts|text-to-speech|speech(?:-to-text)?|voice|audio|asr|stt|transcrib[a-z]*|whisper|embed[a-z]*|moderation|rerank[a-z]*|ocr|image(?:gen|generation)?|dall-?e|flux|stable-diffusion|sdxl|midjourney|video|sora|veo|realtime|live|guard|shield|safety|safeguard|classif[a-z]*|babbage|davinci|computer-use)(?=$|[\/_.:\-\s])/i;

const elements = {
  serviceTest: document.querySelector("#test-translation-service"),
  translationService: document.querySelector("#translation-service"),
  translationServiceIcon: document.querySelector("#translation-service-icon"),
  youtubeServiceTest: document.querySelector("#test-youtube-translation-service"),
  youtubeTranslationService: document.querySelector("#youtube-translation-service"),
  youtubeTranslationServiceIcon: document.querySelector("#youtube-translation-service-icon"),
  selectionServiceTest: document.querySelector("#test-selection-translation-service"),
  selectionTranslationService: document.querySelector("#selection-translation-service"),
  selectionTranslationServiceIcon: document.querySelector("#selection-translation-service-icon"),
  translationPreference: document.querySelector("#translation-preference"),
  translationTheme: document.querySelector("#translation-theme"),
  translationPreview: document.querySelector("#translation-preview"),
  aiProviderList: document.querySelector("#ai-provider-list"),
  providerConfigIcon: document.querySelector("#provider-config-icon"),
  providerConfigTitle: document.querySelector("#provider-config-title"),
  providerConfigStatus: document.querySelector("#provider-config-status"),
  providerConfigState: document.querySelector("#provider-config-state"),
  aiApiKey: document.querySelector("#ai-api-key"),
  toggleApiKey: document.querySelector("#toggle-api-key"),
  aiBaseUrl: document.querySelector("#ai-base-url"),
  fetchProviderModels: document.querySelector("#fetch-provider-models"),
  aiModelSearch: document.querySelector("#ai-model-search"),
  providerModelCount: document.querySelector("#provider-model-count"),
  providerModelFeedback: document.querySelector("#provider-model-feedback"),
  aiProviderModels: document.querySelector("#ai-provider-models"),
  aiExpertField: document.querySelector("#ai-expert-field"),
  aiExpert: document.querySelector("#ai-expert"),
  aiExpertHint: document.querySelector("#ai-expert-hint"),
  aiExpertGrid: document.querySelector("#ai-expert-grid"),
  aiExpertSearch: document.querySelector("#ai-expert-search"),
  aiExpertEmpty: document.querySelector("#ai-expert-empty"),
  aiExpertCatalogCount: document.querySelector("#ai-expert-catalog-count"),
  siteRules: document.querySelector("#site-rules"),
  languageRules: document.querySelector("#language-rules"),
  floatingBallDisabledHosts: document.querySelector("#floating-ball-disabled-hosts"),
  floatingSiteAdd: document.querySelector("#floating-site-add"),
  floatingSiteBulkToggle: document.querySelector("#floating-site-bulk-toggle"),
  floatingSiteBulkBar: document.querySelector("#floating-site-bulk-bar"),
  floatingSiteSelectAll: document.querySelector("#floating-site-select-all"),
  floatingSiteDeleteSelected: document.querySelector("#floating-site-delete-selected"),
  floatingSiteBulkDone: document.querySelector("#floating-site-bulk-done"),
  floatingSiteEditor: document.querySelector("#floating-site-editor"),
  floatingSitePattern: document.querySelector("#floating-site-pattern"),
  floatingSiteEditorFeedback: document.querySelector("#floating-site-editor-feedback"),
  floatingSiteEditorCancel: document.querySelector("#floating-site-editor-cancel"),
  openShortcuts: document.querySelector("#open-shortcuts"),
  saveToast: document.querySelector("#save-toast"),
};

let currentSettings = { ...DEFAULT_SETTINGS };
let aiProviderKeys = {};
let aiProviderModelCatalogs = {};
let aiProviderSettings = {};
let aiCatalog = [];
let aiExpertCatalog = [];
let aiExpertCatalogLoaded = false;
let selectedProviderId = "";
let toastTimer = null;
let floatingSiteEditorKey = "";
let floatingSiteBulkMode = false;

initialize().catch((error) => {
  console.error("Failed to initialize settings", error);
  showSaved(t("settings.initFailed"), 5000);
});

async function initialize() {
  const [syncedSettings, localSettings, catalogResponse] = await Promise.all([
    chrome.storage.sync.get(DEFAULT_SETTINGS),
    chrome.storage.local.get({ aiProviderKeys: {}, aiProviderModelCatalogs: {} }),
    chrome.runtime.sendMessage({ type: "LIGHT_TRANSLATE_AI_CATALOG" }).catch(() => null),
  ]);
  currentSettings = { ...DEFAULT_SETTINGS, ...syncedSettings };
  I18n.setLocale(currentSettings.uiLanguage);
  I18n.applyDocument(document);
  if (currentSettings.translationService === "openai") currentSettings.translationService = "ai";
  aiProviderKeys = localSettings.aiProviderKeys || {};
  aiProviderModelCatalogs = localSettings.aiProviderModelCatalogs || {};
  aiCatalog = catalogResponse?.ok ? catalogResponse.data.providers || [] : [];
  aiExpertCatalog = catalogResponse?.ok ? catalogResponse.data.experts || [] : [];
  aiExpertCatalogLoaded = aiExpertCatalog.length > 0;
  prepareAiExpertCatalog();
  const expertSettingsUpdate = {};
  const normalizedEnabledExperts = normalizeEnabledAiExperts(currentSettings.enabledAiExperts);
  if (
    aiExpertCatalogLoaded
    && !sameStringArray(normalizedEnabledExperts, currentSettings.enabledAiExperts)
  ) {
    currentSettings.enabledAiExperts = normalizedEnabledExperts;
    expertSettingsUpdate.enabledAiExperts = normalizedEnabledExperts;
  }
  const normalizedExpert = normalizeAiExpertId(currentSettings.aiExpert);
  if (normalizedExpert !== currentSettings.aiExpert) {
    currentSettings.aiExpert = normalizedExpert;
    expertSettingsUpdate.aiExpert = normalizedExpert;
  }
  renderAiExpertOptions();
  renderAiExpertDirectory();
  if (Object.keys(expertSettingsUpdate).length) {
    await chrome.storage.sync.set(expertSettingsUpdate);
  }
  const navigationIntent = readSettingsNavigationIntent();
  const removedNonChatModels = initializeAiProviderSettings();
  selectNavigationProvider(navigationIntent);
  if (removedNonChatModels) {
    await chrome.storage.sync.set({ aiProviderSettings: currentSettings.aiProviderSettings });
  }
  await ensureActiveAiSelection();
  await ensureYoutubeAiSelection();
  await ensureSelectionAiSelection();
  for (const control of document.querySelectorAll("[data-setting]")) {
    const key = control.dataset.setting;
    if (control.type === "checkbox") control.checked = Boolean(currentSettings[key]);
    else control.value = currentSettings[key] ?? "";
    control.addEventListener("change", () => handleSettingChange(control));
  }
  elements.translationPreference.value = currentSettings.translationOnly ? "translation-only" : "bilingual";
  renderTranslationChoices();
  renderProviderWorkspace();
  renderThemes(currentSettings.translationTheme);
  renderRuleLists();
  renderFloatingBallDisabledHosts();
  syncAiAvailability();
  syncFloatingBallSettingsAvailability();
  bindActions();
  bindNavigation();
  bindStorageSynchronization();
  applySettingsNavigationIntent(navigationIntent);
}

function fallbackAiExperts() {
  const fallbackExperts = [
    { id: "general", name: t("expert.general"), nameEn: t("expert.general"), author: "Light Translate", avatar: "assets/icon-circle-128.png" },
    { id: "tech", name: t("expert.technical"), nameEn: t("expert.technical"), author: "Official", avatar: "assets/ai-experts/tech.png" },
    { id: "paper", name: t("expert.academic"), nameEn: t("expert.academic"), author: "Official", avatar: "assets/ai-experts/paper.png" },
    { id: "financial", name: t("expert.business"), nameEn: t("expert.business"), author: "Official", avatar: "assets/ai-experts/financial.png" },
    { id: "fiction", name: t("expert.literary"), nameEn: t("expert.literary"), author: "Official", avatar: "assets/ai-experts/fiction.png" },
  ];
  const requested = String(currentSettings.aiExpert || "general");
  const canonical = LEGACY_AI_EXPERT_IDS[requested] || requested;
  const preserved = KNOWN_AI_EXPERT_IDS.has(canonical)
    && !fallbackExperts.some((expert) => expert.id === canonical)
    ? [{
        id: canonical,
        name: canonical,
        nameEn: canonical,
        author: "Official",
        avatar: `assets/ai-experts/${canonical}.png`,
      }]
    : [];
  return [...fallbackExperts, ...preserved];
}

function prepareAiExpertCatalog() {
  const catalog = aiExpertCatalogLoaded
    ? aiExpertCatalog.filter((expert) => expert?.id)
    : [];
  if (catalog.length) {
    aiExpertCatalog = catalog;
  } else {
    aiExpertCatalog = fallbackAiExperts();
  }
}

function renderAiExpertOptions() {
  prepareAiExpertCatalog();
  const selectedId = normalizeAiExpertId(currentSettings.aiExpert);
  const installedIds = new Set(getInstalledAiExpertIds());
  const installedCatalog = aiExpertCatalog.filter((expert) => installedIds.has(expert.id));
  elements.aiExpert.replaceChildren(...installedCatalog.map((expert) => {
    const option = document.createElement("option");
    option.value = expert.id;
    option.textContent = aiExpertName(expert);
    return option;
  }));
  elements.aiExpert.value = selectedId;
}

function renderAiExpertDirectory() {
  prepareAiExpertCatalog();
  const installedIds = new Set(getInstalledAiExpertIds());
  const installedCount = installedIds.size;
  const priority = new Map(AI_EXPERT_CATALOG_PRIORITY.map((id, index) => [id, index]));
  const displayCatalog = aiExpertCatalog
    .map((expert, index) => ({ expert, index }))
    .sort((left, right) => (
      (priority.get(left.expert.id) ?? Number.MAX_SAFE_INTEGER)
      - (priority.get(right.expert.id) ?? Number.MAX_SAFE_INTEGER)
      || left.index - right.index
    ))
    .map(({ expert }) => expert);
  const cards = displayCatalog.map((expert) => {
    const installed = installedIds.has(expert.id);
    const current = installed && normalizeAiExpertId(currentSettings.aiExpert) === expert.id;
    const card = document.createElement("article");
    card.className = "ai-expert-card";
    card.dataset.expertId = expert.id;
    card.dataset.current = String(current);
    card.dataset.search = normalizeAiExpertSearch([
      expert.id,
      expert.name,
      expert.nameEn,
      expert.author,
      expert.description,
      expert.descriptionEn,
      ...(Array.isArray(expert.searchAliases) ? expert.searchAliases : []),
    ].filter(Boolean).join(" "));
    card.setAttribute("role", "listitem");

    const head = document.createElement("div");
    head.className = "ai-expert-card-head";
    const avatar = document.createElement("img");
    avatar.className = "ai-expert-avatar";
    avatar.src = aiExpertAvatarUrl(expert);
    avatar.alt = "";
    avatar.loading = "lazy";
    avatar.decoding = "async";
    const identity = document.createElement("div");
    identity.className = "ai-expert-identity";
    const nameRow = document.createElement("div");
    nameRow.className = "ai-expert-name-row";
    const name = document.createElement("h4");
    name.className = "ai-expert-name";
    name.textContent = aiExpertName(expert);
    name.title = name.textContent;
    nameRow.append(name);
    if (current) {
      const currentState = document.createElement("span");
      currentState.className = "ai-expert-current-state";
      currentState.textContent = t("settings.expert.currentState");
      nameRow.append(currentState);
    }
    const author = document.createElement("p");
    author.className = "ai-expert-author";
    author.textContent = `@${expert.author || "Official"}`;
    identity.append(nameRow, author);

    const action = document.createElement("button");
    action.type = "button";
    action.className = "ai-expert-install";
    action.dataset.expertAction = installed ? "uninstall" : "install";
    action.dataset.expertId = expert.id;
    action.dataset.installed = String(installed);
    action.textContent = t(installed ? "settings.expert.uninstall" : "settings.expert.install");
    action.setAttribute("aria-label", t(
      installed ? "settings.expert.uninstallAria" : "settings.expert.installAria",
      { expert: aiExpertName(expert) },
    ));
    if (!aiExpertCatalogLoaded) {
      action.disabled = true;
      action.title = t("settings.expert.catalogUnavailable");
    } else if (installed && installedCount <= 1) {
      action.disabled = true;
      action.title = t("settings.expert.lastRequired");
    }

    const description = document.createElement("p");
    description.className = "ai-expert-description";
    description.textContent = aiExpertDescription(expert) || t("settings.expert.hint");
    head.append(avatar, identity, action);
    card.append(head, description);
    return card;
  });
  elements.aiExpertGrid.replaceChildren(...cards);
  elements.aiExpertCatalogCount.textContent = t("settings.expert.catalogCount", {
    installed: installedCount,
    total: aiExpertCatalog.length,
  });
  filterAiExpertDirectory();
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
  const installedIds = getInstalledAiExpertIds();
  if (installedIds.includes(canonical)) return canonical;
  if (
    !aiExpertCatalogLoaded
    && KNOWN_AI_EXPERT_IDS.has(canonical)
    && (!Array.isArray(currentSettings.enabledAiExperts) || currentSettings.enabledAiExperts.length === 0)
  ) {
    return canonical;
  }
  return installedIds.includes("general")
    ? "general"
    : installedIds[0] || "general";
}

function normalizeEnabledAiExperts(value) {
  if (!Array.isArray(value) || value.length === 0) return [];
  const requested = new Set(value.map((id) => {
    const stringId = String(id || "");
    return LEGACY_AI_EXPERT_IDS[stringId] || stringId;
  }));
  const ordered = aiExpertCatalogLoaded
    ? aiExpertCatalog.map((expert) => expert.id).filter((id) => requested.has(id))
    : [...requested].filter((id) => KNOWN_AI_EXPERT_IDS.has(id));
  if (ordered.length) return ordered;
  const fallback = aiExpertCatalog.find((expert) => expert.id === "general")?.id
    || aiExpertCatalog[0]?.id
    || "general";
  return [fallback];
}

function getInstalledAiExpertIds() {
  const normalized = normalizeEnabledAiExperts(currentSettings.enabledAiExperts);
  return normalized.length ? normalized : aiExpertCatalog.map((expert) => expert.id);
}

function sameStringArray(left, right) {
  if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
  return left.every((value, index) => value === right[index]);
}

function normalizeAiExpertSearch(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase();
}

function aiExpertAvatarUrl(expert) {
  const avatar = String(expert?.avatar || "assets/icon-circle-128.png");
  if (/^(?:https?:|data:|blob:)/i.test(avatar)) return avatar;
  return `../${avatar.replace(/^\.?\//, "")}`;
}

function filterAiExpertDirectory() {
  const query = normalizeAiExpertSearch(elements.aiExpertSearch.value.trim());
  let visibleCount = 0;
  for (const card of elements.aiExpertGrid.querySelectorAll(".ai-expert-card[data-expert-id]")) {
    const visible = !query || card.dataset.search.includes(query);
    card.hidden = !visible;
    if (visible) visibleCount += 1;
  }
  elements.aiExpertEmpty.hidden = visibleCount !== 0;
}

async function handleAiExpertCatalogClick(event) {
  const button = event.target.closest("button[data-expert-action][data-expert-id]");
  if (!button || button.disabled || !aiExpertCatalogLoaded) return;
  const expertId = button.dataset.expertId;
  const installedIds = getInstalledAiExpertIds();
  const installed = installedIds.includes(expertId);
  if (installed && installedIds.length <= 1) {
    showSaved(t("settings.expert.lastRequired"), 3000);
    return;
  }

  const previousEnabled = currentSettings.enabledAiExperts;
  const previousExpert = currentSettings.aiExpert;
  const nextSet = new Set(installedIds);
  if (installed) nextSet.delete(expertId);
  else nextSet.add(expertId);
  const nextEnabled = aiExpertCatalog
    .map((expert) => expert.id)
    .filter((id) => nextSet.has(id));
  const updates = { enabledAiExperts: nextEnabled };
  if (installed && normalizeAiExpertId(currentSettings.aiExpert) === expertId) {
    updates.aiExpert = nextEnabled.includes("general") ? "general" : nextEnabled[0];
  }

  currentSettings.enabledAiExperts = nextEnabled;
  if (updates.aiExpert) currentSettings.aiExpert = updates.aiExpert;
  renderAiExpertOptions();
  renderAiExpertDirectory();
  syncAiAvailability();
  try {
    await chrome.storage.sync.set(updates);
    showSaved(t(installed ? "settings.expert.uninstalled" : "settings.expert.installed", {
      expert: aiExpertName(expertId),
    }));
  } catch {
    currentSettings.enabledAiExperts = previousEnabled;
    currentSettings.aiExpert = previousExpert;
    renderAiExpertOptions();
    renderAiExpertDirectory();
    syncAiAvailability();
    showSaved(t("settings.expert.updateFailed"), 4000);
  }
}

function bindStorageSynchronization() {
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName !== "sync") return;
    for (const [key, change] of Object.entries(changes)) {
      if (!(key in DEFAULT_SETTINGS)) continue;
      currentSettings[key] = change.newValue === undefined ? DEFAULT_SETTINGS[key] : change.newValue;
      for (const control of document.querySelectorAll(`[data-setting="${CSS.escape(key)}"]`)) {
        if (control.type === "checkbox") control.checked = currentSettings[key] === true;
        else control.value = currentSettings[key] ?? "";
      }
    }

    if (changes.uiLanguage) {
      I18n.setLocale(currentSettings.uiLanguage);
      I18n.applyDocument(document);
      renderProviderWorkspace();
      renderThemes(currentSettings.translationTheme);
      renderFloatingBallDisabledHosts();
      syncApiKeyVisibilityButton();
    }

    if (changes.uiLanguage || changes.enabledAiExperts || changes.aiExpert) {
      const repair = {};
      if (changes.enabledAiExperts && aiExpertCatalogLoaded) {
        const normalizedEnabled = normalizeEnabledAiExperts(currentSettings.enabledAiExperts);
        if (!sameStringArray(normalizedEnabled, currentSettings.enabledAiExperts)) {
          currentSettings.enabledAiExperts = normalizedEnabled;
          repair.enabledAiExperts = normalizedEnabled;
        }
      }
      const normalizedExpert = normalizeAiExpertId(currentSettings.aiExpert);
      if (normalizedExpert !== currentSettings.aiExpert) repair.aiExpert = normalizedExpert;
      currentSettings.aiExpert = normalizedExpert;
      renderAiExpertOptions();
      renderAiExpertDirectory();
      syncAiAvailability();
      if (Object.keys(repair).length) void chrome.storage.sync.set(repair);
    }
    if (changes.translationService || changes.aiProvider || changes.aiModel || changes.aiProviderSettings) {
      renderTranslationChoices();
      syncAiAvailability();
    }
    if (changes.translationOnly) {
      elements.translationPreference.value = currentSettings.translationOnly ? "translation-only" : "bilingual";
    }
    if (changes.autoTranslate || changes.autoTranslateHosts || changes.autoTranslateLanguages) {
      renderRuleLists();
    }
    if (changes.floatingBallDisabledHosts) renderFloatingBallDisabledHosts();
    if (changes.floatingBallEnabled) syncFloatingBallSettingsAvailability();
  });
}

function readSettingsNavigationIntent() {
  const params = new URLSearchParams(location.search);
  return {
    section: location.hash.slice(1),
    provider: String(params.get("provider") || "").trim(),
    focus: params.get("focus") === "api-key" ? "api-key" : "",
    reason: params.get("reason") === "missing-api-key" ? "missing-api-key" : "",
  };
}

function selectNavigationProvider(intent) {
  if (intent.section !== "translation-engine" || !intent.provider) return;
  if (aiCatalog.some((provider) => provider.id === intent.provider)) {
    selectedProviderId = intent.provider;
  }
}

function applySettingsNavigationIntent(intent) {
  const provider = getSelectedProvider();
  const hasInvalidProvider = Boolean(intent.provider)
    && !aiCatalog.some((item) => item.id === intent.provider);
  if (intent.section === "translation-engine" && provider && !hasInvalidProvider) {
    if (intent.reason === "missing-api-key") {
      setModelFeedback(t("settings.apiKey.requiredForAi", { provider: provider.label }), "error");
    }
    if (intent.focus === "api-key") {
      elements.aiApiKey.focus({ preventScroll: true });
      elements.aiApiKey.scrollIntoView({ block: "center", behavior: "smooth" });
    }
  }
  if (location.search) {
    history.replaceState(history.state, "", `${location.pathname}${location.hash}`);
  }
}

function bindActions() {
  elements.serviceTest.addEventListener("click", testCurrentService);
  elements.youtubeServiceTest.addEventListener("click", testYoutubeService);
  elements.selectionServiceTest.addEventListener("click", testSelectionService);
  elements.translationService.addEventListener("change", saveTranslationChoice);
  elements.youtubeTranslationService.addEventListener("change", saveYoutubeTranslationChoice);
  elements.selectionTranslationService.addEventListener("change", saveSelectionTranslationChoice);
  elements.translationPreference.addEventListener("change", saveTranslationPreference);
  elements.aiApiKey.addEventListener("change", saveCurrentApiKey);
  elements.toggleApiKey.addEventListener("click", toggleApiKeyVisibility);
  elements.aiBaseUrl.addEventListener("change", saveProviderBaseUrl);
  elements.fetchProviderModels.addEventListener("click", fetchProviderModels);
  elements.aiModelSearch.addEventListener("input", renderProviderModels);
  elements.aiExpertSearch.addEventListener("input", filterAiExpertDirectory);
  elements.aiExpertGrid.addEventListener("click", handleAiExpertCatalogClick);
  elements.aiProviderList.addEventListener("click", handleProviderListClick);
  elements.aiProviderList.addEventListener("change", handleProviderToggle);
  elements.aiProviderModels.addEventListener("change", handleModelToggle);
  elements.openShortcuts.addEventListener("click", () => chrome.tabs.create({ url: "chrome://extensions/shortcuts" }));
  elements.siteRules.addEventListener("click", removeRule);
  elements.languageRules.addEventListener("click", removeRule);
  elements.floatingBallDisabledHosts.addEventListener("click", removeFloatingBallDisabledHost);
  elements.floatingSiteAdd.addEventListener("click", () => openFloatingSiteEditor());
  elements.floatingSiteBulkToggle.addEventListener("click", () => toggleFloatingSiteBulkMode());
  elements.floatingSiteBulkDone.addEventListener("click", () => toggleFloatingSiteBulkMode(false));
  elements.floatingSiteSelectAll.addEventListener("change", selectAllFloatingSiteRules);
  elements.floatingSiteDeleteSelected.addEventListener("click", deleteSelectedFloatingSiteRules);
  elements.floatingSiteEditor.addEventListener("submit", saveFloatingSiteRule);
  elements.floatingSiteEditorCancel.addEventListener("click", closeFloatingSiteEditor);
}

async function handleSettingChange(control) {
  const key = control.dataset.setting;
  let value = control.type === "checkbox" ? control.checked : control.value;
  if (control.type === "number") {
    const fallback = DEFAULT_SETTINGS[key] ?? 0;
    const parsed = Number(value);
    value = Math.min(Number(control.max) || Infinity, Math.max(Number(control.min) || 0, Number.isFinite(parsed) ? parsed : fallback));
    control.value = String(value);
  }
  currentSettings[key] = value;
  await chrome.storage.sync.set({ [key]: value });
  if (key === "uiLanguage") {
    I18n.setLocale(value);
    I18n.applyDocument(document);
    renderAiExpertOptions();
    renderAiExpertDirectory();
    renderTranslationChoices();
    renderProviderWorkspace();
    renderThemes(currentSettings.translationTheme);
    renderRuleLists();
    renderFloatingBallDisabledHosts();
    syncApiKeyVisibilityButton();
    syncAiAvailability();
    showSaved();
    return;
  }
  if (key === "aiExpert") {
    renderAiExpertDirectory();
    syncAiAvailability();
  }
  if (key === "translationTheme") renderThemePreview(value);
  if (key === "floatingBallEnabled") syncFloatingBallSettingsAvailability();
  if (key === "hoverTranslateTrigger" && value === "custom") {
    await chrome.tabs.create({ url: "chrome://extensions/shortcuts" });
  }
  showSaved();
}

function syncFloatingBallSettingsAvailability() {
  const enabled = currentSettings.floatingBallEnabled === true;
  for (const row of document.querySelectorAll(".floating-ball-option")) {
    row.dataset.disabled = String(!enabled);
    row.setAttribute("aria-disabled", String(!enabled));
    for (const control of row.querySelectorAll("select, input")) control.disabled = !enabled;
  }
}

async function saveTranslationPreference() {
  const translationOnly = elements.translationPreference.value === "translation-only";
  currentSettings.translationOnly = translationOnly;
  await chrome.storage.sync.set({ translationOnly });
  showSaved();
}

function syncAiAvailability() {
  const available = currentSettings.translationService === "ai";
  elements.aiExpert.disabled = !available;
  for (const field of document.querySelectorAll(".ai-only")) {
    field.hidden = false;
    field.dataset.disabled = String(!available);
    field.setAttribute("aria-disabled", String(!available));
  }
  elements.aiExpertHint.textContent = aiExpertDescription(currentSettings.aiExpert)
    || t("settings.expert.hint");
}

function initializeAiProviderSettings() {
  const storedSettings = currentSettings.aiProviderSettings || {};
  let removedNonChatModels = false;
  aiProviderSettings = Object.fromEntries(aiCatalog.map((provider) => {
    const stored = storedSettings[provider.id];
    const isCurrent = provider.id === currentSettings.aiProvider;
    const storedEnabledModels = Array.isArray(stored?.enabledModels)
      ? [...new Set(stored.enabledModels.map(String).filter(Boolean))]
      : (isCurrent && currentSettings.aiModel ? [currentSettings.aiModel] : []);
    const fetchedCatalog = aiProviderModelCatalogs[provider.id];
    const availableModels = Object.prototype.hasOwnProperty.call(aiProviderModelCatalogs, provider.id)
      ? fetchedCatalog || []
      : provider.models || [];
    const modelById = new Map(availableModels
      .filter((model) => model?.id)
      .map((model) => [String(model.id), model]));
    const enabledModels = storedEnabledModels.filter((modelId) => (
      modelById.has(modelId) && isTranslationModel(modelById.get(modelId))
    ));
    if (enabledModels.length !== storedEnabledModels.length) removedNonChatModels = true;
    return [provider.id, {
      enabled: typeof stored?.enabled === "boolean" ? stored.enabled : isCurrent,
      baseUrl: normalizeBaseUrl(stored?.baseUrl),
      enabledModels,
    }];
  }));
  currentSettings.aiProviderSettings = aiProviderSettings;
  selectedProviderId = aiCatalog.some((provider) => provider.id === currentSettings.aiProvider)
    ? currentSettings.aiProvider
    : aiCatalog[0]?.id || "";
  return removedNonChatModels;
}

function renderTranslationChoices() {
  const enabledModels = getEnabledAiModels();
  const fragment = document.createDocumentFragment();
  if (enabledModels.length) {
    const aiGroup = document.createElement("optgroup");
    aiGroup.label = t("service.ai");
    aiGroup.append(...enabledModels.map(({ provider, model }) => {
      const option = document.createElement("option");
      option.value = encodeAiChoice(provider.id, model.id);
      option.textContent = `${provider.label} · ${model.name || model.id}`;
      return option;
    }));
    fragment.append(aiGroup);
  } else if (currentSettings.translationService === "ai") {
    const option = document.createElement("option");
    option.value = "ai-unavailable";
    option.textContent = t("settings.service.noAiModels");
    option.disabled = true;
    fragment.append(option);
  }
  const directGroup = document.createElement("optgroup");
  directGroup.label = t("common.browserDirect");
  for (const service of ["google", "bing"]) {
    const option = document.createElement("option");
    option.value = service;
    option.textContent = t(SERVICES[service]);
    directGroup.append(option);
  }
  fragment.append(directGroup);
  elements.translationService.replaceChildren(fragment);
  elements.translationService.value = getCurrentTranslationChoice(enabledModels);
  renderTranslationServiceIcon();
  renderYoutubeTranslationChoices(enabledModels);
  renderSelectionTranslationChoices(enabledModels);
}

function renderYoutubeTranslationChoices(enabledModels = getEnabledAiModels()) {
  renderScopedTranslationChoices({
    select: elements.youtubeTranslationService,
    value: currentSettings.youtubeTranslationService,
    inheritLabelKey: "settings.youtubeService.inherit",
    machineLabelKey: "settings.youtubeService.machine",
    renderIcon: renderYoutubeTranslationServiceIcon,
    enabledModels,
  });
}

function renderSelectionTranslationChoices(enabledModels = getEnabledAiModels()) {
  renderScopedTranslationChoices({
    select: elements.selectionTranslationService,
    value: currentSettings.selectionTranslationService,
    inheritLabelKey: "settings.selectionService.inherit",
    machineLabelKey: "settings.selectionService.machine",
    renderIcon: renderSelectionTranslationServiceIcon,
    enabledModels,
  });
}

function renderScopedTranslationChoices({
  select,
  value,
  inheritLabelKey,
  machineLabelKey,
  renderIcon,
  enabledModels,
}) {
  const fragment = document.createDocumentFragment();
  const inherit = document.createElement("option");
  inherit.value = "inherit";
  inherit.textContent = t(inheritLabelKey);
  fragment.append(inherit);

  if (enabledModels.length) {
    const aiGroup = document.createElement("optgroup");
    aiGroup.label = t("service.ai");
    aiGroup.append(...enabledModels.map(({ provider, model }) => {
      const option = document.createElement("option");
      option.value = encodeAiChoice(provider.id, model.id);
      option.textContent = `${provider.label} · ${model.name || model.id}`;
      return option;
    }));
    fragment.append(aiGroup);
  }

  const directGroup = document.createElement("optgroup");
  directGroup.label = t(machineLabelKey);
  for (const service of ["google", "bing"]) {
    const option = document.createElement("option");
    option.value = service;
    option.textContent = t(SERVICES[service]);
    directGroup.append(option);
  }
  fragment.append(directGroup);
  select.replaceChildren(fragment);
  select.value = value || "inherit";
  renderIcon();
}

function renderProviderWorkspace() {
  elements.aiProviderList.replaceChildren(...aiCatalog.map((provider) => {
    const setting = aiProviderSettings[provider.id];
    const row = document.createElement("div");
    row.className = "provider-row";
    row.dataset.selected = String(provider.id === selectedProviderId);
    const select = document.createElement("button");
    select.type = "button";
    select.className = "provider-select";
    select.dataset.providerId = provider.id;
    select.title = provider.label;
    const icon = createProviderIcon(provider.id, "provider-list-icon");
    const copy = document.createElement("span");
    copy.className = "provider-select-copy";
    const name = document.createElement("strong");
    name.textContent = provider.label;
    const count = document.createElement("small");
    count.textContent = t("settings.providers.modelCount", { count: setting.enabledModels.length });
    copy.append(name, count);
    select.append(...(icon ? [icon, copy] : [copy]));
    const toggle = document.createElement("label");
    toggle.className = "switch";
    toggle.title = `${provider.label} · ${t(setting.enabled ? "settings.providers.enabled" : "settings.providers.disabled")}`;
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = setting.enabled;
    input.dataset.providerToggle = provider.id;
    input.setAttribute("aria-label", `${provider.label} · ${t(setting.enabled ? "settings.providers.enabled" : "settings.providers.disabled")}`);
    const track = document.createElement("span");
    track.className = "switch-track";
    toggle.append(input, track);
    row.append(select, toggle);
    return row;
  }));
  renderSelectedProvider();
}

function renderSelectedProvider() {
  const provider = getSelectedProvider();
  if (!provider) return;
  const setting = aiProviderSettings[provider.id];
  syncDecorativeIcon(elements.providerConfigIcon, ProviderBranding?.iconPath(provider.id) || "");
  elements.providerConfigTitle.textContent = provider.label;
  elements.providerConfigStatus.textContent = t("settings.providers.modelCount", { count: setting.enabledModels.length });
  elements.providerConfigState.textContent = t(setting.enabled ? "settings.providers.enabled" : "settings.providers.disabled");
  elements.providerConfigState.dataset.enabled = String(setting.enabled);
  elements.aiBaseUrl.value = setting.baseUrl || provider.defaultBaseUrl || "";
  elements.aiBaseUrl.placeholder = provider.defaultBaseUrl || "https://api.example.com/v1";
  elements.aiModelSearch.value = "";
  setModelFeedback("", "");
  syncApiKeyField();
  syncApiKeyVisibilityButton();
  renderProviderModels();
}

function renderProviderModels() {
  const provider = getSelectedProvider();
  if (!provider) return;
  const setting = aiProviderSettings[provider.id];
  const query = normalizeSearch(elements.aiModelSearch.value);
  const models = getProviderModels(provider.id);
  const filtered = models.filter((model) => !query || normalizeSearch(`${model.name} ${model.id}`).includes(query));
  elements.providerModelCount.textContent = t("settings.models.count", {
    enabled: setting.enabledModels.length,
    total: models.length,
  });
  if (!filtered.length) {
    const empty = document.createElement("div");
    empty.className = "provider-model-empty";
    empty.textContent = models.length ? t("settings.models.noResults") : t("settings.models.empty");
    elements.aiProviderModels.replaceChildren(empty);
    return;
  }
  elements.aiProviderModels.replaceChildren(...filtered.map((model) => {
    const row = document.createElement("label");
    row.className = "provider-model-row";
    const input = document.createElement("input");
    input.type = "checkbox";
    input.checked = setting.enabledModels.includes(model.id);
    input.dataset.modelId = model.id;
    const copy = document.createElement("span");
    copy.className = "provider-model-copy";
    const name = document.createElement("strong");
    name.textContent = model.name || model.id;
    const id = document.createElement("small");
    id.textContent = model.id;
    copy.append(name, id);
    row.append(input, copy);
    return row;
  }));
}

function syncApiKeyField() {
  const providerId = selectedProviderId;
  elements.aiApiKey.value = aiProviderKeys[providerId] || "";
  elements.aiApiKey.placeholder = aiProviderKeys[providerId]
    ? t("settings.apiKey.savedPlaceholder")
    : t("settings.apiKey.placeholder");
}

async function saveCurrentApiKey() {
  const providerId = selectedProviderId;
  const value = elements.aiApiKey.value.trim();
  await persistCurrentApiKey(providerId, value);
  showSaved(value ? t("settings.apiKey.saved") : t("settings.apiKey.cleared"));
}

async function persistCurrentApiKey(providerId = selectedProviderId, value = elements.aiApiKey.value.trim()) {
  aiProviderKeys = { ...aiProviderKeys };
  if (value) aiProviderKeys[providerId] = value;
  else delete aiProviderKeys[providerId];
  await chrome.storage.local.set({ aiProviderKeys });
}

function handleProviderListClick(event) {
  const button = event.target.closest("button[data-provider-id]");
  if (!button) return;
  selectedProviderId = button.dataset.providerId;
  renderProviderWorkspace();
}

async function handleProviderToggle(event) {
  const input = event.target.closest("input[data-provider-toggle]");
  if (!input) return;
  const providerId = input.dataset.providerToggle;
  aiProviderSettings[providerId].enabled = input.checked;
  await saveAiProviderSettings();
  renderProviderWorkspace();
  showSaved();
}

async function handleModelToggle(event) {
  const input = event.target.closest("input[data-model-id]");
  if (!input) return;
  const setting = aiProviderSettings[selectedProviderId];
  const enabledModels = new Set(setting.enabledModels);
  if (input.checked) enabledModels.add(input.dataset.modelId);
  else enabledModels.delete(input.dataset.modelId);
  setting.enabledModels = [...enabledModels];
  await saveAiProviderSettings();
  renderProviderWorkspace();
  showSaved();
}

async function saveAiProviderSettings() {
  currentSettings.aiProviderSettings = structuredClone(aiProviderSettings);
  await chrome.storage.sync.set({ aiProviderSettings: currentSettings.aiProviderSettings });
  await ensureActiveAiSelection();
  await ensureYoutubeAiSelection();
  await ensureSelectionAiSelection();
  renderTranslationChoices();
  syncAiAvailability();
}

async function ensureActiveAiSelection() {
  if (currentSettings.translationService !== "ai") return;
  const enabledModels = getEnabledAiModels();
  const active = enabledModels.some(({ provider, model }) => (
    provider.id === currentSettings.aiProvider && model.id === currentSettings.aiModel
  ));
  if (active || !enabledModels.length) return;
  currentSettings.aiProvider = enabledModels[0].provider.id;
  currentSettings.aiModel = enabledModels[0].model.id;
  await chrome.storage.sync.set({ aiProvider: currentSettings.aiProvider, aiModel: currentSettings.aiModel });
}

async function ensureYoutubeAiSelection() {
  await ensureScopedAiSelection("youtubeTranslationService");
}

async function ensureSelectionAiSelection() {
  await ensureScopedAiSelection("selectionTranslationService");
}

async function ensureScopedAiSelection(settingKey) {
  const value = String(currentSettings[settingKey] || "inherit");
  const choice = parseTranslationChoice(value);
  if (value === "inherit" || ["google", "bing"].includes(choice?.service)) return;
  if (choice?.service === "ai") {
    const enabled = getEnabledAiModels().some(({ provider, model }) => (
      provider.id === choice.provider && model.id === choice.model
    ));
    if (enabled) return;
  }
  currentSettings[settingKey] = "inherit";
  await chrome.storage.sync.set({ [settingKey]: "inherit" });
}

async function saveTranslationChoice() {
  const choice = parseTranslationChoice(elements.translationService.value);
  if (!choice) return;
  if (choice.service === "ai") {
    currentSettings.translationService = "ai";
    currentSettings.aiProvider = choice.provider;
    currentSettings.aiModel = choice.model;
    await chrome.storage.sync.set({
      translationService: "ai",
      aiProvider: choice.provider,
      aiModel: choice.model,
    });
  } else {
    currentSettings.translationService = choice.service;
    await chrome.storage.sync.set({ translationService: choice.service });
  }
  renderTranslationChoices();
  syncAiAvailability();
  showSaved();
}

async function saveYoutubeTranslationChoice() {
  await saveScopedTranslationChoice(
    elements.youtubeTranslationService,
    "youtubeTranslationService",
    renderYoutubeTranslationServiceIcon,
  );
}

async function saveSelectionTranslationChoice() {
  await saveScopedTranslationChoice(
    elements.selectionTranslationService,
    "selectionTranslationService",
    renderSelectionTranslationServiceIcon,
  );
}

async function saveScopedTranslationChoice(select, settingKey, renderIcon) {
  const value = select.value;
  if (value !== "inherit" && !parseTranslationChoice(value)) return;
  currentSettings[settingKey] = value;
  await chrome.storage.sync.set({ [settingKey]: value });
  renderIcon();
  showSaved();
}

async function saveProviderBaseUrl() {
  const baseUrl = await persistProviderBaseUrl();
  if (baseUrl == null) return;
  showSaved();
}

async function persistProviderBaseUrl() {
  const provider = getSelectedProvider();
  if (!provider) return null;
  const entered = normalizeBaseUrl(elements.aiBaseUrl.value);
  const baseUrl = entered || provider.defaultBaseUrl || "";
  if (!isHttpUrl(baseUrl) || !(await ensureBaseUrlPermission(baseUrl))) {
    aiProviderSettings[provider.id].baseUrl = "";
    currentSettings.aiProviderSettings = structuredClone(aiProviderSettings);
    await chrome.storage.sync.set({ aiProviderSettings: currentSettings.aiProviderSettings });
    elements.aiBaseUrl.value = provider.defaultBaseUrl || "";
    setModelFeedback(t("settings.baseUrl.permissionDenied"), "error");
    return null;
  }
  aiProviderSettings[provider.id].baseUrl = baseUrl === normalizeBaseUrl(provider.defaultBaseUrl) ? "" : baseUrl;
  currentSettings.aiProviderSettings = structuredClone(aiProviderSettings);
  await chrome.storage.sync.set({ aiProviderSettings: currentSettings.aiProviderSettings });
  return baseUrl;
}

async function fetchProviderModels() {
  const provider = getSelectedProvider();
  if (!provider) return;
  await persistCurrentApiKey();
  const baseUrl = await persistProviderBaseUrl();
  if (!baseUrl) return;
  elements.fetchProviderModels.disabled = true;
  setModelFeedback(t("settings.models.fetching"), "");
  const response = await chrome.runtime.sendMessage({
    type: "LIGHT_TRANSLATE_AI_MODELS",
    payload: { provider: provider.id, baseUrl },
  }).catch(() => null);
  elements.fetchProviderModels.disabled = false;
  if (!response?.ok) {
    setModelFeedback(t("settings.models.fetchFailed", { message: response?.error?.message || t("health.unavailable") }), "error");
    return;
  }
  aiProviderModelCatalogs = { ...aiProviderModelCatalogs, [provider.id]: response.data.models };
  await chrome.storage.local.set({ aiProviderModelCatalogs });
  const availableModelIds = new Set(response.data.models.map((model) => model.id));
  const setting = aiProviderSettings[provider.id];
  const enabledModels = setting.enabledModels.filter((modelId) => availableModelIds.has(modelId));
  if (enabledModels.length !== setting.enabledModels.length) {
    setting.enabledModels = enabledModels;
    await saveAiProviderSettings();
  }
  setModelFeedback(t("settings.models.fetched", { count: response.data.models.length }), "success");
  renderProviderModels();
}

function getSelectedProvider() {
  return aiCatalog.find((provider) => provider.id === selectedProviderId) || null;
}

function getProviderModels(providerId) {
  const provider = aiCatalog.find((item) => item.id === providerId);
  const source = Object.prototype.hasOwnProperty.call(aiProviderModelCatalogs, providerId)
    ? aiProviderModelCatalogs[providerId] || []
    : provider?.models || [];
  const models = new Map();
  for (const model of source) {
    if (isTranslationModel(model) && !models.has(model.id)) {
      models.set(model.id, { id: String(model.id), name: String(model.name || model.id), kind: "chat" });
    }
  }
  return [...models.values()].sort((a, b) => a.name.localeCompare(b.name));
}

function isTranslationModel(model) {
  const id = String(model?.id || "");
  if (!id) return false;
  return !NON_CHAT_MODEL_MARKER.test(`${id} ${String(model?.name || id)}`);
}

function getEnabledAiModels() {
  return aiCatalog.flatMap((provider) => {
    const setting = aiProviderSettings[provider.id];
    if (!setting?.enabled) return [];
    const modelById = new Map(getProviderModels(provider.id).map((model) => [model.id, model]));
    return setting.enabledModels
      .map((modelId) => modelById.get(modelId))
      .filter(Boolean)
      .map((model) => ({ provider, model }));
  });
}

function getCurrentTranslationChoice(enabledModels = getEnabledAiModels()) {
  if (["google", "bing"].includes(currentSettings.translationService)) return currentSettings.translationService;
  const active = enabledModels.find(({ provider, model }) => (
    provider.id === currentSettings.aiProvider && model.id === currentSettings.aiModel
  ));
  return active ? encodeAiChoice(active.provider.id, active.model.id) : "ai-unavailable";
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

function renderTranslationServiceIcon() {
  syncDecorativeIcon(elements.translationServiceIcon, translationChoiceIconPath(elements.translationService.value));
}

function renderYoutubeTranslationServiceIcon() {
  renderScopedTranslationServiceIcon(elements.youtubeTranslationService, elements.youtubeTranslationServiceIcon);
}

function renderSelectionTranslationServiceIcon() {
  renderScopedTranslationServiceIcon(elements.selectionTranslationService, elements.selectionTranslationServiceIcon);
}

function renderScopedTranslationServiceIcon(select, icon) {
  const value = select.value === "inherit"
    ? getCurrentTranslationChoice()
    : select.value;
  syncDecorativeIcon(icon, translationChoiceIconPath(value));
}

function translationChoiceIconPath(value) {
  const choice = parseTranslationChoice(value);
  if (choice?.service === "ai") return ProviderBranding?.iconPath(choice.provider) || "";
  return ["google", "bing"].includes(choice?.service) ? `../assets/service-${choice.service}.svg` : "";
}

function createProviderIcon(providerId, className) {
  const src = ProviderBranding?.iconPath(providerId) || "";
  if (!src) return null;
  const icon = document.createElement("img");
  icon.className = className;
  icon.alt = "";
  icon.setAttribute("aria-hidden", "true");
  syncDecorativeIcon(icon, src);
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

function normalizeBaseUrl(value) {
  const raw = String(value || "").trim();
  if (!raw) return "";
  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol)) return raw;
    url.username = "";
    url.password = "";
    url.search = "";
    url.hash = "";
    return `${url.origin}${url.pathname}`.replace(/\/+$/, "");
  } catch {
    return raw;
  }
}

function normalizeSearch(value) {
  return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();
}

function isHttpUrl(value) {
  try {
    return ["http:", "https:"].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

async function ensureBaseUrlPermission(value) {
  try {
    const origin = `${new URL(value).origin}/*`;
    if (await chrome.permissions.contains({ origins: [origin] })) return true;
    return chrome.permissions.request({ origins: [origin] });
  } catch {
    return false;
  }
}

function setModelFeedback(message, state = "") {
  elements.providerModelFeedback.textContent = message;
  elements.providerModelFeedback.dataset.state = state;
}

function toggleApiKeyVisibility() {
  const visible = elements.aiApiKey.type === "text";
  elements.aiApiKey.type = visible ? "password" : "text";
  syncApiKeyVisibilityButton();
}

function syncApiKeyVisibilityButton() {
  const visible = elements.aiApiKey.type === "text";
  elements.toggleApiKey.textContent = t(visible ? "common.hide" : "common.show");
  elements.toggleApiKey.setAttribute("aria-label", t(visible ? "settings.apiKey.hide" : "settings.apiKey.show"));
  elements.toggleApiKey.title = t(visible ? "settings.apiKey.hide" : "settings.apiKey.show");
}

function renderThemes(selectedTheme) {
  const options = THEMES.map(([value, labelKey]) => {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = t(labelKey);
    return option;
  });
  elements.translationTheme.replaceChildren(...options);
  elements.translationTheme.value = selectedTheme;
  renderThemePreview(selectedTheme);
}

function renderThemePreview(selectedTheme) {
  elements.translationPreview.dataset.theme = selectedTheme || "none";
}

function renderRuleLists() {
  renderRules(elements.siteRules, Object.entries(currentSettings.autoTranslateHosts || {}).map(([key, enabled]) => ({
    kind: "site", key, label: key, state: t(enabled ? "settings.rule.always" : "settings.rule.never"),
  })));
  renderRules(elements.languageRules, Object.entries(currentSettings.autoTranslateLanguages || {})
    .filter(([, enabled]) => enabled === true)
    .map(([key]) => ({ kind: "language", key, label: I18n.languageLabel(key) || key, state: t("settings.rule.auto") })));
}

function renderRules(container, rules) {
  if (!rules.length) {
    const empty = document.createElement("div");
    empty.className = "rule-empty";
    empty.textContent = t("settings.rule.empty");
    container.replaceChildren(empty);
    return;
  }
  container.replaceChildren(...rules.map((rule) => {
    const row = document.createElement("div");
    row.className = "rule-chip";
    const label = document.createElement("span");
    label.textContent = rule.label;
    const state = document.createElement("em");
    state.textContent = rule.state;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.title = t("settings.rule.delete", { label: rule.label });
    remove.dataset.ruleKind = rule.kind;
    remove.dataset.ruleKey = rule.key;
    row.append(label, state, remove);
    return row;
  }));
}

function renderFloatingBallDisabledHosts() {
  const rules = Object.entries(currentSettings.floatingBallDisabledHosts || {})
    .filter(([, disabled]) => disabled === true)
    .map(([rule]) => rule)
    .sort((left, right) => left.localeCompare(right));
  elements.floatingSiteBulkBar.hidden = !floatingSiteBulkMode;
  elements.floatingSiteBulkToggle.textContent = t(floatingSiteBulkMode
    ? "settings.floating.disabledSite.exitBulk"
    : "settings.floating.disabledSite.bulk");
  elements.floatingSiteBulkToggle.disabled = !rules.length;
  elements.floatingSiteSelectAll.checked = false;
  elements.floatingSiteDeleteSelected.disabled = true;
  if (!rules.length) {
    const empty = document.createElement("div");
    empty.className = "floating-site-empty";
    empty.textContent = t("settings.floating.disabledSite.empty");
    elements.floatingBallDisabledHosts.replaceChildren(empty);
    if (floatingSiteBulkMode) toggleFloatingSiteBulkMode(false);
    return;
  }
  elements.floatingBallDisabledHosts.replaceChildren(...rules.map((rule) => {
    const row = document.createElement("div");
    row.className = "floating-site-row";
    row.dataset.bulk = String(floatingSiteBulkMode);
    const select = document.createElement("input");
    select.type = "checkbox";
    select.className = "floating-site-select";
    select.hidden = !floatingSiteBulkMode;
    select.value = rule;
    select.setAttribute("aria-label", t("settings.floating.disabledSite.selectRule", { rule }));
    select.addEventListener("change", syncFloatingSiteBulkSelection);
    const label = document.createElement("span");
    label.textContent = rule;
    label.title = rule;
    const actions = document.createElement("span");
    actions.className = "floating-site-row-actions";
    actions.hidden = floatingSiteBulkMode;
    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = t("common.edit");
    edit.dataset.floatingSiteAction = "edit";
    edit.dataset.rule = rule;
    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = t("common.delete");
    remove.dataset.floatingSiteAction = "delete";
    remove.dataset.rule = rule;
    actions.append(edit, remove);
    row.append(select, label, actions);
    return row;
  }));
}

async function removeFloatingBallDisabledHost(event) {
  const button = event.target.closest("button[data-floating-site-action]");
  if (!button) return;
  if (button.dataset.floatingSiteAction === "edit") {
    openFloatingSiteEditor(button.dataset.rule || "");
    return;
  }
  const hosts = { ...(currentSettings.floatingBallDisabledHosts || {}) };
  delete hosts[button.dataset.rule];
  currentSettings.floatingBallDisabledHosts = hosts;
  await chrome.storage.sync.set({ floatingBallDisabledHosts: hosts });
  renderFloatingBallDisabledHosts();
  showSaved(t("settings.floating.disabledSite.removed"));
}

function openFloatingSiteEditor(rule = "") {
  floatingSiteEditorKey = rule;
  elements.floatingSitePattern.value = rule;
  elements.floatingSiteEditorFeedback.hidden = true;
  elements.floatingSiteEditor.hidden = false;
  elements.floatingSitePattern.focus();
  elements.floatingSitePattern.select();
}

function closeFloatingSiteEditor() {
  floatingSiteEditorKey = "";
  elements.floatingSitePattern.value = "";
  elements.floatingSiteEditorFeedback.hidden = true;
  elements.floatingSiteEditor.hidden = true;
}

async function saveFloatingSiteRule(event) {
  event.preventDefault();
  const rule = normalizeFloatingSiteRule(elements.floatingSitePattern.value);
  if (!rule) {
    elements.floatingSiteEditorFeedback.textContent = t("settings.floating.disabledSite.invalid");
    elements.floatingSiteEditorFeedback.hidden = false;
    return;
  }
  const editing = Boolean(floatingSiteEditorKey);
  const rules = { ...(currentSettings.floatingBallDisabledHosts || {}) };
  if (floatingSiteEditorKey && floatingSiteEditorKey !== rule) delete rules[floatingSiteEditorKey];
  rules[rule] = true;
  currentSettings.floatingBallDisabledHosts = rules;
  await chrome.storage.sync.set({ floatingBallDisabledHosts: rules });
  closeFloatingSiteEditor();
  renderFloatingBallDisabledHosts();
  showSaved(t(editing ? "settings.floating.disabledSite.updated" : "settings.floating.disabledSite.added"));
}

function normalizeFloatingSiteRule(value) {
  const rule = String(value || "").trim().replace(/\s+/g, "").slice(0, 300);
  return ["__proto__", "prototype", "constructor"].includes(rule.toLowerCase()) ? "" : rule;
}

function toggleFloatingSiteBulkMode(force) {
  floatingSiteBulkMode = typeof force === "boolean" ? force : !floatingSiteBulkMode;
  if (floatingSiteBulkMode) closeFloatingSiteEditor();
  renderFloatingBallDisabledHosts();
}

function selectAllFloatingSiteRules() {
  for (const input of elements.floatingBallDisabledHosts.querySelectorAll(".floating-site-select")) {
    input.checked = elements.floatingSiteSelectAll.checked;
  }
  syncFloatingSiteBulkSelection();
}

function syncFloatingSiteBulkSelection() {
  const inputs = [...elements.floatingBallDisabledHosts.querySelectorAll(".floating-site-select")];
  const selected = inputs.filter((input) => input.checked);
  elements.floatingSiteSelectAll.checked = Boolean(inputs.length && selected.length === inputs.length);
  elements.floatingSiteSelectAll.indeterminate = Boolean(selected.length && selected.length < inputs.length);
  elements.floatingSiteDeleteSelected.disabled = !selected.length;
}

async function deleteSelectedFloatingSiteRules() {
  const selected = [...elements.floatingBallDisabledHosts.querySelectorAll(".floating-site-select:checked")]
    .map((input) => input.value);
  if (!selected.length) return;
  const rules = { ...(currentSettings.floatingBallDisabledHosts || {}) };
  for (const rule of selected) delete rules[rule];
  currentSettings.floatingBallDisabledHosts = rules;
  await chrome.storage.sync.set({ floatingBallDisabledHosts: rules });
  renderFloatingBallDisabledHosts();
  showSaved(t("settings.floating.disabledSite.removedSelected", { count: selected.length }));
}

async function removeRule(event) {
  const button = event.target.closest("button[data-rule-kind]");
  if (!button) return;
  const storageKey = button.dataset.ruleKind === "site" ? "autoTranslateHosts" : "autoTranslateLanguages";
  const rules = { ...(currentSettings[storageKey] || {}) };
  delete rules[button.dataset.ruleKey];
  currentSettings[storageKey] = rules;
  await chrome.storage.sync.set({ [storageKey]: rules });
  renderRuleLists();
  showSaved(t("settings.rule.deleted"));
}

async function testCurrentService() {
  const choice = parseTranslationChoice(getCurrentTranslationChoice()) || {
    service: currentSettings.translationService || DEFAULT_SETTINGS.translationService,
  };
  await testTranslationChoice(choice, elements.serviceTest, "settings.service.test");
}

async function testYoutubeService() {
  await testScopedService("youtubeTranslationService", elements.youtubeServiceTest, "settings.youtubeService.test");
}

async function testSelectionService() {
  await testScopedService("selectionTranslationService", elements.selectionServiceTest, "settings.selectionService.test");
}

async function testScopedService(settingKey, button, idleLabelKey) {
  const selected = currentSettings[settingKey] === "inherit"
    ? getCurrentTranslationChoice()
    : currentSettings[settingKey];
  const choice = parseTranslationChoice(selected) || {
    service: currentSettings.translationService || DEFAULT_SETTINGS.translationService,
    provider: currentSettings.aiProvider,
    model: currentSettings.aiModel,
  };
  await testTranslationChoice(choice, button, idleLabelKey);
}

async function testTranslationChoice(choice, button, idleLabelKey) {
  const enabledModel = choice.service === "ai"
    ? getEnabledAiModels().find(({ provider, model }) => provider.id === choice.provider && model.id === choice.model)
    : null;
  const label = enabledModel
    ? `${enabledModel.provider.label} · ${enabledModel.model.name || enabledModel.model.id}`
    : (SERVICES[choice.service] ? t(SERVICES[choice.service]) : choice.service);
  button.disabled = true;
  button.setAttribute("aria-busy", "true");
  button.textContent = t("settings.service.testRunning");
  const response = await chrome.runtime.sendMessage({
    type: "LIGHT_TRANSLATE_TEST",
    payload: {
      service: choice.service,
      aiProvider: choice.provider,
      aiModel: choice.model,
    },
  }).catch(() => null);
  button.disabled = false;
  button.removeAttribute("aria-busy");
  button.textContent = t(idleLabelKey);
  if (!response?.ok) {
    const detail = String(response?.error?.message || t("health.unavailable")).slice(0, 160);
    showSaved(`${t("settings.service.testFailed")} · ${detail}`, 5000);
    return;
  }
  const detail = response.data.provider
    ? `${response.data.provider} · ${response.data.model}`
    : t("common.browserDirect");
  showSaved(`${t("settings.service.testSuccess", { service: label })} · ${detail}`, 3000);
}

function bindNavigation() {
  const links = [...document.querySelectorAll("nav a")];
  const sections = new Map(links.map((link) => {
    const id = link.getAttribute("href").slice(1);
    return [id, document.getElementById(id)];
  }).filter(([, section]) => section));
  const legacyTargets = {
    interface: "general",
    translation: "translation-engine",
    interaction: "selection-translation",
  };

  const activate = (requestedId, { updateHistory = false } = {}) => {
    const normalizedId = legacyTargets[requestedId] || requestedId;
    const id = sections.has(normalizedId) ? normalizedId : "general";
    for (const [sectionId, section] of sections) section.hidden = sectionId !== id;
    for (const link of links) link.classList.toggle("active", link.getAttribute("href") === `#${id}`);
    if (updateHistory) history.pushState({ settingsSection: id }, "", `#${id}`);
    window.scrollTo({ top: 0, behavior: "auto" });
  };

  for (const link of links) {
    link.addEventListener("click", (event) => {
      event.preventDefault();
      activate(link.getAttribute("href").slice(1), { updateHistory: true });
    });
  }
  window.addEventListener("popstate", () => activate(location.hash.slice(1)));
  window.addEventListener("hashchange", () => activate(location.hash.slice(1)));
  activate(location.hash.slice(1));
}

function showSaved(message = t("settings.saved"), duration = 1400) {
  elements.saveToast.textContent = message;
  elements.saveToast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => elements.saveToast.classList.remove("visible"), duration);
}
