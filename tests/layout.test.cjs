const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = join(__dirname, "..");
const contentSource = readFileSync(join(root, "content", "content.js"), "utf8");
const contentCss = readFileSync(join(root, "content", "content.css"), "utf8");
const backgroundSource = readFileSync(join(root, "background.js"), "utf8");
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));
const popupSource = readFileSync(join(root, "popup", "popup.js"), "utf8");
const popupHtml = readFileSync(join(root, "popup", "popup.html"), "utf8");
const popupCss = readFileSync(join(root, "popup", "popup.css"), "utf8");
const optionsSource = readFileSync(join(root, "options", "options.js"), "utf8");
const optionsHtml = readFileSync(join(root, "options", "options.html"), "utf8");
const optionsCss = readFileSync(join(root, "options", "options.css"), "utf8");
const providerBrandingSource = readFileSync(join(root, "provider-branding.js"), "utf8");
const buildSource = readFileSync(join(root, "scripts", "build.mjs"), "utf8");
const aiSource = readFileSync(join(root, "ai-translation.mjs"), "utf8");
const aiRuntimeSource = readFileSync(join(root, "ai-translation-runtime.mjs"), "utf8");

function cssRuleBody(css, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return css.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`))?.[1] || "";
}

test("page translation is grouped by text nodes and mounted after the exact source run", () => {
  assert.match(contentSource, /NodeFilter\.SHOW_TEXT/);
  assert.match(contentSource, /findBlockContainer\(textNode, scope\)/);
  assert.match(contentSource, /findTopMostOnlyChildInlineContainer\(textNode, blockContainer\)/);
  assert.match(contentSource, /sameBlockContainer !== blockContainer \|\| startsAfterBlockBoundary/);
  assert.match(contentSource, /anchor\.parentNode\?\.insertBefore\(node, anchor\.nextSibling\)/);
  assert.doesNotMatch(contentSource, /element\.append\(node\)/);
  assert.doesNotMatch(contentSource, /insertAdjacentElement\(\s*["']afterend/);
  assert.doesNotMatch(contentSource, /lyt-translation__mark/);
});

test("page candidate discovery scans the full DOM in time slices and filters after inline nodes are merged", () => {
  const acceptNodeBody = contentSource.match(/acceptNode\(node\) \{([\s\S]*?)return NodeFilter\.FILTER_ACCEPT;/)?.[1] || "";

  assert.doesNotMatch(contentSource, /MAX_PAGE_CANDIDATES/);
  assert.doesNotMatch(contentSource, /slice\(0,\s*1000\)|candidates\.length\s*>=\s*1000/);
  assert.match(contentSource, /async function collectCandidates\(root, \{/);
  assert.match(contentSource, /await walkTextNodesInSlices\(walker/);
  assert.match(contentSource, /function walkTextNodesInSlices\(walker, visit, isCurrent = \(\) => true\)/);
  assert.match(contentSource, /window\.requestIdleCallback\(callback, \{ timeout: 100 \}\)/);
  assert.match(acceptNodeBody, /Core\.normalizeText\(node\.nodeValue\)/);
  assert.doesNotMatch(acceptNodeBody, /parent\.closest\(SKIP_SELECTOR\)/);
  assert.doesNotMatch(acceptNodeBody, /shouldTranslateText/);
  assert.match(contentSource, /shouldTranslateText\(text, \{ minLength: 2, maxLength: Number\.POSITIVE_INFINITY \}\)/);
  assert.match(contentSource, /Core\.mapWithConcurrency\([\s\S]*?Core\.isReliablyTargetLanguage\(candidate\.text/);
  assert.match(contentSource, /const TEXT_LANGUAGE_DETECTION_CONCURRENCY = 8/);
  assert.match(contentSource, /const scanIndex = indexedTextNodes/);
  assert.match(contentSource, /if \(phase === "preparing"\) indexedTextNodes = new WeakSet\(\)/);
});

test("target-language page metadata does not suppress foreign-language blocks", () => {
  const startBody = contentSource.match(
    /async function startPageTranslation[\s\S]*?\n  async function translateCandidateGroup/,
  )?.[0] || "";
  const collectIndex = startBody.indexOf("const scan = await collectCandidates(document");
  const alreadyTargetIndex = startBody.indexOf("targetLanguageCount === eligibleCount");

  assert.ok(collectIndex >= 0);
  assert.ok(alreadyTargetIndex > collectIndex);
  assert.match(startBody, /eligibleCount > 0 && targetLanguageCount === eligibleCount/);
  assert.doesNotMatch(startBody, /document\.documentElement\.lang/);
  assert.match(startBody, /if \(configuredSourceAlreadyInTargetLanguage\(\)\)/);
});

test("root-level notranslate flags do not suppress the whole page like on DeepSeek Platform", () => {
  const hardSkipBlock = contentSource.match(/const SKIP_SELECTOR = \[([\s\S]*?)\]\.join\(","\)/)?.[1] || "";
  const validityBody = contentSource.match(/function isValidTextParent[\s\S]*?\n  function isInlineBox/)?.[0] || "";

  assert.match(hardSkipBlock, /"sider-trans"/);
  assert.match(validityBody, /while \(element && element\.nodeName !== "BODY" && element !== document\.documentElement\)/);
  assert.doesNotMatch(validityBody, /element === document\.body/);
});

test("navigation, headers, footers and buttons are not excluded wholesale", () => {
  const hardSkipBlock = contentSource.match(/const SKIP_SELECTOR = \[([\s\S]*?)\]\.join\(","\)/)?.[1] || "";

  assert.doesNotMatch(hardSkipBlock, /"header"/);
  assert.doesNotMatch(hardSkipBlock, /"footer"/);
  assert.doesNotMatch(hardSkipBlock, /"button"/);
  assert.doesNotMatch(hardSkipBlock, /\[role='navigation'\]/);
  assert.doesNotMatch(contentSource, /LOW_PRIORITY_CONTAINER_SELECTOR/);
  assert.match(contentSource, /isValidTextParent\(parent, validityCache\)/);
  assert.doesNotMatch(hardSkipBlock, /faceplate-screen-reader-content/);
});

test("multiple translation groups can share a block container", () => {
  assert.match(contentSource, /key: textNodes\[0\]/);
  assert.match(contentSource, /const deferredTargets = new Map|let deferredTargets = new Map/);
  assert.match(contentSource, /deferredTargets\.get\(candidate\.blockContainer\)/);
  assert.match(contentSource, /targetCandidates\.add\(candidate\)/);
  assert.match(contentSource, /translations\.set\(candidate\.key, node\)/);
});

test("translated inline links and formatting are rebuilt from the source DOM", () => {
  assert.match(contentSource, /candidate\.inlineTemplates\.set\(marker, inlineContainer\.cloneNode\(true\)\)/);
  assert.match(contentSource, /return `<\$\{marker\}>\$\{rawText\}<\/\$\{marker\}>`/);
  assert.match(contentSource, /buildTranslatedFragment\(candidate, translation\)/);
  assert.match(contentSource, /const clone = template\.cloneNode\(true\)/);
  assert.match(contentSource, /deepestElement\.textContent = part\.text/);
  assert.match(contentCss, /\.lyt-translation a,[\s\S]*pointer-events:\s*auto\s*!important/);
});

test("page translation follows Sider's half-screen viewport prefetch", () => {
  assert.match(contentSource, /const VIEWPORT_PREFETCH_RATIO = 0\.5/);
  assert.match(contentSource, /return window\.innerHeight \* VIEWPORT_PREFETCH_RATIO/);
  assert.match(contentSource, /Core\.isNearViewport\(candidate\.blockContainer\.getBoundingClientRect\(\), window\.innerHeight, prefetchMargin\)/);
  assert.match(contentSource, /rootMargin: `\$\{getViewportPrefetchMargin\(\)\}px 0px`/);
  assert.doesNotMatch(contentSource, /if \(!immediate\.length\) immediate\.push/);
});

test("visible translation batches follow Sider's large-batch uncapped scheduling", () => {
  assert.match(contentSource, /const BATCH_MAX_ITEMS = 30/);
  assert.match(contentSource, /const BATCH_MAX_CHARS = 12000/);
  assert.match(contentSource, /const LAZY_FLUSH_DELAY = 50/);
  assert.match(contentSource, /const DYNAMIC_SCAN_DELAY = 100/);
  assert.match(contentSource, /await Promise\.all\(batches\.map\(async \(batch\) => \{/);
  assert.doesNotMatch(contentSource, /BATCH_CONCURRENCY|mapWithConcurrency\(batches|lazyWork/);
  assert.match(contentSource, /\}, DYNAMIC_SCAN_DELAY\)/);
});

test("scrolling and expanded dynamic content continue translating after page translation starts", () => {
  assert.match(contentSource, /new IntersectionObserver\(/);
  assert.match(contentSource, /queueLazyCandidates\(ready, currentRun\)/);
  assert.match(contentSource, /new MutationObserver\(/);
  assert.match(contentSource, /attributes: true/);
  assert.match(contentSource, /attributeFilter: \["class", "style", "hidden", "open", "aria-expanded"\]/);
  assert.match(contentSource, /characterData: true/);
  assert.match(contentSource, /mutations\.some\(isRelevantDynamicMutation\)/);
  assert.match(contentSource, /let pageTranslationActive = false/);
  assert.match(contentSource, /if \(!pageTranslationActive\) return/);
  assert.match(contentSource, /if \(!pageTranslationActive \|\| !\["translated", "hidden"\]\.includes\(phase\)\) return/);
});

test("dynamic DOM observation is inert when neither page nor automatic translation is active", () => {
  const observerBody = contentSource.match(
    /function observeDynamicContent\(\) \{[\s\S]*?observer\.observe\(document\.body \|\| document\.documentElement/,
  )?.[0] || "";
  const routeIndex = observerBody.indexOf("if (handleRouteChange()) return;");
  const inactiveIndex = observerBody.indexOf("if (!pageTranslationActive && !hasAutomaticTranslationRule()) return;");
  const mutationLoopIndex = observerBody.indexOf("for (const mutation of mutations)");

  assert.ok(routeIndex >= 0);
  assert.ok(inactiveIndex > routeIndex);
  assert.ok(mutationLoopIndex > inactiveIndex);
});

test("hover translation never activates page-wide scrolling translation", () => {
  const startPageBody = contentSource.match(/async function startPageTranslation[\s\S]*?\n  async function translateCandidateGroup/)?.[0] || "";
  const dynamicObserverBody = contentSource.match(/function observeDynamicContent[\s\S]*?\n  function isRelevantDynamicMutation/)?.[0] || "";
  const hoverBody = contentSource.match(/async function translateHoveredParagraph[\s\S]*?\n  function createSelectionUi/)?.[0] || "";

  assert.match(startPageBody, /pageTranslationActive = true/);
  assert.match(startPageBody, /pageTranslationActive = false/);
  assert.match(dynamicObserverBody, /if \(!pageTranslationActive\) \{[\s\S]*?scheduleAutoTranslation\(250\);[\s\S]*?return;/);
  assert.match(hoverBody, /const currentRun = runId/);
  assert.match(hoverBody, /trackPageProgress: pageTranslationActive|const trackPageProgress = pageTranslationActive/);
  assert.doesNotMatch(hoverBody, /\+\+runId/);
  assert.doesNotMatch(hoverBody, /setPhase\(/);
  assert.match(contentSource, /pageTranslationActive,\s*translated: translations\.size/);
  assert.match(backgroundSource, /status\?\.pageTranslationActive === true\s*&& TRANSLATION_VISIBLE_PHASES\.has\(status\?\.phase\)/);
  assert.match(contentSource, /function cancelTranslation\(\) \{\s*pageTranslationActive = false/);
  assert.match(contentSource, /function removeAllTranslations\(\) \{\s*pageTranslationActive = false/);
});

test("translation styling supports block paragraphs and Sider-style short inline runs", () => {
  const bareHostRules = [...contentCss.matchAll(/(?:^|\n)\s*\.lyt-translation\s*\{([\s\S]*?)\}/g)]
    .map((match) => match[1]);
  for (const rule of bareHostRules) {
    assert.doesNotMatch(rule, /(?:flex|width|max-width|min-width|white-space|overflow-wrap|word-break|font|position|float|clear)\s*:/);
  }
  assert.match(contentCss, /light-translate-block\s*\{[\s\S]*display:\s*block\s*!important[\s\S]*margin:\s*4px 0 8px\s*!important/);
  assert.match(contentCss, /light-translate-inline\s*\{[\s\S]*margin-inline-start:\s*4px\s*!important/);
  assert.match(contentSource, /raw\.length <= 15/);
  assert.match(contentSource, /raw\.length <= 3/);
  assert.match(contentCss, /data-lyt-translation-theme="blockquote"[\s\S]*border-left:\s*4px solid/);
});

test("brand logo labels are not translated as page copy", () => {
  assert.match(contentSource, /isBrandLogoText\(textNodes\)/);
  assert.match(contentSource, /firstParent\.closest\("\[aria-label\]"\)/);
  assert.match(contentSource, /\/\\blogo\\b\/iu\.test/);
  assert.match(contentSource, /textNodes\.every\(\(node\) => labelledHost\.contains\(node\)\)/);
});

test("Sider-style mounting discards unchanged text before it can disturb flex layouts", () => {
  assert.match(contentSource, /if \(isUnchangedTranslation\(candidate, translation\)\) \{[\s\S]*node\.remove\(\);[\s\S]*return;/);
  assert.match(contentSource, /candidate\.translationText \|\| extractCandidateText\(candidate\)/);
  assert.match(contentSource, /translated\.toLocaleLowerCase\(\) === source\.toLocaleLowerCase\(\)/);
  assert.match(contentSource, /node\.removeAttribute\("aria-label"\)/);
});

test("translation mounting mirrors Sider's host, block-or-inline, and text element hierarchy", () => {
  assert.match(contentSource, /const TRANSLATION_NODE_NAME = "light-translate"/);
  assert.match(contentSource, /const TRANSLATION_BLOCK_NODE_NAME = "light-translate-block"/);
  assert.match(contentSource, /const TRANSLATION_INLINE_NODE_NAME = "light-translate-inline"/);
  assert.match(contentSource, /const TRANSLATION_TEXT_NODE_NAME = "light-translate-text"/);
  assert.match(contentSource, /document\.createElement\(TRANSLATION_NODE_NAME\)/);
  assert.match(contentSource, /document\.createElement\(inline \? TRANSLATION_INLINE_NODE_NAME : TRANSLATION_BLOCK_NODE_NAME\)/);
  assert.match(contentSource, /document\.createElement\(TRANSLATION_TEXT_NODE_NAME\)/);
  assert.doesNotMatch(contentCss, /\.lyt-translation(?:__layout|__body)?\s*\{[^}]*white-space\s*:/);
  assert.doesNotMatch(contentSource, /\^\(\?:r\|u\)\\\/\[A-Z0-9\]/);
});

test("all Immersive Translate display themes can be selected and applied live", () => {
  const themes = [
    "none", "dashed", "underline", "dashedBorder", "solidBorder", "mask", "opacity",
    "dotted", "dividingLine", "highlight", "marker", "marker2", "blockquote", "weakening",
    "grey", "paper", "italic", "bold", "thinDashed", "wavy", "nativeDotted", "nativeDashed",
    "nativeUnderline", "background",
  ];

  assert.match(optionsHtml, /id="translation-theme" data-setting="translationTheme"/);
  assert.match(optionsHtml, /id="translation-preview" data-theme="none"/);
  assert.match(contentSource, /document\.documentElement\.dataset\.lytTranslationTheme/);

  for (const theme of themes) {
    assert.ok(optionsSource.includes(`["${theme}",`), `settings should expose ${theme}`);
    assert.ok(contentSource.includes(`"${theme}"`), `content script should accept ${theme}`);
    if (theme !== "none") {
      assert.ok(contentCss.includes(`data-lyt-translation-theme="${theme}"`), `content CSS should style ${theme}`);
    }
  }
});

test("enabled AI models, Google and Microsoft Bing can be selected from the popup", () => {
  assert.match(popupHtml, /id="translation-service"/);
  assert.match(popupHtml, /id="translation-service-trigger"/);
  assert.match(popupHtml, /id="translation-service-menu" role="listbox"/);
  assert.match(popupSource, /translationService:\s*"ai"/);
  assert.match(popupSource, /function renderTranslationServiceOptions\(\)/);
  assert.match(popupSource, /getEnabledAiModels\(\)/);
  assert.match(popupSource, /encodeAiChoice\(provider\.id, model\.id\)/);
  assert.match(popupSource, /for \(const service of \["google", "bing"\]\)/);
  assert.match(popupSource, /aiProviderSettings/);
  assert.match(popupSource, /function initializeServicePicker\(\)/);
  assert.match(popupSource, /item instanceof HTMLOptGroupElement/);
  assert.match(popupSource, /className = "engine-picker-group"/);
  assert.match(popupSource, /className = "engine-picker-group-label"/);
  assert.match(popupSource, /function createServicePickerButton\(option\)/);
  assert.match(popupSource, /service-\$\{choice\.service\}\.svg/);
  assert.match(popupCss, /\.engine-picker-brand-icon/);
  assert.match(popupSource, /selectServiceOption\(option\.value\)/);
  assert.match(popupCss, /\.engine-picker-menu/);
  assert.match(popupCss, /\.engine-picker-group:not\(\[hidden\]\) \+ \.engine-picker-group:not\(\[hidden\]\)/);
  assert.doesNotMatch(popupCss, /\.engine-picker-group \+ \.engine-picker-group\s*\{/);
  assert.match(popupCss, /\.engine-picker-group-label/);
  assert.match(popupCss, /\.engine-picker-option\[aria-selected="true"\]::before/);
  assert.match(contentSource, /service:\s*settings\.translationService/);
  assert.match(contentSource, /previousService !== settings\.translationService/);
});

test("the popup model menu stays within the viewport when the enabled model list is long", () => {
  const menuCss = cssRuleBody(popupCss, ".engine-picker-menu");
  assert.match(menuCss, /position:\s*fixed/);
  assert.match(menuCss, /max-height:\s*320px/);
  assert.match(menuCss, /overflow-y:\s*auto/);
  assert.match(popupSource, /function positionServicePickerMenu\(\)/);
  assert.match(popupSource, /window\.innerHeight - triggerRect\.bottom/);
  assert.match(popupSource, /spaceBelow < desiredHeight && spaceAbove > spaceBelow/);
  assert.match(popupSource, /elements\.homeShell\.addEventListener\("scroll", positionServicePickerMenu/);
  assert.match(popupSource, /function scrollSelectedServiceOptionIntoView\(\)/);
});

test("AI provider branding is shared across popup and settings model selection", () => {
  const providerIds = ["openai", "anthropic", "google", "openrouter", "xai", "groq", "mistral", "deepseek"];
  const context = {};
  vm.runInNewContext(providerBrandingSource, context);
  const branding = context.LightTranslateProviderBranding;

  assert.ok(branding);
  assert.deepEqual(Array.from(branding.providerIds), providerIds);
  assert.equal(branding.iconPath("google"), "../assets/providers/google.svg");
  assert.notEqual(branding.iconPath("google"), "../assets/service-google.svg");
  assert.equal(branding.iconPath("unknown-provider"), "");
  for (const providerId of providerIds) {
    const svg = readFileSync(join(root, "assets", "providers", `${providerId}.svg`), "utf8");
    assert.match(svg, /^<svg\b/, `${providerId} should ship a local SVG icon`);
    assert.doesNotMatch(svg, /<script\b|(?:href|src)=["']https?:/i, `${providerId} icon should be self-contained`);
  }

  assert.match(buildSource, /"provider-branding\.js"/);
  assert.match(popupHtml, /id="translation-service-icon"[^>]*alt=""[^>]*aria-hidden="true"/);
  assert.match(popupHtml, /src="\.\.\/provider-branding\.js"/);
  assert.match(popupSource, /function serviceChoiceIconPath\(value\)/);
  assert.match(popupSource, /ProviderBranding\?\.iconPath\(choice\.provider\)/);
  assert.match(popupCss, /\.engine-picker-current-icon\s*\{[^}]*width:\s*18px;[^}]*height:\s*18px;/s);
  assert.match(popupCss, /\.engine-picker-option-copy\s*\{[^}]*flex:\s*1 1 auto;/s);

  assert.match(optionsHtml, /id="translation-service-icon"[^>]*alt=""[^>]*aria-hidden="true"/);
  assert.match(optionsHtml, /id="provider-config-icon"[^>]*alt=""[^>]*aria-hidden="true"/);
  assert.match(optionsHtml, /src="\.\.\/provider-branding\.js"/);
  assert.match(optionsSource, /function renderTranslationServiceIcon\(\)/);
  assert.match(optionsSource, /createProviderIcon\(provider\.id, "provider-list-icon"\)/);
  assert.match(optionsSource, /ProviderBranding\?\.iconPath\(provider\.id\)/);
  assert.match(optionsCss, /\.provider-list-icon\s*\{[^}]*width:\s*20px;[^}]*height:\s*20px;/s);
  assert.match(optionsCss, /\.provider-config-icon\s*\{[^}]*width:\s*28px;[^}]*height:\s*28px;/s);

  const providerModelsBody = optionsSource.match(/function renderProviderModels\(\) \{([\s\S]*?)\n\}/)?.[1] || "";
  assert.doesNotMatch(providerModelsBody, /createProviderIcon/, "model rows should not repeat the current provider icon");
});

test("popup exposes model identity and keeps local AI keys presence-only", () => {
  const triggerLabelBody = popupSource.match(/function serviceTriggerLabel\(option, choice\) \{([\s\S]*?)\n\}/)?.[1] || "";

  assert.match(triggerLabelBody, /match\.model\.name \|\| match\.model\.id/);
  assert.doesNotMatch(triggerLabelBody, /match\.provider\.label|popup\.model\.aiName/);
  assert.match(popupSource, /chrome\.storage\.local\.get\(\{ aiProviderModelCatalogs: \{\}, aiProviderKeys: \{\} \}\)/);
  assert.match(popupSource, /let configuredAiProviders = new Set\(\)/);
  assert.match(popupSource, /configuredAiProviders = new Set\(Object\.entries\(localSettings\.aiProviderKeys \|\| \{\}\)/);
  assert.match(popupSource, /String\(apiKey \|\| ""\)\.trim\(\)/);
  assert.doesNotMatch(popupSource, /(?:let|const|var)\s+aiProviderKeys\s*=/);
  assert.match(popupSource, /function hasAiProviderKey\(providerId\)/);
  assert.match(popupSource, /requestTranslationChoice\(nextValue, \{ requestedMode: mode \}\)/);
  assert.match(popupSource, /if \(!requestTranslationChoice\(value\)\) return;/);
});

test("AI providers expose two-column configuration, remote model discovery, and enabled-model routing", () => {
  assert.match(optionsHtml, /class="provider-workspace"/);
  assert.match(optionsHtml, /id="ai-provider-list"/);
  assert.match(optionsHtml, /id="ai-base-url"/);
  assert.match(optionsHtml, /id="fetch-provider-models"/);
  assert.match(optionsHtml, /id="ai-provider-models"/);
  assert.match(optionsSource, /aiProviderSettings:\s*\{\}/);
  assert.match(optionsSource, /chrome\.storage\.sync\.set\(\{ aiProviderSettings:/);
  assert.match(optionsSource, /chrome\.storage\.local\.set\(\{ aiProviderModelCatalogs \}\)/);
  assert.match(optionsSource, /LIGHT_TRANSLATE_AI_MODELS/);
  assert.match(optionsSource, /chrome\.permissions\.request\(\{ origins: \[origin\] \}\)/);
  assert.match(optionsSource, /setting\.enabledModels\.includes\(model\.id\)/);
  assert.match(optionsSource, /encodeAiChoice\(provider\.id, model\.id\)/);
  assert.match(backgroundSource, /fetchAiProviderModels\(message\.payload\)/);
  assert.match(backgroundSource, /buildProviderModelsRequest\(providerId, baseUrl, apiKey\)/);
  assert.match(backgroundSource, /providerSetting\.enabled === true && enabledModels\.includes\(model\)/);
  assert.match(backgroundSource, /allowCustomModel: true/);
  assert.ok(manifest.host_permissions.includes("http://*/*"));
  assert.ok(manifest.host_permissions.includes("https://*/*"));
  assert.equal(manifest.optional_host_permissions, undefined);
});

test("AI Context-Aware sends page and neighbor context to every Pi AI provider", () => {
  assert.doesNotMatch(optionsHtml, /id="context-aware-translation"/);
  assert.doesNotMatch(optionsHtml, /AI Context-Aware/);
  assert.doesNotMatch(optionsSource, /contextAwareTranslation:\s*document\.querySelector/);
  assert.doesNotMatch(optionsCss, /\.ai-expert-context-row/);
  assert.match(popupHtml, /id="context-aware"/);
  assert.match(popupHtml, /AI Context-Aware/);
  assert.match(popupHtml, /id="context-aware-tooltip" role="tooltip"/);
  assert.match(popupHtml, /id="ai-options-trigger"/);
  assert.match(popupHtml, /id="ai-options-popover" hidden/);
  assert.match(popupHtml, /id="ai-expert-options" role="listbox"/);
  assert.match(popupHtml, /id="ai-expert-search" type="search"/);
  assert.match(popupHtml, /id="ai-expert-empty" hidden/);
  assert.doesNotMatch(popupHtml, /id="ai-options-setting"[^>]*hidden/);
  assert.match(popupHtml, /id="ai-options-unavailable-description"[^>]*data-i18n="popup\.smartOptions\.directUnavailableTooltip"/);
  assert.match(popupCss, /\.ai-options-popover/);
  assert.match(popupCss, /\.expert-options button\[aria-selected="true"\]/);
  assert.match(popupCss, /\.expert-options button\[aria-selected="true"\]::after/);
  assert.doesNotMatch(popupCss, /\.expert-options button\[aria-checked="true"\]/);
  assert.doesNotMatch(popupHtml, /class="mode-check"/);
  assert.match(popupSource, /updateBooleanSetting\("contextAwareTranslation", elements\.contextAware, renderAiOptions\)/);
  assert.match(popupSource, /parseTranslationChoice\(elements\.translationService\.value\)\?\.service === "ai"/);
  assert.doesNotMatch(popupSource, /elements\.aiOptionsSetting\.hidden = !available/);
  assert.match(popupSource, /elements\.aiOptionsTrigger\.disabled = !available/);
  assert.match(popupSource, /elements\.aiOptionsSetting\.dataset\.disabled = String\(!available\)/);
  assert.match(popupSource, /popup\.smartOptions\.directUnavailable/);
  assert.match(popupSource, /ai-options-unavailable-description/);
  assert.match(popupSource, /function renderAiOptions\(\)/);
  assert.doesNotMatch(popupSource, /AI Context-Aware · 仅 OpenAI/);
  assert.match(optionsSource, /contextAwareTranslation:\s*false/);
  assert.match(optionsSource, /currentSettings\.translationService === "ai"/);
  assert.match(contentSource, /\["ai", "openai"\]\.includes\(service\) && settings\.contextAwareTranslation === true/);
  assert.match(contentSource, /assignTranslationContexts\(candidates\)/);
  assert.match(contentSource, /pageContext: contextAware \? getPageTranslationContext\(\) : undefined/);
  assert.match(contentSource, /previousContextAware !== settings\.contextAwareTranslation/);
});

test("AI expert catalog supports installation, search, metadata, and legacy ID migration", () => {
  assert.match(popupHtml, /id="ai-expert-options" role="listbox"/);
  assert.match(popupHtml, /id="ai-expert-search"[^>]*data-i18n-placeholder="popup\.expert\.searchPlaceholder"/);
  assert.match(popupHtml, /id="ai-expert-search"[^>]*role="combobox"[^>]*aria-controls="ai-expert-options"/);
  assert.match(popupHtml, /id="ai-expert-search"[^>]*aria-autocomplete="list"[^>]*aria-expanded="false"/);
  assert.match(popupHtml, /id="ai-expert-empty"[^>]*data-i18n="popup\.expert\.noResults"/);
  assert.match(optionsHtml, /id="ai-expert-grid" role="list"/);
  assert.match(optionsHtml, /id="ai-expert-search"[^>]*data-i18n-placeholder="settings\.expert\.searchPlaceholder"/);
  assert.match(optionsHtml, /href="https:\/\/github\.com\/immersive-translate\/prompts"/);
  assert.match(optionsHtml, /data-i18n="settings\.expert\.contribute"/);
  assert.doesNotMatch(popupHtml, /data-expert-value="technical"/);
  assert.doesNotMatch(optionsHtml, /<option value="technical"/);

  for (const source of [popupSource, optionsSource]) {
    assert.match(source, /catalogResponse\?\.ok \? catalogResponse\.data\.experts \|\| \[\] : \[\]/);
    assert.match(source, /function normalizeAiExpertId\(value\)/);
    assert.match(source, /function normalizeEnabledAiExperts\(value\)/);
    assert.match(source, /enabledAiExperts:\s*\[\]/);
    for (const [legacyId, canonicalId] of [
      ["technical", "tech"],
      ["academic", "paper"],
      ["business", "financial"],
      ["literary", "fiction"],
    ]) {
      assert.match(source, new RegExp(`${legacyId}: "${canonicalId}"`));
    }
    assert.match(source, /let aiExpertCatalogLoaded = false/);
    assert.match(source, /const KNOWN_AI_EXPERT_IDS = new Set/);

    const fallbackStart = source.indexOf("function fallbackAiExperts()");
    const fallbackEnd = source.indexOf("function aiExpertName", fallbackStart);
    const fallbackSource = source.slice(fallbackStart, fallbackEnd);
    for (const canonicalId of ["tech", "paper", "financial", "fiction"]) {
      assert.match(fallbackSource, new RegExp(`\\{ id: "${canonicalId}"`));
    }
    assert.doesNotMatch(fallbackSource, /\{ id: "(?:technical|academic|business|literary)"/);
  }

  const normalizeEnabledSource = optionsSource.match(
    /function normalizeEnabledAiExperts\(value\) \{[\s\S]*?\n\}/,
  )?.[0];
  assert.ok(normalizeEnabledSource);
  const normalizeEnabled = vm.runInNewContext(`(${normalizeEnabledSource})`, {
    LEGACY_AI_EXPERT_IDS: { technical: "tech" },
    KNOWN_AI_EXPERT_IDS: new Set(["general", "tech", "paper"]),
    aiExpertCatalogLoaded: true,
    aiExpertCatalog: [{ id: "general" }, { id: "tech" }, { id: "paper" }],
  });
  assert.deepEqual(Array.from(normalizeEnabled(undefined)), []);
  assert.deepEqual(Array.from(normalizeEnabled([])), []);
  assert.deepEqual(Array.from(normalizeEnabled(["paper", "technical", "tech", "?"])), ["tech", "paper"]);
  assert.deepEqual(Array.from(normalizeEnabled(["?"])), ["general"]);

  assert.match(popupSource, /function renderAiExpertCatalog\(\)/);
  assert.match(popupSource, /let allAiExpertCatalog = \[\]/);
  assert.match(popupSource, /function bindStorageSynchronization\(\)/);
  assert.match(popupSource, /changes\.enabledAiExperts/);
  assert.match(popupSource, /fullCatalog\.filter\(\(expert\) => enabledIds\.has\(expert\.id\)\)/);
  assert.match(popupSource, /button\.setAttribute\("role", "option"\)/);
  assert.match(popupSource, /button\.tabIndex = -1/);
  assert.match(popupSource, /function syncAiExpertOptionFocus\(preferredButton = null\)/);
  assert.match(popupSource, /visibleButtons\.length !== 1/);
  assert.doesNotMatch(
    popupSource,
    /if \(event\.key === "Enter"\) selectAiExpert\(firstVisible\.dataset\.expertValue\)/,
  );
  assert.match(popupSource, /expert\.descriptionEn/);
  assert.match(popupSource, /expert\.searchAliases/);
  assert.match(popupSource, /function filterAiExpertOptions\(\)/);
  assert.match(popupSource, /button\.hidden = Boolean\(query\) && !button\.dataset\.search\.includes\(query\)/);
  assert.match(popupSource, /function handleAiExpertSearchKeydown\(event\)/);
  assert.match(popupSource, /function handleAiExpertOptionKeydown\(event\)/);
  assert.match(popupSource, /function scrollSelectedAiExpertIntoView\(\)/);
  assert.match(popupSource, /filterAiExpertOptions\(\);\s*scrollSelectedAiExpertIntoView\(\)/);
  assert.match(popupSource, /button\.setAttribute\("aria-selected", String\(button\.dataset\.expertValue === elements\.aiExpert\.value\)\)/);
  assert.match(optionsSource, /function renderAiExpertOptions\(\)/);
  assert.match(optionsSource, /function renderAiExpertDirectory\(\)/);
  assert.match(
    optionsSource,
    /querySelectorAll\("\.ai-expert-card\[data-expert-id\]"\)/,
  );
  assert.match(optionsSource, /elements\.aiExpert\.replaceChildren\(\.\.\.installedCatalog\.map/);
  assert.match(optionsSource, /const updates = \{ enabledAiExperts: nextEnabled \}/);
  assert.match(optionsSource, /updates\.aiExpert = nextEnabled\.includes\("general"\) \? "general" : nextEnabled\[0\]/);
  assert.match(optionsSource, /await chrome\.storage\.sync\.set\(updates\)/);
  assert.match(optionsSource, /installed && installedCount <= 1/);
  assert.match(optionsSource, /expert\.author/);
  assert.match(optionsSource, /expert\?\.avatar/);
  assert.match(optionsCss, /\.ai-expert-grid\s*\{[\s\S]*grid-template-columns:\s*repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(optionsCss, /@media \(max-width: 600px\)[\s\S]*\.ai-expert-grid \{ grid-template-columns: 1fr; \}/);
  for (const source of [backgroundSource, contentSource]) {
    assert.match(source, /enabledAiExperts:\s*\[\]/);
  }
});

test("AI expert search Enter only selects an unambiguous result", () => {
  const handlerBody = popupSource.match(
    /function handleAiExpertSearchKeydown\(event\) \{([\s\S]*?)\n\}\n\nfunction handleAiExpertOptionKeydown/,
  )?.[1];
  assert.ok(handlerBody);

  const selections = [];
  let prevented = false;
  const buttons = [
    { dataset: { expertValue: "general" }, tabIndex: 0, focus() {} },
    { dataset: { expertValue: "twitter" }, tabIndex: -1, focus() {} },
  ];
  const context = {
    visibleAiExpertButtons: () => buttons,
    selectAiExpert: (value) => selections.push(value),
    syncAiExpertOptionFocus() {},
  };
  const handler = vm.runInNewContext(`(function (event) {${handlerBody}\n})`, context);
  handler({ key: "Enter", preventDefault: () => { prevented = true; } });
  assert.deepEqual(selections, []);
  assert.equal(prevented, false);

  buttons.splice(1, 1);
  handler({ key: "Enter", preventDefault: () => { prevented = true; } });
  assert.deepEqual(selections, ["general"]);
  assert.equal(prevented, true);
});

test("automatic translation supports global and per-site rules like Sider", () => {
  assert.match(optionsHtml, /id="auto-translate"/);
  assert.doesNotMatch(popupHtml, /id="automatic-settings-card"|id="quick-settings-card"|id="site-auto-translate"/);
  assert.match(popupHtml, /id="site-rule-trigger"[^>]*aria-haspopup="listbox"[^>]*aria-expanded="false"[^>]*aria-controls="site-rule-menu"/);
  assert.match(popupHtml, /<select class="visually-hidden" id="site-auto-mode"[^>]*>[\s\S]*?<option value="follow"[\s\S]*?<option value="always"[\s\S]*?<option value="never"/);
  assert.match(popupHtml, /id="site-rule-menu" role="listbox" tabindex="0"[^>]*hidden/);
  for (const value of ["follow", "always", "never"]) {
    assert.match(popupHtml, new RegExp(`id="site-rule-option-${value}"[^>]*role="option"[^>]*data-site-rule-value="${value}"`));
  }
  assert.match(popupHtml, /id="language-auto-translate"/);
  assert.match(popupSource, /autoTranslateHosts:\s*\{\}/);
  assert.match(popupSource, /autoTranslateLanguages:\s*\{\}/);
  assert.match(popupSource, /new URL\(activeTab\.url\)\.hostname\.toLowerCase\(\)/);
  assert.match(popupSource, /const value = !hasOverride \? "follow" : \(autoTranslateHosts\[host\] === true \? "always" : "never"\)/);
  assert.match(popupSource, /if \(value === "follow"\) \{\s*delete next\[host\];\s*\} else \{\s*next\[host\] = value === "always";/);
  assert.match(popupSource, /currentSettings\.autoTranslateHosts = next;[\s\S]*saveSetting\("autoTranslateHosts", next\)/);
  assert.match(popupSource, /currentSettings\.autoTranslateHosts = previous;[\s\S]*renderSiteRule\(previous\)/);
  assert.match(popupSource, /elements\.siteRuleTrigger\.disabled = !available/);
  assert.match(popupSource, /elements\.siteRuleMenu\.setAttribute\(\s*"aria-activedescendant"/);
  assert.match(popupSource, /window\.setTimeout\(\(\) => elements\.siteRuleMenu\.focus\(\), 0\)/);
  assert.match(popupSource, /if \(elements\.languageAutoTranslate\.checked\) next\[language\] = true;\s*else delete next\[language\]/);
  assert.match(popupSource, /url\.hostname === "chromewebstore\.google\.com"/);
  assert.match(contentSource, /Object\.prototype\.hasOwnProperty\.call\(settings\.autoTranslateHosts \|\| \{\}, host\)/);
  assert.match(contentSource, /settings\.autoTranslateLanguages\?\.\[Core\.normalizeLanguage\(pageLanguage\)\] === true/);
  assert.match(contentSource, /chrome\.i18n\.detectLanguage\(sample\)/);
  assert.match(contentSource, /result\.isReliable \|\| detected\.percentage >= 80/);
  assert.match(contentSource, /startPageTranslation\(\{ automatic: true \}\)/);
  assert.match(contentSource, /window\.setInterval\(handleRouteChange, 500\)/);
  assert.match(contentSource, /scheduleAutoTranslation\(250\)/);
  assert.match(backgroundSource, /autoTranslateHosts:\s*\{\}/);
});

test("popup v1.1 uses one two-row quick card and an accessible bottom Sheet", () => {
  const homeEnd = popupHtml.indexOf("</main>");
  const layerStart = popupHtml.indexOf('id="auto-quick-layer"');
  const liveRegionStart = popupHtml.indexOf('id="popup-live-region"');

  assert.match(popupHtml, /<section class="home-quick-card"/);
  assert.ok(popupHtml.indexOf('id="site-rule-trigger"') < popupHtml.indexOf('id="open-auto-quick-sheet"'));
  assert.match(popupHtml, /id="open-auto-quick-sheet"[^>]*aria-haspopup="dialog"[^>]*aria-expanded="false"[^>]*aria-controls="auto-quick-sheet"/);
  assert.match(popupHtml, /<div[^>]*id="auto-quick-layer"[^>]*data-open="false"[^>]*hidden/);
  assert.match(popupHtml, /id="auto-quick-sheet" role="dialog" aria-modal="true" aria-labelledby="auto-quick-title"/);
  assert.ok(layerStart > homeEnd, "Sheet layer must be a sibling after #home-shell so inert does not disable it");
  assert.ok(liveRegionStart > homeEnd, "live region must remain outside the inert home shell");
  assert.match(popupHtml, /id="page-translation-error"[^>]*role="alert"[^>]*hidden/);
  assert.match(popupHtml, /id="language-auto-translate"[^>]*role="switch"/);
  assert.match(popupHtml, /id="hover-translate-enabled"[^>]*role="switch"/);
  assert.match(popupHtml, /id="selection-enabled"[^>]*role="switch"/);
  assert.match(popupHtml, /id="reset-auto-quick"[^>]*type="button"/);
  assert.match(popupHtml, /id="reset-auto-quick-confirmation"[^>]*hidden/);
  assert.doesNotMatch(popupHtml, /id="automatic-settings-card"|id="quick-settings-card"|id="open-advanced-settings"/);

  const layerCss = cssRuleBody(popupCss, ".auto-quick-layer");
  assert.match(layerCss, /position:\s*fixed/);
  assert.match(layerCss, /z-index:\s*180/);
  const sheetCss = cssRuleBody(popupCss, ".auto-quick-sheet");
  assert.match(sheetCss, /right:\s*0/);
  assert.match(sheetCss, /bottom:\s*0/);
  assert.match(sheetCss, /left:\s*0/);
  assert.match(sheetCss, /height:\s*272px/);
  assert.match(sheetCss, /max-height:\s*min\(82dvh,\s*420px\)/);
  assert.match(sheetCss, /border-radius:\s*12px 12px 0 0/);
  assert.match(sheetCss, /transform:\s*translateY\(100%\)/);
  assert.match(sheetCss, /transition:\s*transform var\(--duration-sheet-close\) var\(--ease-sheet-close\)/);
  const openSheetCss = cssRuleBody(popupCss, '.auto-quick-layer[data-open="true"] .auto-quick-sheet');
  assert.match(openSheetCss, /transform:\s*translateY\(0\)/);
  assert.match(openSheetCss, /transition-duration:\s*var\(--duration-sheet-open\)/);
  assert.match(openSheetCss, /transition-timing-function:\s*var\(--ease-sheet-open\)/);
  assert.match(popupCss, /\.auto-quick-sheet:has\(\.reset-confirmation:not\(\[hidden\]\)\) \{ height: 296px; \}/);
  assert.match(popupCss, /@media \(prefers-reduced-motion: reduce\)/);

  assert.match(popupSource, /function openAutoQuickSheet\(\)[\s\S]*closeAllHomeOverlays\(\)[\s\S]*elements\.homeShell\.inert = true[\s\S]*void elements\.autoQuickSheet\.offsetHeight[\s\S]*dataset\.open = "true"/);
  assert.match(popupSource, /function closeAutoQuickSheet[\s\S]*elements\.homeShell\.inert = false[\s\S]*elements\.homeShell\.scrollTop = homeScrollTop/);
  assert.match(popupSource, /if \(restoreFocus\) elements\.openAutoQuickSheet\.focus\(\)/);
  assert.match(popupSource, /function trapSheetFocus\(event\)/);
  assert.match(popupSource, /const count = \[[\s\S]*autoLanguageEnabled[\s\S]*hoverTranslateEnabled === true[\s\S]*selectionEnabled === true[\s\S]*\]\.filter\(Boolean\)\.length/);
  assert.match(popupSource, /hoverTranslateEnabled: false,[\s\S]*hoverTranslateTrigger: "ctrl",[\s\S]*selectionEnabled: true,[\s\S]*selectionMode: "button"/);
  assert.match(popupSource, /if \(language\) delete nextLanguages\[language\]/);
});

test("popup uses production Chinese type sizes and the 272px Sheet rhythm", () => {
  const declaredFontSizes = [
    ...[...popupCss.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)].map((match) => Number(match[1])),
    ...[...popupCss.matchAll(/font:\s*[^;\n]*?\b(\d+(?:\.\d+)?)px\s*\//g)].map((match) => Number(match[1])),
  ];
  assert.ok(declaredFontSizes.length > 0);
  assert.ok(declaredFontSizes.every((size) => size >= 12), `found a visible font size below 12px: ${declaredFontSizes.join(", ")}`);

  const bodyTypeCss = popupCss.match(/\nbody \{\n\s*color: var\(--text\);([\s\S]*?)\}/)?.[1] || "";
  const translateButtonCss = popupCss.match(/\.translate-button \{\n\s*min-width: 0;([\s\S]*?)\}/)?.[1] || "";
  const typeScale = [
    [bodyTypeCss, 12, 18],
    [cssRuleBody(popupCss, ".header-title > strong"), 20, 28],
    [cssRuleBody(popupCss, ".language-picker-copy > span"), 15, 22],
    [translateButtonCss, 15, 22],
    [cssRuleBody(popupCss, ".auto-quick-sheet__header h2"), 17, 24],
    [cssRuleBody(popupCss, ".engine-setting-label"), 13, 20],
    [cssRuleBody(popupCss, ".home-quick-row strong"), 13, 20],
    [cssRuleBody(popupCss, ".sheet-main-row strong"), 13, 20],
  ];
  for (const [rule, fontSize, lineHeight] of typeScale) {
    assert.match(rule, new RegExp(`font(?:-size)?:\\s*(?:[^;]*?\\s)?${fontSize}px(?:\\/${lineHeight}px)?`));
    assert.match(rule, new RegExp(`(?:line-height:\\s*${lineHeight}px|font:\\s*[^;]*${fontSize}px\\/${lineHeight}px)`));
  }

  assert.match(cssRuleBody(popupCss, ".auto-quick-sheet"), /height:\s*272px/);
  assert.match(cssRuleBody(popupCss, ".sheet-auto-row"), /height:\s*32px/);
  assert.match(cssRuleBody(popupCss, ".sheet-main-row"), /height:\s*32px/);
  assert.match(cssRuleBody(popupCss, ".sheet-subsetting"), /height:\s*28px/);
  assert.match(cssRuleBody(popupCss, ".sheet-feature"), /height:\s*60px/);
  assert.match(cssRuleBody(popupCss, ".sheet-quick-card"), /height:\s*122px/);
});

test("popup gives English compact labels a locale-aware single-line layout", () => {
  assert.match(popupHtml, /data-i18n="popup\.siteRule\.homeTitle"/);
  assert.match(popupHtml, /data-i18n="popup\.autoQuick\.homeTitle"/);
  assert.match(popupCss, /:root:lang\(en\) \.header-title > strong/);
  assert.match(cssRuleBody(popupCss, ":root:lang(en) .header-title > strong"), /font-family:\s*var\(--font-ui\)/);

  const modeLabelCss = cssRuleBody(popupCss, ".translation-mode-button > span:last-child");
  const primaryLabelCss = cssRuleBody(popupCss, "#primary-label");
  for (const rule of [modeLabelCss, primaryLabelCss]) {
    assert.match(rule, /min-width:\s*0/);
    assert.match(rule, /overflow:\s*hidden/);
    assert.match(rule, /text-overflow:\s*ellipsis/);
    assert.match(rule, /white-space:\s*nowrap/);
  }

  assert.match(popupSource, /function languageTriggerName\(code\)/);
  assert.match(popupSource, /code === "zh-Hans"[\s\S]*?popup\.language\.shortSimplifiedChinese/);
  assert.match(popupSource, /code === "zh-Hant"[\s\S]*?popup\.language\.shortTraditionalChinese/);
  assert.match(popupSource, /button\.textContent = languageDisplayName\(option\.value\)/);
  assert.match(popupSource, /picker\.value\.textContent = languageTriggerName\(languagePickerTriggerCode\(picker\)\)/);
  assert.match(popupSource, /popup\.language\.alwaysNamed[\s\S]*?language:\s*languageTriggerName\(language\)/);
  assert.match(popupSource, /t\("popup\.siteRule\.unsupportedShort"\)/);
  assert.match(popupSource, /t\("popup\.aria\.summary", \{ title: t\("popup\.autoQuick\.title"\), summary \}\)/);
  assert.doesNotMatch(popupSource, /，/);

  const expertOptionsCss = cssRuleBody(popupCss, ".expert-options");
  assert.match(expertOptionsCss, /max-height:\s*188px/);
  assert.match(expertOptionsCss, /overflow-y:\s*auto/);
  assert.doesNotMatch(expertOptionsCss, /grid-template-columns/);
  const expertOptionCss = cssRuleBody(popupCss, ".expert-options button");
  assert.match(expertOptionCss, /overflow:\s*hidden/);
  assert.match(expertOptionCss, /text-overflow:\s*ellipsis/);
  assert.match(expertOptionCss, /white-space:\s*nowrap/);
  assert.doesNotMatch(popupCss, /:root:lang\(en\) \.expert-options\s*\{/);
  assert.doesNotMatch(popupCss, /:root:lang\(en\) \.ai-options-popover\s*\{/);

  const siteRuleMenuCss = cssRuleBody(popupCss, ".site-rule-menu");
  assert.match(siteRuleMenuCss, /right:\s*4px/);
  assert.match(siteRuleMenuCss, /left:\s*4px/);
  assert.match(siteRuleMenuCss, /width:\s*auto/);
  assert.doesNotMatch(siteRuleMenuCss, /width:\s*194px/);
  const siteRuleOptionLabelCss = cssRuleBody(popupCss, ".site-rule-option > span:first-child");
  assert.match(siteRuleOptionLabelCss, /white-space:\s*nowrap/);
  assert.match(siteRuleOptionLabelCss, /text-overflow:\s*ellipsis/);
});

test("popup shows the detected page language without changing the auto-detect selection", () => {
  const triggerCodeSource = popupSource.match(
    /function languagePickerTriggerCode\(picker\) \{[\s\S]*?\n\}/,
  )?.[0];
  assert.ok(triggerCodeSource, "languagePickerTriggerCode must remain testable");

  const context = vm.createContext({});
  vm.runInContext(`
    let currentPageLanguage = "en";
    ${triggerCodeSource}
    globalThis.resolveTriggerCode = languagePickerTriggerCode;
    globalThis.setDetectedLanguage = (language) => { currentPageLanguage = language; };
  `, context);

  const sourcePicker = { isSource: true, select: { value: "auto" } };
  assert.equal(context.resolveTriggerCode(sourcePicker), "en");
  assert.equal(sourcePicker.select.value, "auto");

  context.setDetectedLanguage("");
  assert.equal(context.resolveTriggerCode(sourcePicker), "auto");

  context.setDetectedLanguage("en");
  sourcePicker.select.value = "ja";
  assert.equal(context.resolveTriggerCode(sourcePicker), "ja");

  const targetPicker = { isSource: false, select: { value: "zh-Hans" } };
  assert.equal(context.resolveTriggerCode(targetPicker), "zh-Hans");
  assert.match(popupSource, /setCurrentPageLanguage\(status\.pageLanguage\)/);
  assert.match(popupSource, /detectedLanguage\.toLowerCase\(\) === "und" \? "" : detectedLanguage/);
  assert.match(popupSource, /chrome\.runtime\.onMessage\.addListener\(handlePageStatusMessage\)/);
  assert.match(popupSource, /message\?\.type !== "LIGHT_TRANSLATE_STATUS_CHANGED"/);
  const pageDetectionBody = contentSource.match(
    /async function detectPageLanguage\(\) \{[\s\S]*?\n  \}/,
  )?.[0] || "";
  assert.equal((pageDetectionBody.match(/notifyPageTranslationStatus\(\)/g) || []).length, 2);
});

test("popup serializes translation choices and reset writes so the last interaction wins", () => {
  const translationChoiceBody = popupSource.match(/async function saveTranslationChoice\(\)[\s\S]*?\n\}/)?.[0] || "";
  const transactionBody = popupSource.match(/async function saveSettingsTransaction\(settings\)[\s\S]*?\n\}/)?.[0] || "";
  const resetBody = popupSource.match(/async function resetAutoQuickSettings\(\)[\s\S]*?\n\}/)?.[0] || "";

  assert.match(popupSource, /let storageSaveQueue = Promise\.resolve\(\)/);
  assert.match(transactionBody, /const keys = Object\.keys\(settings\)/);
  assert.match(transactionBody, /saveVersions\.set\(key, version\)/);
  assert.match(transactionBody, /const previousQueue = storageSaveQueue/);
  assert.match(transactionBody, /previousQueue[\s\S]*?chrome\.storage\.sync\.set\(settings\)/);
  assert.match(transactionBody, /keys\.every\(\(key\) => saveVersions\.get\(key\) === versions\.get\(key\)\)/);
  assert.equal((translationChoiceBody.match(/saveSettingsTransaction\(/g) || []).length, 2);
  assert.doesNotMatch(translationChoiceBody, /chrome\.storage\.sync\.set/);
  assert.match(translationChoiceBody, /if \(error\.isLatestSettingSave === false\) return/);
  assert.match(resetBody, /await saveSettingsTransaction\(\{[\s\S]*?autoTranslateLanguages: nextLanguages/);
  assert.doesNotMatch(resetBody, /saveQueues|await chrome\.storage\.sync\.set\(/);
  assert.match(resetBody, /chrome\.storage\.sync\.get\(\{/);
  assert.match(popupSource, /function setResetBusy\(busy\) \{[\s\S]*?resetSaving = busy/);
  assert.match(popupSource, /if \(resetSaving\) elements\.languageAutoTranslate\.disabled = true/);
});

test("Immersive Translate-style source, expert, hover and selection controls are functional", () => {
  assert.match(popupHtml, /id="source-language"/);
  assert.match(popupHtml, /id="target-language"/);
  assert.match(popupHtml, /id="source-language-search"/);
  assert.match(popupHtml, /id="target-language-search"/);
  assert.match(popupHtml, /class="language-picker-copy"/);
  assert.match(popupHtml, /role="listbox"/);
  assert.match(popupSource, /function filterLanguagePicker\(picker\)/);
  assert.match(popupSource, /LANGUAGE_SEARCH_ALIASES/);
  assert.match(popupCss, /\.language-menu/);
  const languageSearchInputCss = cssRuleBody(popupCss, ".language-search input");
  assert.match(languageSearchInputCss, /border:\s*0/);
  assert.match(languageSearchInputCss, /outline:\s*0/);
  assert.match(languageSearchInputCss, /appearance:\s*none/);
  assert.match(languageSearchInputCss, /box-shadow:\s*none/);
  assert.match(cssRuleBody(popupCss, ".language-search:focus-within"), /border-color:\s*var\(--focus-ring\)/);
  assert.match(popupCss, /--popup-width:\s*328px/);
  assert.match(popupCss, /--popup-gutter:\s*14px/);
  assert.match(popupCss, /--popup-max-height:\s*600px/);
  assert.doesNotMatch(popupCss, /--popup-height:/);
  assert.match(popupCss, /\.home-shell \{[\s\S]*width: var\(--popup-width\)/);
  const documentSizingCss = popupCss.match(/html,\s*body \{([\s\S]*?)\}/)?.[1] || "";
  assert.match(documentSizingCss, /height:\s*auto/);
  assert.match(documentSizingCss, /max-height:\s*var\(--popup-max-height\)/);
  assert.doesNotMatch(documentSizingCss, /min-height/);
  const homeShellCss = cssRuleBody(popupCss, ".home-shell");
  assert.match(homeShellCss, /height:\s*auto/);
  assert.match(homeShellCss, /max-height:\s*var\(--popup-max-height\)/);
  assert.match(homeShellCss, /padding:\s*14px var\(--popup-gutter\)/);
  assert.match(homeShellCss, /overflow-x:\s*hidden/);
  assert.match(homeShellCss, /overflow-y:\s*auto/);
  assert.doesNotMatch(homeShellCss, /min-height/);
  assert.match(popupCss, /\nbody \{[\s\S]*overflow:\s*hidden/);
  assert.doesNotMatch(popupCss, /min-width:\s*(?:328px|var\(--popup-width\))/);
  assert.doesNotMatch(popupCss, /max-width:\s*100vw/);

  for (const selector of [".topbar", ".translator-card"]) {
    const rule = cssRuleBody(popupCss, selector);
    assert.match(rule, /width:\s*100%/, `${selector} should fill the popup content width`);
    assert.doesNotMatch(rule, /width:\s*\d+px/, `${selector} should not own a fixed layout width`);
  }

  const languageRouteCss = cssRuleBody(popupCss, ".language-route");
  assert.match(languageRouteCss, /width:\s*300px/);
  assert.match(languageRouteCss, /height:\s*62px/);
  assert.match(languageRouteCss, /grid-template-columns:\s*126px 28px 126px/);
  assert.match(languageRouteCss, /column-gap:\s*10px/);
  assert.match(popupCss, /\.language-picker-trigger \{[\s\S]*width: 126px;[\s\S]*height: 62px/);
  const engineCardCss = popupCss.match(/\.engine-card \{([\s\S]*?)\}/)?.[1] || "";
  assert.match(engineCardCss, /width:\s*300px/);
  assert.match(engineCardCss, /height:\s*155px/);
  assert.match(engineCardCss, /padding:\s*10px 10px 0/);
  const engineSettingCss = popupCss.match(/\.engine-setting \{([\s\S]*?)\}/)?.[1] || "";
  assert.doesNotMatch(engineSettingCss, /border-top/);
  assert.match(popupCss, /\.engine-setting::before \{[\s\S]*right: 0;[\s\S]*left: 0;[\s\S]*height: 1px;[\s\S]*background: var\(--divider\)/);
  assert.doesNotMatch(popupSource, /elements\.aiOptionsSetting\.hidden = !available/);
  assert.match(popupCss, /\.engine-setting:disabled \.row-chevron \{ display: none; \}/);
  const actionCss = cssRuleBody(popupCss, ".translation-actions");
  assert.match(actionCss, /width:\s*300px/);
  assert.match(actionCss, /height:\s*44px/);
  assert.match(actionCss, /grid-template-columns:\s*44px minmax\(0, 1fr\)/);
  const quickCardCss = cssRuleBody(popupCss, ".home-quick-card");
  assert.match(quickCardCss, /width:\s*308px/);
  assert.match(quickCardCss, /height:\s*105px/);
  assert.match(quickCardCss, /margin:\s*18px -4px 0/);
  assert.match(popupCss, /\.switch \{ position: relative; width: 29px; height: 17px/);
  assert.match(popupHtml, /id="translation-mode-ai"[^>]*role="radio"[^>]*aria-checked="true"[^>]*tabindex="0"/);
  assert.match(popupHtml, /id="translation-mode-direct"[^>]*role="radio"[^>]*aria-checked="false"[^>]*tabindex="-1"/);
  assert.match(popupHtml, /id="ai-setup-shortcut"[^>]*type="button"[^>]*data-i18n="popup\.model\.setupAction"[^>]*hidden/);
  assert.match(popupCss, /\.engine-card-heading \{[\s\S]*height:\s*20px;[\s\S]*justify-content:\s*space-between/);
  assert.match(popupCss, /\.ai-setup-shortcut \{[\s\S]*font-size:\s*12px;[\s\S]*white-space:\s*nowrap/);
  assert.match(popupSource, /function selectTranslationMode\(mode\)/);
  assert.match(popupSource, /function handleTranslationModeKeydown\(event\)/);
  assert.match(popupSource, /function renderAiSetupAvailability\(enabledModels\)/);
  assert.match(popupSource, /elements\.translationModeAi\.tabIndex = mode === "ai" \? 0 : -1/);
  assert.match(optionsHtml, /id="ai-expert"/);
  assert.match(popupHtml, /id="ai-expert"/);
  assert.match(optionsSource, /catalogResponse\.data\.experts/);
  assert.match(optionsHtml, /id="hover-translate-trigger"/);
  assert.match(popupHtml, /id="hover-translate-enabled"/);
  assert.match(popupHtml, /鼠标悬停/);
  assert.match(popupHtml, /按 Ctrl 触发/);
  assert.match(popupHtml, /id="selection-enabled"/);
  assert.match(popupHtml, /id="selection-mode"/);
  assert.match(popupHtml, /划词翻译/);
  assert.match(popupSource, /updateBooleanSetting\(\s*"hoverTranslateEnabled",\s*elements\.hoverTranslateEnabled/);
  assert.match(popupSource, /updateSelectSetting\(\s*"hoverTranslateTrigger",\s*elements\.hoverTranslateTrigger/);
  assert.match(popupSource, /updateBooleanSetting\(\s*"selectionEnabled",\s*elements\.selectionEnabled/);
  assert.match(popupSource, /updateSelectSetting\(\s*"selectionMode",\s*elements\.selectionMode/);
  assert.match(popupSource, /chrome\.runtime\.getPlatformInfo\(\)/);
  assert.match(popupSource, /popup\.hover\.altMac/);
  assert.match(popupSource, /popup\.hover\.altWindows/);
  assert.match(optionsHtml, /value="hold"/);
  assert.match(optionsHtml, /value="immediate"/);
  assert.match(optionsHtml, /value="custom"/);
  assert.match(optionsHtml, /id="selection-mode"/);
  assert.match(contentSource, /bindHoverTranslation\(\)/);
  assert.match(contentSource, /settings\.hoverTranslateTrigger === "ctrl"/);
  assert.match(contentSource, /translateHoveredParagraph\(element, \{ allowRestore: false \}\)/);
  assert.match(contentSource, /function findHoverField\(element\)/);
  assert.match(contentSource, /const currentRun = runId;[\s\S]*?const scan = await collectCandidates\(field, \{/);
  assert.match(contentSource, /isCurrent: \(\) => currentRun === runId && settings\.targetLanguage === targetLanguage/);
  assert.doesNotMatch(contentSource, /isBlockBox\(current\) && Core\.shouldTranslateText\(current\.textContent/);
  for (const mode of ["instant", "button", "dot", "ctrl", "alt", "shift"]) {
    assert.match(optionsHtml, new RegExp(`value="${mode}"`));
    assert.match(popupHtml, new RegExp(`value="${mode}"`));
  }
  assert.match(contentSource, /SELECTION_TRIGGER_MODES = new Set\(\["instant", "button", "dot", "ctrl", "alt", "shift"\]\)/);
  assert.match(contentSource, /SELECTION_TRIGGER_KEYS = Object\.freeze\(\{ ctrl: "Control", alt: "Alt", shift: "Shift" \}\)/);
  assert.match(contentSource, /function normalizedSelectionMode\(\)/);
  assert.match(contentSource, /showSelectionTrigger\(\{ triggerKey = false \} = \{\}\)/);
  assert.match(contentSource, /selectionModifierGesture = \{ key: triggerKey, disqualified: false \}/);
  assert.match(contentSource, /!gesture\.disqualified/);
  assert.match(contentSource, /function selectionOwnsModifierKey\(key\)/);
  assert.match(contentSource, /return settings\.selectionEnabled && SELECTION_TRIGGER_KEYS\[normalizedSelectionMode\(\)\] === key/);
  assert.match(contentSource, /triggerMatches && selectionOwnsModifierKey\(event\.key\)/);
  assert.match(contentSource, /SELECTION_TRIGGER_KEYS\[mode\] === event\.key/);
  assert.match(contentSource, /class="selection-icon-trigger"/);
  assert.match(contentSource, /class="selection-dot-trigger"/);
  assert.match(contentSource, /class="toolbar"/);
  assert.match(contentSource, /class="translate-action"/);
  assert.match(contentSource, /class="language-toggle"/);
  assert.match(contentSource, /const selectionIconUrl = chrome\.runtime\.getURL\("assets\/icon-128\.png"\)/);
  assert.match(contentSource, /class="brand-mark"[^>]*><img src="\$\{selectionIconUrl\}"/);
  assert.match(contentSource, /class="language-menu"[^>]*role="dialog"/);
  assert.match(contentSource, /SELECTION_TARGET_LANGUAGES/);
  assert.match(contentSource, /function toggleSelectionLanguageMenu\(ui\)/);
  assert.match(contentSource, /ui\.translate\.addEventListener\("click", \(\) => translateSelection\(ui, ui\.targetLanguage\)\)/);
  assert.match(contentSource, /option\.addEventListener\("click", \(\) => selectSelectionTargetLanguage\(ui, option\.dataset\.language\)\)/);
  assert.match(contentSource, /function updateSelectionFooter\(ui\)/);
  assert.match(contentSource, /function captureSelectionSnapshot\(\)/);
  assert.match(contentSource, /event\.composedPath\(\)\.includes\(selectionUi\.host\)/);
  assert.match(contentSource, /dismissedSelection && selectionMatchesSnapshot\(dismissedSelection\)/);
  assert.match(contentSource, /function bindSelectionDismissControl\(button, ui\)/);
  assert.match(contentSource, /bindSelectionDismissControl\(ui\.cardClose, ui\)/);
  assert.match(contentSource, /class="card-pin"[^>]*aria-pressed="false"/);
  assert.match(contentSource, /function setSelectionPinned\(ui, pinned\)/);
  assert.match(contentSource, /selectionUi\.pinned && !selectionUi\.host\.hidden/);
  assert.match(contentSource, /!selectionUi\.host\.hidden && !selectionUi\.pinned/);
  assert.match(contentSource, /path\.includes\(ui\.cardPin\)/);
  assert.match(contentSource, /setSelectionPinned\(ui, false\)/);
  assert.match(contentSource, /function dismissSelectionUi\(ui\)/);
  assert.match(contentSource, /function createSelectionUi\(\)[\s\S]*?:host\(\[hidden\]\) \{ display: none !important; \}/);
  assert.match(contentSource, /selectionUi\.host\.style\.removeProperty\("display"\)/);
  assert.match(contentSource, /ui\.host\.style\.display = "none"/);
  assert.match(contentSource, /class="resize-handle"/);
  assert.match(contentSource, /class="card-footer" hidden/);
  assert.match(contentSource, /function selectSelectionTargetLanguage\(ui, language\)/);
  assert.match(contentSource, /function copySelectionTranslation\(ui\)/);
  assert.match(contentSource, /function writeTextToClipboard\(text\)/);
  assert.ok(manifest.permissions.includes("clipboardWrite"));
  assert.match(contentSource, /function bindSelectionCardInteractions\(ui\)/);
  assert.match(contentSource, /function constrainSelectionCard\(ui\)/);
  assert.match(contentSource, /ui\.head\.addEventListener\("pointerdown"/);
  assert.match(contentSource, /ui\.resizeHandle\.addEventListener\("pointerdown"/);
  assert.match(contentSource, /\*, \*::before, \*::after \{ box-sizing: border-box; \}/);
  assert.match(contentSource, /targetLanguage: ui\.targetLanguage,[\s\S]*?translationChoice: resolveScopedTranslationChoice\(settings\.selectionTranslationService\)/);
  assert.match(contentSource, /async function requestTranslation\(batch, \{[\s\S]*?targetLanguage = settings\.targetLanguage,[\s\S]*?translationChoice = resolveScopedTranslationChoice\("inherit"\)/);
  assert.match(contentSource, /sourceLanguage: settings\.sourceLanguage/);
  assert.match(contentSource, /aiExpert: settings\.aiExpert/);
  assert.match(backgroundSource, /chrome\.commands\.onCommand/);
});

test("translation-only mode replaces source runs in place like Sider", () => {
  assert.match(optionsHtml, /id="translation-preference"/);
  assert.match(optionsHtml, /仅显示译文/);
  assert.match(popupHtml, /id="bilingual-display"/);
  assert.match(popupHtml, /id="bilingual-state"/);
  assert.match(popupHtml, /class="display-mode-icon"/);
  assert.match(popupHtml, /class="visually-hidden" id="bilingual-state"/);
  assert.match(popupHtml, /id="display-mode-tooltip" role="tooltip"/);
  assert.match(popupSource, /popup\.display\.bilingualTitle/);
  assert.match(popupSource, /popup\.display\.translationTitle/);
  assert.match(popupCss, /\.display-mode-button:hover \.display-mode-tooltip/);
  assert.match(popupCss, /grid-template-columns:\s*44px minmax\(0, 1fr\)/);
  assert.match(popupSource, /translationOnly:\s*false/);
  assert.match(popupSource, /elements\.bilingualDisplay\.setAttribute\("aria-pressed", String\(translationOnlyEnabled\)\)/);
  assert.match(popupSource, /saveSetting\("translationOnly", next\)/);
  assert.match(popupSource, /currentSettings\.translationOnly = previous;[\s\S]*renderDisplayMode\(previous\)/);
  assert.match(optionsSource, /translationOnly:\s*false/);
  assert.match(optionsSource, /elements\.translationPreference\.value === "translation-only"/);
  assert.match(optionsSource, /chrome\.storage\.sync\.set\(\{ translationOnly \}\)/);
  assert.match(optionsSource, /chrome\.storage\.sync\.set\(\{ \[key\]: value \}\)/);
  assert.match(contentSource, /document\.documentElement\.classList\.toggle\("lyt-translation-only"/);
  assert.match(contentSource, /translatedCandidates\.set\(candidate\.key, candidate\)/);
  assert.match(contentSource, /let previous = node\.previousSibling/);
  assert.match(contentSource, /previous\.nodeValue = ""/);
  assert.match(contentSource, /previous\.style\.display = "none"/);
  assert.match(contentSource, /backup\.node\.nodeValue = backup\.value/);
  assert.match(contentSource, /backup\.node\.style\.display = backup\.value/);
  assert.match(contentSource, /node\.classList\.add\("lyt-translation--replacement"\)/);
  assert.match(contentSource, /restoreAllCandidateSources\(\)/);
  assert.match(contentCss, /html\.lyt-translation-only:not\(\.lyt-hide-translations\) \.lyt-translation--replacement[\s\S]*display:\s*inline\s*!important/);
});

test("popup display-mode toggle exposes distinct bilingual and translation-only states", () => {
  const bilingualCss = cssRuleBody(popupCss, '.display-mode-button[aria-pressed="false"]');
  const translationOnlyCss = cssRuleBody(popupCss, '.display-mode-button[aria-pressed="true"]');

  assert.ok(bilingualCss, "bilingual mode needs its own visual-state rule");
  assert.match(bilingualCss, /border-color:\s*var\(--border(?:-strong)?\)/);
  assert.match(bilingualCss, /background:\s*var\(--surface(?:-subtle)?\)/);
  assert.match(bilingualCss, /color:\s*var\(--(?:icon|text)-secondary\)/);
  assert.doesNotMatch(bilingualCss, /var\(--accent(?:-[^)]+)?\)/);

  assert.ok(translationOnlyCss, "translation-only mode needs its own visual-state rule");
  assert.match(translationOnlyCss, /border-color:\s*var\(--accent\)/);
  assert.match(translationOnlyCss, /background:\s*var\(--accent-soft\)/);
  assert.match(translationOnlyCss, /color:\s*var\(--accent-text\)/);

  assert.doesNotMatch(
    popupCss,
    /\.display-mode-button\[aria-pressed="(?:true|false)"\]\s*,\s*\.display-mode-button\[aria-pressed="(?:false|true)"\]\s*\{/,
  );

  const renderDisplayModeSource = popupSource.match(
    /function renderDisplayMode\(translationOnly\) \{[\s\S]*?\n\}/,
  )?.[0];
  assert.ok(renderDisplayModeSource, "renderDisplayMode must remain testable");

  const attributes = new Map();
  const context = {
    elements: {
      bilingualDisplay: {
        setAttribute(name, value) {
          attributes.set(name, value);
        },
      },
      bilingualState: { textContent: "" },
      displayModeTooltipTitle: { textContent: "" },
      displayModeTooltipHint: { textContent: "" },
    },
    t: (key) => key,
  };
  vm.createContext(context);
  vm.runInContext(`${renderDisplayModeSource}; globalThis.renderDisplayMode = renderDisplayMode;`, context);

  context.renderDisplayMode(false);
  assert.equal(attributes.get("aria-pressed"), "false");
  assert.equal(context.elements.bilingualState.textContent, "popup.display.bilingual");
  assert.equal(context.elements.displayModeTooltipTitle.textContent, "popup.display.bilingualTitle");
  assert.equal(context.elements.displayModeTooltipHint.textContent, "popup.display.toTranslation");

  context.renderDisplayMode(true);
  assert.equal(attributes.get("aria-pressed"), "true");
  assert.equal(context.elements.bilingualState.textContent, "popup.display.translation");
  assert.equal(context.elements.displayModeTooltipTitle.textContent, "popup.display.translationTitle");
  assert.equal(context.elements.displayModeTooltipHint.textContent, "popup.display.toBilingual");
});

test("popup is a focused home screen and full preferences live in a dedicated settings page", () => {
  assert.match(popupHtml, /class="home-shell"/);
  assert.doesNotMatch(popupHtml, /NOW READING/);
  assert.doesNotMatch(popupHtml, /id="page-title"/);
  assert.doesNotMatch(popupHtml, /id="page-host"/);
  assert.match(popupHtml, /id="open-settings"/);
  assert.equal((popupHtml.match(/id="open-settings"/g) || []).length, 1);
  assert.match(popupHtml, /id="open-settings"[\s\S]*?<svg class="settings-icon"[\s\S]*?<circle cx="12" cy="12" r="3"><\/circle>[\s\S]*?<path d="M19\.4 15/);
  assert.doesNotMatch(popupHtml, /<path d="M12 2\.8v2/);
  assert.doesNotMatch(popupHtml, /id="retry-health"|class="service-state"|id="service-title"|id="service-detail"/);
  assert.doesNotMatch(popupSource, /checkHealth|setServiceState|serviceState|serviceTitle|serviceDetail|LIGHT_TRANSLATE_HEALTH/);
  assert.doesNotMatch(popupCss, /\.service-state|\.status-icon|@keyframes pulse/);
  assert.doesNotMatch(optionsHtml, /id="service-card"|id="retry-health"|id="service-title"|id="service-detail"/);
  assert.doesNotMatch(optionsSource, /checkHealth|setServiceState|serviceCard|serviceTitle|serviceDetail|retryHealth|LIGHT_TRANSLATE_HEALTH/);
  assert.doesNotMatch(optionsCss, /\.health-card|\.status-dot|@keyframes pulse/);
  assert.doesNotMatch(popupHtml, /id="open-advanced-settings"/);
  assert.doesNotMatch(popupSource, /openAdvancedSettings|#open-advanced-settings/);
  assert.match(popupHtml, /id="translate-page"/);
  assert.doesNotMatch(popupHtml, /id="translation-theme"/);
  assert.match(popupSource, /chrome\.runtime\.openOptionsPage\(\)/);
  assert.equal(manifest.options_ui.page, "options/options.html");
  assert.equal(manifest.options_ui.open_in_tab, true);
  assert.match(optionsHtml, /id="general"/);
  assert.match(optionsHtml, /id="translation-engine"/);
  assert.match(optionsHtml, /id="ai-expert-settings"/);
  assert.match(optionsHtml, /id="automation"/);
  assert.match(optionsHtml, /id="subtitles"/);
  assert.match(optionsHtml, /id="selection-translation"/);
  assert.match(optionsHtml, /id="hover-translation"/);
  assert.match(optionsHtml, /id="floating-ball"/);
  assert.match(optionsHtml, /id="shortcuts"/);
  assert.doesNotMatch(optionsHtml, /id="interaction"/);
  assert.match(buildSource, /"options"/);
  assert.match(backgroundSource, /chrome\.runtime\.openOptionsPage\(\)/);
});

test("popup uses the Figma neutral palette while settings retain their page palette", () => {
  for (const css of [popupCss, optionsCss]) {
    assert.match(css, /--bg:\s*#ffffff;/);
    assert.match(css, /--surface:\s*#ffffff;/);
  }
  assert.match(popupCss, /--surface-subtle:\s*#f7f8f7;/);
  assert.match(popupCss, /--sheet-bg:\s*#fffdfc;/);
  assert.match(popupCss, /--surface-inset:\s*#fcfaf8;/);
  assert.match(popupCss, /--backdrop-color:\s*rgb\(17 19 18 \/ 44%\);/);
  assert.match(popupCss, /--accent-cta-start:\s*#d83a0d;/);
  assert.match(popupCss, /--accent-cta-end:\s*#c9350d;/);
  assert.match(optionsCss, /--surface-subtle:\s*#f2f4f3;/);

  assert.doesNotMatch(popupCss, /#fffaf0|#eee9df|#e8e3d9|#e3ded4|rgba\(238,\s*233,\s*223/);
});

test("popup offers a direct reload prompt when the page content script is unavailable", () => {
  assert.match(popupHtml, /id="reload-prompt" hidden/);
  assert.match(popupHtml, /id="reload-prompt"[\s\S]*?class="reload-prompt__panel" role="dialog" aria-modal="true" aria-labelledby="reload-prompt-title"/);
  assert.match(popupHtml, /重新加载此页面，即可在该网站上使用轻译/);
  assert.match(popupHtml, /id="reload-prompt-cancel"/);
  assert.match(popupHtml, /id="reload-prompt-confirm"/);
  assert.match(popupSource, /if \(!response\?\.ok\) \{[\s\S]*showReloadPrompt\(\);/);
  assert.match(popupSource, /await chrome\.tabs\.reload\(activeTab\.id\)/);
  assert.match(popupSource, /elements\.homeShell\.inert = true/);
  assert.match(popupSource, /if \(pageReloadRequired\) \{[\s\S]*showReloadPrompt\(\);/);
  assert.match(popupSource, /elements\.translatePage\.disabled = false;[\s\S]*elements\.translatePage\.focus\(\)/);
  assert.match(popupSource, /function showReloadPrompt\(\) \{[\s\S]*closeAutoQuickSheet\(\{ restoreFocus: false, immediate: true \}\)[\s\S]*closeAllHomeOverlays\(\)/);
  assert.match(popupCss, /\.reload-prompt \{[\s\S]*z-index: 200;[\s\S]*background: var\(--backdrop-color\)/);
  assert.doesNotMatch(popupCss, /backdrop-filter:/);
});

test("general settings contain only the common controls from the reference layout", () => {
  const general = optionsHtml.match(/<section class="settings-section" id="general">([\s\S]*?)<\/section>/)?.[1] || "";
  const ids = ["target-language", "translation-service", "ui-language", "translation-preference", "translation-theme", "translation-preview"];
  for (const id of ids) {
    assert.match(general, new RegExp(`id="${id}"`), `general settings should contain #${id}`);
  }
  assert.deepEqual([...ids].sort((a, b) => general.indexOf(`id="${a}"`) - general.indexOf(`id="${b}"`)), ids);
  assert.doesNotMatch(general, /id="source-language"/);
  assert.doesNotMatch(general, /id="ai-provider"|id="ai-model"|id="ai-api-key"/);
  assert.doesNotMatch(optionsHtml, /id="appearance"/);
  assert.equal((optionsHtml.match(/id="translation-service"/g) || []).length, 1);
});

