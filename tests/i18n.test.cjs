const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");

const root = join(__dirname, "..");
const I18n = require("../i18n.js");
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
const optionsHtml = readFileSync(join(root, "options", "options.html"), "utf8");
const popupHtml = readFileSync(join(root, "popup", "popup.html"), "utf8");
const optionsSource = readFileSync(join(root, "options", "options.js"), "utf8");
const runtimeSources = [
  optionsSource,
  readFileSync(join(root, "popup", "popup.js"), "utf8"),
  readFileSync(join(root, "content", "content.js"), "utf8"),
  readFileSync(join(root, "content", "youtube.js"), "utf8"),
  readFileSync(join(root, "background.js"), "utf8"),
];
const buildSource = readFileSync(join(root, "scripts", "build.mjs"), "utf8");

test("runtime translations support Chinese, English, interpolation, and locale normalization", () => {
  I18n.setLocale("zh_CN");
  assert.equal(I18n.getLocale(), "zh-CN");
  assert.equal(I18n.t("settings.interface.title"), "界面语言");
  assert.equal(I18n.t("health.connecting", { service: "OpenAI" }), "正在连接 OpenAI");
  assert.equal(I18n.t("settings.footer.tagline"), "轻译 · 轻量双语阅读工具");
  assert.equal(I18n.t("settings.footer.storage"), "隐私优先 · 请求直达所选服务");

  I18n.setLocale("en-US");
  assert.equal(I18n.getLocale(), "en");
  assert.equal(I18n.t("settings.interface.title"), "Interface language");
  assert.equal(I18n.t("health.connecting", { service: "OpenAI" }), "Connecting to OpenAI");
  assert.equal(I18n.t("settings.footer.tagline"), "Qingyi · Lightweight bilingual reading");
  assert.equal(I18n.t("settings.footer.storage"), "Privacy first · Direct to your chosen service");
});

test("document translation exposes the resolved locale for locale-aware CSS", () => {
  const doc = {
    documentElement: {},
    querySelectorAll: () => [],
    querySelector: () => null,
    title: "",
  };

  I18n.setLocale("en-US");
  I18n.applyDocument(doc);
  assert.equal(doc.documentElement.lang, "en");
  assert.equal(doc.documentElement.dir, "ltr");

  I18n.setLocale("zh_CN");
  I18n.applyDocument(doc);
  assert.equal(doc.documentElement.lang, "zh-CN");
});