test("image and manga settings expose independent hover controls with bounded delay", () => {
  const section = optionsHtml.match(/<section class="settings-section" id="image-translation" hidden>([\s\S]*?)<\/section>/)?.[1] || "";
  assert.ok(section, "image translation settings section should exist");

  const inputTag = (id) => section.match(new RegExp(`<input\\b(?=[^>]*\\bid="${id}")[^>]*>`))?.[0] || "";
  const hoverButton = inputTag("image-hover-button-enabled");
  const hoverDelay = inputTag("image-hover-delay");
  const translateOnHover = inputTag("image-translate-on-hover");
  const mangaPageButton = inputTag("manga-page-button-enabled");
  const mangaSegmentation = inputTag("image-manga-segmentation-enabled");

  assert.match(hoverButton, /data-setting="imageHoverButtonEnabled"/);
  assert.match(hoverButton, /type="checkbox"/);
  assert.match(hoverDelay, /data-setting="imageHoverDelayMs"/);
  assert.match(hoverDelay, /type="number"/);
  assert.match(hoverDelay, /min="0"/);
  assert.match(hoverDelay, /max="3000"/);
  assert.match(translateOnHover, /data-setting="imageTranslateOnHover"/);
  assert.match(translateOnHover, /type="checkbox"/);
  assert.match(mangaPageButton, /data-setting="mangaPageButtonEnabled"/);
  assert.match(mangaPageButton, /type="checkbox"/);
  assert.match(mangaSegmentation, /data-setting="imageMangaSegmentationEnabled"/);
  assert.match(mangaSegmentation, /type="checkbox"/);

  assert.match(optionsSource, /imageHoverButtonEnabled:\s*true/);
  assert.match(optionsSource, /imageHoverDelayMs:\s*200/);
  assert.match(optionsSource, /imageTranslateOnHover:\s*false/);
  assert.match(optionsSource, /mangaPageButtonEnabled:\s*true/);
  assert.match(optionsSource, /imageMangaSegmentationEnabled:\s*true/);
  assert.match(section, /data-i18n="settings\.imageSection\.description"/);
  assert.match(section, /data-i18n="settings\.image\.hoverDelay\.hint"/);
});