test("popup v1.1 messages exist in both locales, including runtime-only platform variants", () => {
  const requiredKeys = [
    "popup.quickCard.aria",
    "popup.aria.summary",
    "popup.siteRule.title",
    "popup.siteRule.homeTitle",
    "popup.siteRule.follow",
    "popup.siteRule.always",
    "popup.siteRule.never",
    "popup.siteRule.followShort",
    "popup.siteRule.alwaysShort",
    "popup.siteRule.neverShort",
    "popup.siteRule.unsupported",
    "popup.siteRule.unsupportedShort",
    "popup.autoQuick.title",
    "popup.autoQuick.homeTitle",
    "popup.autoQuick.none",
    "popup.autoQuick.one",
    "popup.autoQuick.many",
    "popup.autoQuick.close",
    "popup.autoQuick.autoSection",
    "popup.autoQuick.quickSection",
    "popup.autoQuick.detectingLanguage",
    "popup.autoQuick.languageUnavailable",
    "popup.autoQuick.autoAll",
    "popup.autoQuick.globalOn",
    "popup.autoQuick.triggerMethod",
    "popup.autoQuick.triggerBehavior",
    "popup.autoQuick.reset",
    "popup.autoQuick.resetQuestion",
    "popup.autoQuick.confirmReset",
    "popup.autoQuick.resetDone",
    "popup.autoQuick.shortcutOpenFailed",
    "popup.language.shortSimplifiedChinese",
    "popup.language.shortTraditionalChinese",
    "popup.hover.altMac",
    "popup.hover.altWindows",
    "popup.selection.altMac",
    "popup.selection.altWindows",
    "popup.settings.openFailed",
    "popup.save.failed",
    "popup.model.fallback",
    "popup.model.apiKeyRequired",
    "popup.model.setupRequired",
    "popup.model.setupAction",
    "popup.model.setupActionAria",
    "popup.page.restore",
    "popup.page.retry",
    "popup.page.errorFallback",
  ];

  for (const key of requiredKeys) {
    assert.ok(I18n.hasMessage(key, "zh-CN"), `missing zh-CN popup v1.1 message: ${key}`);
    assert.ok(I18n.hasMessage(key, "en"), `missing English popup v1.1 message: ${key}`);
  }

  I18n.setLocale("zh-CN");
  assert.equal(I18n.t("popup.autoQuick.many", { count: 3 }), "3 项已开启");
  assert.equal(I18n.t("popup.model.fallback", { model: "gpt-test" }), "原模型不可用，已切换为 gpt-test");
  assert.equal(I18n.t("popup.model.apiKeyRequired", { provider: "DeepSeek" }), "请先为 DeepSeek 配置 API Key");
  assert.equal(I18n.t("popup.model.setupRequired"), "请先设置 AI 翻译服务");
  assert.equal(I18n.t("popup.model.setupAction"), "设置 AI 服务");
  assert.equal(I18n.t("popup.smartOptions.directUnavailable"), "快速翻译不支持智能选项");
  assert.equal(I18n.t("popup.hover.altMac"), "按 Option 触发");
  assert.equal(I18n.t("popup.hover.altWindows"), "按 Alt 触发");
  assert.equal(I18n.t("popup.language.alwaysNamed", { language: I18n.languageLabel("en") }), "自动翻译英语网页");

  I18n.setLocale("en");
  assert.equal(I18n.t("popup.autoQuick.many", { count: 3 }), "3 enabled");
  assert.equal(I18n.t("popup.model.fallback", { model: "gpt-test" }), "Previous model unavailable. Switched to gpt-test.");
  assert.equal(I18n.t("popup.model.apiKeyRequired", { provider: "DeepSeek" }), "Add an API key for DeepSeek first");
  assert.equal(I18n.t("popup.model.setupRequired"), "Set up an AI translation service first");
  assert.equal(I18n.t("popup.model.setupAction"), "Set up AI");
  assert.equal(I18n.t("popup.smartOptions.directUnavailable"), "Unavailable in Quick mode");
  assert.equal(I18n.t("popup.selection.altMac"), "Press Option to trigger");
  assert.equal(I18n.t("popup.selection.altWindows"), "Press Alt to trigger");
  assert.equal(I18n.t("popup.language.alwaysNamed", { language: I18n.languageLabel("en") }), "Auto-translate English pages");
  assert.equal(I18n.t("youtube.translation"), "Translation");
  assert.equal(I18n.t("youtube.turnOn"), "Turn on Qingyi subtitles");

  I18n.setLocale("zh-CN");
  assert.equal(I18n.t("youtube.translation"), "译文");
  assert.equal(I18n.t("youtube.turnOn"), "开启轻译字幕");
});

test("English popup copy stays compact without weakening full menu and ARIA labels", () => {
  I18n.setLocale("en");
  assert.equal(I18n.t("language.autoDetect"), "Auto detect");
  assert.equal(I18n.t("popup.target"), "Target");
  assert.equal(I18n.t("popup.mode.ai"), "AI");
  assert.equal(I18n.t("popup.mode.direct"), "Quick");
  assert.equal(I18n.t("popup.language.shortSimplifiedChinese"), "Chinese (S)");
  assert.equal(I18n.t("popup.language.shortTraditionalChinese"), "Chinese (T)");
  assert.equal(I18n.t("popup.model.apiKeyRequired", { provider: "OpenAI" }), "Add an API key for OpenAI first");
  assert.equal(I18n.t("popup.model.setupAction"), "Set up AI");
  assert.equal(I18n.t("settings.apiKey.requiredForAi", { provider: "OpenAI" }), "Add an API key for OpenAI before enabling AI translation.");
  assert.equal(I18n.t("popup.smartOptions.summary", { expert: "General", context: I18n.t("popup.smartOptions.contextOn") }), "General · Context on");
  assert.equal(I18n.t("popup.siteRule.homeTitle"), "Site translation");
  assert.equal(I18n.t("popup.siteRule.title"), "Translation rule for this site");
  assert.equal(I18n.t("popup.siteRule.unsupportedShort"), "Unavailable");
  assert.equal(I18n.t("popup.autoQuick.homeTitle"), "Auto & shortcuts");
  assert.equal(I18n.t("popup.autoQuick.title"), "Automatic & quick translation");
  assert.equal(I18n.t("popup.autoQuick.autoAll"), "Auto-translate pages");
  assert.equal(I18n.t("popup.autoQuick.globalOn"), "Global");
  assert.equal(I18n.t("popup.translatePage"), "Translate this page");
  assert.equal(I18n.t("popup.page.unsupported"), "Can't translate this page");
  assert.equal(I18n.t("popup.page.refresh"), "Refresh page to continue");
  assert.equal(I18n.t("popup.page.restore"), "Restore source text");
  assert.equal(I18n.t("popup.page.translated"), "Show source text");
  assert.equal(I18n.t("popup.page.hidden"), "Show translation");
  assert.equal(I18n.t("popup.page.retry"), "Retry translation");
  assert.equal(I18n.t("popup.page.continue"), "Continue translation");
  assert.equal(
    I18n.t("popup.aria.summary", { title: I18n.t("popup.siteRule.title"), summary: I18n.t("popup.siteRule.unsupported") }),
    "Translation rule for this site, Not available on this page",
  );

  I18n.setLocale("zh-CN");
  assert.equal(I18n.t("popup.siteRule.homeTitle"), "本网站翻译规则");
  assert.equal(I18n.t("popup.autoQuick.homeTitle"), "自动与快捷翻译");
  assert.equal(I18n.t("popup.page.unsupported"), "当前页面不可翻译");
  assert.equal(I18n.t("popup.language.shortSimplifiedChinese"), "简体中文");
  assert.equal(I18n.t("popup.language.shortTraditionalChinese"), "繁體中文");
});