test("settings navigation scrolls within its mobile column without widening the page", () => {
  assert.match(optionsCss, /\.sidebar\s*\{[\s\S]*?min-width:\s*0/);
  assert.match(optionsCss, /\.sidebar nav\s*\{[\s\S]*?width:\s*100%[\s\S]*?max-width:\s*100%[\s\S]*?min-width:\s*0/);
  assert.match(optionsCss, /@media \(max-width:\s*900px\)[\s\S]*?\.sidebar nav\s*\{[\s\S]*?overflow-x:\s*auto/);
  assert.match(optionsCss, /@media \(max-width:\s*900px\)[\s\S]*?\.sidebar nav a\s*\{[\s\S]*?white-space:\s*nowrap/);
});

test("short settings sections do not force an outer page scrollbar", () => {
  assert.match(optionsCss, /\.settings-shell\s*\{[\s\S]*?margin:\s*24px auto;/);
  assert.match(optionsCss, /\.settings-section\s*\{[\s\S]*?min-height:\s*0/);
  assert.match(optionsCss, /\.provider-model-list\s*\{[\s\S]*?overflow-y:\s*auto/);
});

test("popup and settings scripts only bind controls that exist in their pages", () => {
  for (const id of [...popupSource.matchAll(/querySelector\("#([^"\s]+)"\)/g)].map((match) => match[1])) {
    assert.ok(popupHtml.includes(`id="${id}"`), `popup should contain #${id}`);
  }
  for (const id of [...optionsSource.matchAll(/querySelector\("#([^"\s]+)"\)/g)].map((match) => match[1])) {
    assert.ok(optionsHtml.includes(`id="${id}"`), `settings should contain #${id}`);
  }
});

test("page blocks show loading, failure reasons and one-click retry like Sider", () => {
  assert.match(contentSource, /class="lyt-translation__spinner"[\s\S]*width="12" height="12"/);
  assert.match(contentSource, /M10\.034 1\.621a\.6\.6/);
  assert.doesNotMatch(contentSource, /label\.textContent = "翻译中"/);
  assert.match(contentSource, /message\.textContent = t\("content\.failure", \{ reason \}\)/);
  assert.match(contentSource, /retry\.title = t\("content\.retryTitle", \{ reason \}\)/);
  assert.match(contentSource, /retryFailedCandidate\(candidate, node\)/);
  assert.match(contentSource, /const response = await requestTranslation\(\[item\]\)/);
  assert.match(contentSource, /const failedNodes = new Map\(\)/);
  assert.match(contentCss, /@keyframes lyt-translation-spin/);
  assert.match(contentCss, /\.lyt-translation__spinner[\s\S]*width:\s*12px\s*!important[\s\S]*color:\s*#e85e3d\s*!important[\s\S]*\.66s linear infinite/);
  assert.match(contentCss, /\.lyt-translation__retry:focus-visible/);
});

test("Google and Bing translate directly in the extension background", () => {
  assert.equal(manifest.background.type, undefined);
  assert.ok(manifest.host_permissions.includes("https://translate.googleapis.com/*"));
  assert.ok(manifest.host_permissions.includes("https://edge.microsoft.com/*"));
  assert.ok(manifest.host_permissions.includes("https://api-edge.cognitive.microsofttranslator.com/*"));
  assert.match(backgroundSource, /import \{ translateWithBing, translateWithGoogle \}/);
  assert.match(backgroundSource, /service === "google" \|\| service === "bing"/);
  assert.match(backgroundSource, /return \{ \.\.\.result, service, direct: true/);
  assert.match(backgroundSource, /if \(\["google", "bing"\]\.includes\(service\)\)/);
});

test("Pi AI uses user-owned provider keys stored only in Chrome local storage", () => {
  assert.equal(manifest.background.service_worker, "extension-runtime/background.js");
  assert.match(optionsHtml, /id="ai-provider-list"/);
  assert.match(optionsHtml, /id="ai-provider-models"/);
  assert.match(optionsHtml, /id="ai-base-url"/);
  assert.match(optionsHtml, /id="ai-api-key" type="password"/);
  assert.match(optionsHtml, /仅保存在这台浏览器的本地存储/);
  assert.match(optionsSource, /chrome\.storage\.local\.set\(\{ aiProviderKeys \}\)/);
  assert.doesNotMatch(optionsHtml, /data-setting="aiApiKey"/);
  assert.match(backgroundSource, /\[AI_PROVIDER_KEYS_STORAGE\]: \{\}/);
  assert.match(backgroundSource, /translateWithPi\(\{/);
  assert.match(backgroundSource, /LIGHT_TRANSLATE_AI_CATALOG/);
  assert.match(aiSource, /importScripts/);
  assert.match(aiSource, /ai-translation-runtime\.js/);
  assert.doesNotMatch(aiSource, /@earendil-works\/pi-ai/);
  assert.match(aiRuntimeSource, /@earendil-works\/pi-ai/);
  assert.match(aiRuntimeSource, /api\/openai-responses/);
  assert.match(aiRuntimeSource, /api\/anthropic-messages/);
  assert.match(aiRuntimeSource, /api\/google-generative-ai/);
  assert.match(aiRuntimeSource, /api\/openai-completions/);
  assert.doesNotMatch(aiRuntimeSource, /\.lazy|Provider\s*}\s*from/);
  assert.match(buildSource, /bundle: true/);
  assert.match(buildSource, /splitting: false/);
  assert.match(buildSource, /entry\.kind === "dynamic-import"/);
  assert.doesNotMatch(backgroundSource, /apiEndpoint|127\.0\.0\.1:4317/);
});

test("page context menu toggles between translating and showing the source", () => {
  assert.ok(manifest.permissions.includes("contextMenus"));
  assert.match(backgroundSource, /PAGE_TRANSLATE_MENU_ID/);
  assert.match(backgroundSource, /initializePageTranslateMenu\(\);/);
  assert.match(backgroundSource, /contexts: \["all"\]/);
  assert.doesNotMatch(backgroundSource, /chrome\.contextMenus\.onShown/);
  assert.doesNotMatch(backgroundSource, /chrome\.contextMenus\.refresh/);
  assert.match(backgroundSource, /chrome\.tabs\.onActivated/);
  assert.match(backgroundSource, /LIGHT_TRANSLATE_STATUS_CHANGED/);
  assert.match(contentSource, /LIGHT_TRANSLATE_STATUS_CHANGED/);
  assert.match(contentSource, /notifyPageTranslationStatus\(\);/);
  assert.match(backgroundSource, /LIGHT_TRANSLATE_STATUS/);
  assert.match(backgroundSource, /translationVisible \? t\("contextMenu\.showSource"\) : t\("contextMenu\.translateTo", \{ language \}\)/);
  assert.match(backgroundSource, /chrome\.contextMenus\.onClicked/);
  assert.match(backgroundSource, /LIGHT_TRANSLATE_TOGGLE/);
});

test("popup translation CTA covers every phase and exposes visible errors", () => {
  assert.doesNotMatch(popupHtml, /progress-track|progress-bar/);
  assert.doesNotMatch(popupSource, /progressBar|popup\.page\.translating/);
  assert.match(popupHtml, /id="page-translation-error" class="page-error" role="alert" hidden/);
  assert.match(popupHtml, /id="translate-page"[^>]*aria-live="polite"/);
  assert.match(popupSource, /preparing: t\("popup\.page\.restore"\)/);
  assert.match(popupSource, /translating: t\("popup\.page\.restore"\)/);
  assert.match(popupSource, /translated: t\("popup\.page\.translated"\)/);
  assert.match(popupSource, /hidden: t\("popup\.page\.hidden"\)/);
  assert.match(popupSource, /error: t\("popup\.page\.retry"\)/);
  assert.match(popupSource, /showPageTranslationError\(status\.error \|\| t\("popup\.page\.errorFallback"\)\)/);
  assert.match(popupSource, /function clearPageTranslationError\(\)[\s\S]*elements\.pageTranslationError\.hidden = true/);
  assert.match(popupSource, /async function toggleCurrentPage\(\)[\s\S]*clearPageTranslationError\(\)/);
  assert.match(popupSource, /window\.close\(\)/);
  assert.match(backgroundSource, /chrome\.action\.setBadgeText\(\{ tabId, text: "" \}\)/);
  assert.match(backgroundSource, /chrome\.action\.setIcon\(\{ tabId, imageData \}\)/);
  assert.match(backgroundSource, /new OffscreenCanvas\(size, size\)/);
  assert.match(backgroundSource, /const radius = size === 16 \? 2\.4 : 4/);
  assert.doesNotMatch(backgroundSource, /setBadgeBackgroundColor|setBadgeTextColor/);
  assert.match(backgroundSource, /TRANSLATION_VISIBLE_PHASES/);
});

test("page translation floating ball can be shown, hidden and used as the page toggle", () => {
  assert.match(optionsHtml, /id="floating-ball-enabled" data-setting="floatingBallEnabled"/);
  assert.match(optionsHtml, /id="floating-ball-click-action" data-setting="floatingBallClickAction"/);
  assert.match(optionsHtml, /id="floating-ball-compact" data-setting="floatingBallCompact"/);
  assert.match(optionsHtml, /id="floating-ball-disabled-hosts"/);
  assert.match(optionsHtml, /id="floating-site-add"/);
  assert.match(optionsHtml, /id="floating-site-editor"/);
  assert.match(optionsHtml, /id="floating-site-bulk-toggle"/);
  assert.match(cssRuleBody(optionsCss, ".floating-site-add"), /background:\s*var\(--accent\)\s*!important/);
  assert.match(cssRuleBody(optionsCss, ".floating-site-add:hover"), /background:\s*var\(--accent-hover\)\s*!important/);
  assert.doesNotMatch(optionsCss, /#2f6d5b|#265c4d/i);
  assert.doesNotMatch(optionsHtml, /id="floating-advanced"|settings\.floating\.advanced|<details[^>]*floating-advanced/);
  assert.match(optionsHtml, /class="setting-row floating-ball-option" for="floating-ball-compact"/);
  assert.match(optionsHtml, /class="setting-row floating-ball-option" for="floating-ball-transparency"/);
  assert.doesNotMatch(optionsHtml, /id="floating-ball-side"|settings\.floating\.side/);
  assert.match(optionsHtml, /id="floating-ball-transparency" data-setting="floatingBallTransparency" type="number" min="0" max="100"/);
  assert.match(optionsHtml, /开启悬浮球/);
  assert.match(optionsHtml, /开启后，悬浮球会吸附在网页左右边缘/);
  assert.match(optionsSource, /floatingBallEnabled:\s*true/);
  assert.match(optionsSource, /floatingBallCompact:\s*false/);
  assert.match(optionsSource, /floatingBallDisabledHosts:\s*\{\}/);
  assert.match(optionsSource, /floatingBallClickAction:\s*"toggle"/);
  assert.match(optionsSource, /floatingBallSide:\s*"right"/);
  assert.match(optionsSource, /floatingBallTransparency:\s*30/);
  assert.match(contentSource, /floatingBallEnabled:\s*true/);
  assert.match(contentSource, /floatingBallCompact:\s*false/);
  assert.match(contentSource, /floatingBallDisabledHosts:\s*\{\}/);
  assert.match(contentSource, /floatingBallClickAction:\s*"toggle"/);
  assert.match(contentSource, /floatingBallSide:\s*"right"/);
  assert.match(contentSource, /floatingBallTransparency:\s*30/);
  assert.match(contentSource, /host\.id = "lyt-floating-root"/);
  assert.match(contentSource, /bindFloatingBallDragging\(elements\)/);
  assert.match(contentSource, /bindFloatingBallPanel\(elements\)/);
  assert.match(contentSource, /elements\.button\.addEventListener\("click", \(event\) =>/);
  assert.match(contentSource, /settings\.floatingBallClickAction === "panel"/);
  assert.match(contentSource, /role="dialog"/);
  assert.match(contentSource, /toggleFloatingBallPanel\(\)/);
  assert.match(contentSource, /togglePageTranslation\(\);/);
  assert.match(contentSource, /dock\.host\.hidden = !IS_TOP_FRAME[\s\S]*?floatingBallSessionHidden[\s\S]*?settings\.floatingBallEnabled !== true[\s\S]*?disabledForSite/);
  assert.match(contentSource, /if \(changes\.floatingBallEnabled\) syncFloatingBallVisibility\(\)/);
  assert.match(contentSource, /changes\.floatingBallCompact[\s\S]*?changes\.floatingBallClickAction[\s\S]*?changes\.floatingBallSide[\s\S]*?changes\.floatingBallTransparency/);
  assert.match(contentSource, /\(100 - transparency\) \/ 100/);
  assert.match(contentSource, /dock\.mark\.dataset\.state = phase/);
  assert.match(contentSource, /chrome\.runtime\.getURL\("assets\/icon-circle-transparent\.png"\)/);
  assert.match(contentSource, /<img src="\$\{floatingBallIconUrl\}" alt="" draggable="false">/);
  assert.ok(manifest.web_accessible_resources.some((entry) => entry.resources.includes("assets/icon-circle-transparent.png")));
  assert.ok(manifest.web_accessible_resources.some((entry) => entry.resources.includes("popup/popup.html")));
  assert.match(contentSource, /\.mark \{[\s\S]*?width: 28px;[\s\S]*?height: 28px;[\s\S]*?border-radius: 50%;[\s\S]*?background: #1c3029;/);
  assert.match(contentSource, /\.mark img \{[\s\S]*?width: 28px;[\s\S]*?height: 28px;[\s\S]*?border-radius: 50%;[\s\S]*?clip-path: circle\(50%\);[\s\S]*?object-fit: cover;/);
  assert.match(contentSource, /\.dock\[data-compact="true"\] \{ background: transparent; box-shadow: none; \}/);
  assert.match(contentSource, /\.dock\[data-compact="true"\] \.main::before \{[\s\S]*?background: rgba\(255, 255, 255, \.96\);[\s\S]*?box-shadow: 0 0 10px rgba\(0, 0, 0, \.08\);/);
  assert.match(contentSource, /\.dock\[data-compact="true"\]\[data-side="left"\] \.main::before \{ transform: translateX\(-18px\); \}/);
  assert.match(contentSource, /\.dock\[data-compact="true"\]\[data-side="right"\] \.main::before \{ transform: translateX\(18px\); \}/);
  assert.match(contentSource, /\.dock\[data-compact="true"\]\[data-side="left"\] \.mark \{ transform: translateX\(-18px\); \}/);
  assert.match(contentSource, /\.dock\[data-compact="true"\]\[data-side="right"\] \.mark \{ transform: translateX\(18px\); \}/);
  assert.match(contentSource, /\.dock\[data-compact="true"\]:hover \.main::before,[\s\S]*?\.dock\[data-compact="true"\]\[data-dragging="true"\] \.main::before \{[\s\S]*?transform: none;/);
  assert.match(contentSource, /\.dock\[data-compact="true"\]:hover \.mark \{[\s\S]*?transform: scale\(1\.03\);/);
  assert.match(contentSource, /\.dock\[data-compact="true"\]\[data-dragging="true"\] \.mark \{ transform: scale\(\.96\); \}/);
  assert.doesNotMatch(contentSource, /\.dock\[data-compact="true"\]:has\(\.main:focus-visible\) \.mark \{ transform: none; \}/);
  assert.doesNotMatch(contentSource, /\.dock\[data-compact="true"\] \.mark\s*\{[^}]*width:\s*22px/);
  assert.match(contentSource, /\.floating-settings-preview-mark \{[\s\S]*?width: 28px;[\s\S]*?height: 28px;[\s\S]*?\}[\s\S]*?\.floating-settings-preview-mark img \{ width: 28px; height: 28px;/);
  assert.match(contentSource, /\.floating-settings-preview-side \{[\s\S]*?justify-content: flex-end;[\s\S]*?overflow: hidden;/);
  assert.match(contentSource, /\.floating-settings\[data-compact="true"\] \.floating-settings-preview-mark \{ transform: translateX\(14px\); \}/);
  assert.match(contentSource, /const FLOATING_BALL_SIZE = 36/);
  assert.match(contentSource, /\.dock\[data-side="left"\] \{ border-radius: 0 18px 18px 0; \}/);
  assert.match(contentSource, /\.dock\[data-side="right"\] \{ border-radius: 18px 0 0 18px; \}/);
  assert.match(contentSource, /class="dock-close"/);
  assert.match(contentSource, /class="floating-settings"/);
  assert.match(contentSource, /toggleFloatingBallSettings\(\)/);
  assert.match(contentSource, /floatingBallSessionHidden = true/);
  assert.match(contentSource, /chrome\.storage\.sync\.set\(\{ floatingBallEnabled: false \}\)/);
  assert.match(contentSource, /floatingBallDisabledHosts: \{ \.\.\.\(settings\.floatingBallDisabledHosts \|\| \{\}\), \[host\]: true \}/);
  assert.match(contentSource, /function floatingBallRuleMatchesPage\(rule\)/);
  assert.match(contentSource, /hostname === domain \|\| hostname\.endsWith\(`\.\$\{domain\}`\)/);
  assert.match(contentSource, /\.replace\(\/\\\*\/g, "\.\*"\)/);
  assert.match(contentSource, /\.dock\[data-dragging="true"\] \.mark \{ transform: scale\(\.96\); \}/);
  assert.match(contentSource, /\.main:hover \+ \.dock-close/);
  assert.doesNotMatch(contentSource, /\.dock:active\s*\{[^}]*transform/);
  assert.match(contentSource, /\.main:active \.mark \{ transform: scale\(\.98\); \}/);
  assert.match(contentSource, /\.dock\[data-dragging="true"\] \.dock-close \{[\s\S]*?opacity: 0;[\s\S]*?visibility: hidden;[\s\S]*?pointer-events: none;/);
  assert.match(contentSource, /background: var\(--accent\)/);
  assert.doesNotMatch(contentSource, /\.dock:focus-within,/);
  assert.match(contentSource, /\.dock:has\(\.main:focus-visible\)/);
  assert.match(contentSource, /chrome\.runtime\.getURL\("popup\/popup\.html\?surface=floating-ball"\)/);
  assert.match(contentSource, /<iframe class="panel-frame" title="\$\{t\("content\.dock\.panelLabel"\)\}"><\/iframe>/);
  assert.match(contentSource, /dock\.panelFrame\.src = dock\.floatingHomeUrl/);
  assert.match(contentSource, /dock\.panelFrame\.removeAttribute\("src"\)/);
  assert.match(contentSource, /event\.source !== elements\.panelFrame\.contentWindow/);
  assert.match(contentSource, /LIGHT_TRANSLATE_FLOATING_HOME_SIZE/);
  assert.match(contentSource, /LIGHT_TRANSLATE_FLOATING_HOME_CLOSE/);
  assert.match(popupSource, /IS_FLOATING_HOME[\s\S]*surface"\) === "floating-ball"/);
  assert.match(popupSource, /function setupFloatingHomeBridge\(\)/);
  assert.match(popupSource, /function closePopupSurface\(\)/);
  assert.match(popupSource, /window\.parent\.postMessage\(\{ type: "LIGHT_TRANSLATE_FLOATING_HOME_CLOSE" \}, "\*"\)/);
  assert.doesNotMatch(contentSource, /class="panel-source-language"/);
  assert.doesNotMatch(contentSource, /function saveFloatingPanelSetting\(key, value, control\)/);
  assert.match(contentSource, /function updateFloatingBallPanelPosition\(\)/);
  assert.match(contentSource, /position: fixed;/);
  assert.match(optionsSource, /function bindStorageSynchronization\(\)/);
  assert.match(optionsSource, /chrome\.storage\.onChanged\.addListener/);
  assert.match(optionsSource, /function renderFloatingBallDisabledHosts\(\)/);
  assert.match(optionsSource, /function removeFloatingBallDisabledHost\(event\)/);
  assert.match(optionsSource, /function openFloatingSiteEditor\(rule = ""\)/);
  assert.match(optionsSource, /async function saveFloatingSiteRule\(event\)/);
  assert.match(optionsSource, /async function deleteSelectedFloatingSiteRules\(\)/);
});

test("compact floating ball moves the visible shell and logo together", () => {
  assert.match(contentSource, /\.dock\[data-compact="true"\] \{ background: transparent; box-shadow: none; \}/);
  assert.match(contentSource, /\.dock\[data-compact="true"\] \.main::before \{[\s\S]*?background: rgba\(255, 255, 255, \.96\);[\s\S]*?box-shadow: 0 0 10px rgba\(0, 0, 0, \.08\);/);
  assert.match(contentSource, /\.dock\[data-compact="true"\]\[data-side="left"\] \.main::before \{ transform: translateX\(-18px\); \}/);
  assert.match(contentSource, /\.dock\[data-compact="true"\]\[data-side="right"\] \.main::before \{ transform: translateX\(18px\); \}/);
  assert.match(contentSource, /\.dock\[data-compact="true"\]\[data-side="left"\] \.mark \{ transform: translateX\(-18px\); \}/);
  assert.match(contentSource, /\.dock\[data-compact="true"\]\[data-side="right"\] \.mark \{ transform: translateX\(18px\); \}/);
  assert.match(contentSource, /\.dock\[data-compact="true"\]:hover \.main::before,[\s\S]*?\.dock\[data-compact="true"\]\[data-dragging="true"\] \.main::before \{[\s\S]*?transform: none;/);
  assert.match(contentSource, /\.dock\[data-compact="true"\]:hover \.mark \{[\s\S]*?transform: scale\(1\.03\);/);
  assert.match(contentSource, /\.dock\[data-compact="true"\]\[data-dragging="true"\] \.mark \{ transform: scale\(\.96\); \}/);
});

test("general content runtime is top-frame-only and cannot reinject into its blank panel frame", () => {
  const generalScript = manifest.content_scripts.find((entry) => entry.js?.includes("content/content.js"));
  const frameGuardIndex = contentSource.indexOf("if (window !== window.top) return;");
  const uiStateIndex = contentSource.indexOf("let dock = null;");
  const settingsLoadIndex = contentSource.indexOf("chrome.storage.sync.get(DEFAULT_SETTINGS)");
  const uiSetupIndex = contentSource.indexOf("ensureContentUi();", settingsLoadIndex);

  assert.equal(generalScript.all_frames, false);
  assert.equal(generalScript.match_about_blank, undefined);
  assert.ok(frameGuardIndex >= 0 && frameGuardIndex < uiStateIndex);
  assert.ok(settingsLoadIndex >= 0 && uiSetupIndex > settingsLoadIndex);
});

test("page language detection samples text incrementally without forcing full-page layout", () => {
  assert.match(contentSource, /function collectPageLanguageSample\(maxChars = 4000\)/);
  assert.match(contentSource, /document\.createTreeWalker\(root, NodeFilter\.SHOW_TEXT\)/);
  assert.match(contentSource, /const sample = collectPageLanguageSample\(\)/);
  assert.doesNotMatch(contentSource, /document\.body\?\.innerText|document\.body\.innerText/);
});

test("manga pages expose one gated batch control and translate lazy images near the viewport", () => {
  assert.match(contentSource, /class="manga-action"/);
  assert.match(contentSource, /function toggleMangaPageTranslation\(\)/);
  assert.match(contentSource, /new IntersectionObserver/);
  assert.match(contentSource, /const MANGA_PAGE_CONCURRENCY = 2/);
  assert.match(contentSource, /Core\.isNearViewport\(image\.getBoundingClientRect\(\), window\.innerHeight, margin\)/);
  assert.match(contentSource, /scheduleMangaPageScan\(\)/);
  assert.match(contentSource, /function isMangaPageFeatureEnabled\(\)/);
  assert.match(contentSource, /if \(imageTranslationDestroyed \|\| !isMangaPageFeatureEnabled\(\)\)/);
});

test("image observation ignores unrelated layout attributes and scans only when image content changes", () => {
  const imageObserver = contentSource.match(
    /imageSourceObserver = new MutationObserver\([\s\S]*?imageSourceObserver\.observe\(document\.documentElement, \{[\s\S]*?\n    \}\);/,
  )?.[0] || "";

  assert.match(imageObserver, /attributeFilter: \["src", "srcset", "sizes"\]/);
  assert.doesNotMatch(imageObserver, /"class"|"style"|"hidden"|"open"/);
  assert.match(imageObserver, /mutation\.target instanceof HTMLImageElement/);
  assert.match(imageObserver, /mangaDiscoveryEnabled[\s\S]*?nodeContainsImage/);
});

test("floating ball supports free dragging and snaps to the nearest side", () => {
  assert.match(contentSource, /addEventListener\("pointerdown"/);
  assert.match(contentSource, /window\.addEventListener\("pointermove", handlePointerMove, true\)/);
  assert.match(contentSource, /window\.addEventListener\("pointerup", finishDrag, true\)/);
  assert.match(contentSource, /window\.addEventListener\("pointercancel", finishDrag, true\)/);
  assert.match(contentSource, /setPointerCapture\(event\.pointerId\)/);
  assert.match(contentSource, /Pointer capture is optional because movement is tracked on window/);
  assert.match(contentSource, /const deltaX = event\.clientX - floatingBallDrag\.startX/);
  assert.match(contentSource, /Math\.hypot\(deltaX, deltaY\) < FLOATING_BALL_DRAG_THRESHOLD/);
  assert.match(contentSource, /floatingBallDrag\.startLeft \+ deltaX/);
  assert.match(contentSource, /suppressFloatingBallClick = event\.type === "pointerup"/);
  assert.match(contentSource, /rect\.left \+ rect\.width \/ 2 <= window\.innerWidth \/ 2 \? "left" : "right"/);
  assert.match(contentSource, /getFloatingBallSideLeft\(side\)/);
  assert.match(contentSource, /settings\.floatingBallSide = side/);
  assert.match(contentSource, /chrome\.storage\.local\.set\(\{ \[FLOATING_BALL_STORAGE_KEY\]: floatingBallPosition \}\)/);
  assert.match(contentSource, /chrome\.storage\.sync\.set\(\{ floatingBallSide: side \}\)/);
  assert.match(contentSource, /const FLOATING_BALL_EDGE_GAP = 0/);
  assert.match(contentSource, /window\.addEventListener\("resize", applyFloatingBallPosition/);
  assert.match(contentSource, /touch-action: none/);
  assert.match(contentSource, /\.mark img \{[\s\S]*?pointer-events: none;[\s\S]*?-webkit-user-drag: none;/);
  assert.match(contentSource, /data-dragging="true"/);
});