test("subtitle translation service copy exists in both locales", () => {
  const keys = [
    "settings.youtubeService.label",
    "settings.youtubeService.hint",
    "settings.youtubeService.inherit",
    "settings.youtubeService.machine",
    "settings.youtubeService.test",
    "settings.youtubeAiSubtitle.label",
    "settings.youtubeAiSubtitle.hint",
    "settings.youtubeAiSubtitle.auto",
    "settings.youtubeAiSubtitle.openai",
    "settings.youtubeAiSubtitle.groq",
    "youtube.ai.generate",
    "youtube.ai.generating",
    "youtube.ai.translating",
    "youtube.ai.failed",
    "youtube.ai.missingApiKey",
  ];
  for (const locale of ["zh-CN", "en"]) {
    for (const key of keys) assert.ok(I18n.hasMessage(key, locale), `missing ${locale} subtitle service message: ${key}`);
  }
});

test("selection translation service copy exists in both locales", () => {
  const keys = [
    "settings.selectionService.label",
    "settings.selectionService.hint",
    "settings.selectionService.inherit",
    "settings.selectionService.machine",
    "settings.selectionService.test",
  ];
  for (const locale of ["zh-CN", "en"]) {
    for (const key of keys) assert.ok(I18n.hasMessage(key, locale), `missing ${locale} selection service message: ${key}`);
  }
});

test("every declarative UI message exists in both runtime dictionaries", () => {
  const sources = [optionsHtml, popupHtml];
  const keys = sources.flatMap((source) => (
    [...source.matchAll(/data-i18n(?:-(?:title|aria-label|placeholder))?="([^"]+)"/g)].map((match) => match[1])
  ));
  for (const key of new Set(keys)) {
    assert.ok(I18n.hasMessage(key, "zh-CN"), `missing zh-CN message: ${key}`);
    assert.ok(I18n.hasMessage(key, "en"), `missing English message: ${key}`);
  }
});

test("every static runtime message exists in both dictionaries", () => {
  const keys = runtimeSources.flatMap((source) => (
    [...source.matchAll(/\bt\(\s*["']([^"']+)["']/g)].map((match) => match[1])
  ));
  for (const key of new Set(keys)) {
    assert.ok(I18n.hasMessage(key, "zh-CN"), `missing zh-CN runtime message: ${key}`);
    assert.ok(I18n.hasMessage(key, "en"), `missing English runtime message: ${key}`);
  }
});

test("popup searchable language pickers retain native select persistence", () => {
  const popupSource = runtimeSources[1];
  assert.match(popupHtml, /id="source-language-trigger"/);
  assert.match(popupHtml, /id="target-language-search"/);
  assert.match(popupSource, /function initializeLanguagePickers\(\)/);
  assert.match(popupSource, /function filterLanguagePicker\(picker\)/);
  assert.match(popupSource, /LANGUAGE_SEARCH_ALIASES/);
  assert.match(popupSource, /picker\.select\.dispatchEvent\(new Event\("change"/);
});

test("settings expose and persist the interface language preference", () => {
  assert.match(optionsHtml, /id="general"/);
  assert.match(optionsHtml, /id="ui-language" data-setting="uiLanguage"/);
  assert.match(optionsHtml, /value="auto"/);
  assert.match(optionsHtml, /value="zh-CN"/);
  assert.match(optionsHtml, /value="en"/);
  assert.match(optionsSource, /uiLanguage:\s*"auto"/);
  assert.match(optionsSource, /I18n\.setLocale\(value\)/);
  assert.match(optionsSource, /chrome\.storage\.sync\.set\(\{ \[key\]: value \}\)/);
});

test("settings sidebar is flat, ordered, and points to unique sections", () => {
  const ids = [...optionsHtml.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
  assert.equal(new Set(ids).size, ids.length, "settings element IDs must be unique");
  const targets = [...optionsHtml.matchAll(/<a[^>]+href="#([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(targets, [
    "general",
    "translation-engine",
    "ai-expert-settings",
    "automation",
    "subtitles",
    "selection-translation",
    "hover-translation",
    "image-translation",
    "floating-ball",
    "shortcuts",
  ]);
  for (const target of targets) assert.ok(ids.includes(target), `missing settings section: ${target}`);
  assert.match(optionsHtml, /id="general">/);
  for (const target of targets.slice(1)) {
    assert.match(optionsHtml, new RegExp(`id="${target}" hidden`));
  }
  assert.match(optionsSource, /section\.hidden = sectionId !== id/);
  assert.match(optionsSource, /history\.pushState\(\{ settingsSection: id \}/);
  assert.match(optionsSource, /window\.addEventListener\("popstate"/);
});

test("image translation settings explain their triggers and AI-only capability in both locales", () => {
  const keys = [
    "settings.nav.imageTranslation",
    "settings.imageSection.title",
    "settings.imageSection.description",
    "settings.image.hoverButton.label",
    "settings.image.hoverButton.hint",
    "settings.image.hoverDelay.label",
    "settings.image.hoverDelay.hint",
    "settings.image.milliseconds",
    "settings.image.translateOnHover.label",
    "settings.image.translateOnHover.hint",
    "settings.image.mangaPageButton.label",
    "settings.image.mangaPageButton.hint",
    "settings.image.mangaSegmentation.label",
    "settings.image.mangaSegmentation.hint",
  ];
  for (const key of keys) {
    assert.ok(I18n.hasMessage(key, "zh-CN"), `missing zh-CN image setting message: ${key}`);
    assert.ok(I18n.hasMessage(key, "en"), `missing English image setting message: ${key}`);
  }

  I18n.setLocale("zh-CN");
  assert.equal(I18n.t("settings.nav.imageTranslation"), "图像 / 漫画");
  assert.match(I18n.t("settings.imageSection.description"), /AI 视觉模型/);
  assert.match(I18n.t("settings.imageSection.description"), /右键菜单.*始终可用/);
  assert.match(I18n.t("settings.image.hoverButton.hint"), /关闭后仍可使用右键菜单或悬停自动翻译/);
  assert.match(I18n.t("settings.image.hoverDelay.hint"), /快捷按钮或开始自动翻译/);

  I18n.setLocale("en");
  assert.equal(I18n.t("settings.nav.imageTranslation"), "Image / Manga");
  assert.match(I18n.t("settings.imageSection.description"), /vision-capable AI model/i);
  assert.match(I18n.t("settings.imageSection.description"), /right-click menu/i);
  assert.match(I18n.t("settings.image.hoverButton.hint"), /does not disable right-click translation or automatic hover translation/i);
  assert.match(I18n.t("settings.image.hoverDelay.hint"), /quick button or starting automatic translation/i);
  I18n.setLocale("zh-CN");
});

test("manifest and build include Chrome locale metadata and the shared runtime", () => {
  assert.equal(manifest.default_locale, "zh_CN");
  assert.equal(manifest.name, "__MSG_extensionName__");
  assert.equal(manifest.description, "__MSG_extensionDescription__");
  assert.ok(manifest.content_scripts.some((entry) => entry.js?.includes("i18n.js")));
  assert.match(buildSource, /"i18n\.js"/);
  assert.match(buildSource, /"_locales"/);
  for (const locale of ["zh_CN", "en"]) {
    const messages = JSON.parse(readFileSync(join(root, "_locales", locale, "messages.json"), "utf8"));
    assert.ok(messages.extensionName?.message);
    assert.ok(messages.extensionDescription?.message);
  }
});
