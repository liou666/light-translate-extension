const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = join(__dirname, "..");
const source = readFileSync(join(root, "content", "youtube.js"), "utf8");
const css = readFileSync(join(root, "content", "youtube.css"), "utf8");
const background = readFileSync(join(root, "background.js"), "utf8");
const optionsSource = readFileSync(join(root, "options", "options.js"), "utf8");
const options = readFileSync(join(root, "options", "options.html"), "utf8");
const manifest = JSON.parse(readFileSync(join(root, "manifest.json"), "utf8"));

function runSyncControl({ on = false, error = "", displayMode = "bilingual" } = {}) {
  const syncControlSource = source.match(/function syncControl\(\) \{[\s\S]*?\n  \}/)?.[0];
  assert.ok(syncControlSource, "syncControl should remain extractable for state tests");

  const classes = new Set();
  const toggleLabel = {
    classList: {
      toggle(name, force) {
        if (force) classes.add(name); else classes.delete(name);
      },
    },
    dataset: {},
    title: "",
  };
  const switchAttributes = {};
  const switchInput = {
    checked: false,
    setAttribute(name, value) { switchAttributes[name] = value; },
    title: "",
  };
  const label = { textContent: "" };
  const languageValue = { textContent: "" };
  const displayValue = { textContent: "" };
  const shadowRoot = {
    querySelector(selector) {
      return {
        ".toggle": toggleLabel,
        ".switch-input": switchInput,
        ".label": label,
        ".language-item .value": languageValue,
        ".display-item .value": displayValue,
      }[selector] || null;
    },
    querySelectorAll() { return []; },
  };
  const state = {
    settings: {
      youtubeBilingualEnabled: true,
      youtubeBilingualOn: on,
      youtubeSubtitleDisplayMode: displayMode,
    },
    error,
    host: { shadowRoot },
  };

  vm.runInNewContext(`${syncControlSource}\nsyncControl();`, {
    state,
    isOn: () => Boolean(state.settings.youtubeBilingualEnabled && state.settings.youtubeBilingualOn),
    t: (key, variables) => key === "youtube.failure" ? `failure:${variables.reason}` : key,
    effectiveTargetLanguage: () => "zh-Hans",
    youtubeLanguageDisplayName: (language) => `language:${language}`,
  });

  return { classes, displayValue, label, languageValue, switchAttributes, switchInput, toggleLabel };
}

function runIsTrustedOutsideClick({ isTrusted, path }, host = {}) {
  const functionSource = source.match(/function isTrustedOutsideClick\(event, host\) \{[\s\S]*?\n  \}/)?.[0];
  assert.ok(functionSource, "outside-click guard should remain extractable for behavior tests");
  return vm.runInNewContext(`${functionSource}\nisTrustedOutsideClick(event, host);`, {
    event: { isTrusted, composedPath: () => path },
    host,
  });
}

function runResolveYoutubeTranslationChoice(settings) {
  const start = source.indexOf("function resolveYoutubeTranslationChoice()");
  const end = source.indexOf("\n  function cacheKey", start);
  assert.ok(start >= 0 && end > start, "subtitle service resolver should remain extractable");
  const functionSource = source.slice(start, end);
  const result = vm.runInNewContext(`${functionSource}\nresolveYoutubeTranslationChoice();`, {
    state: { settings },
    decodeURIComponent,
  });
  return JSON.parse(JSON.stringify(result));
}

test("YouTube bilingual control is independently mounted in the player", () => {
  assert.match(source, /#movie_player/);
  assert.match(source, /\.ytp-right-controls/);
  assert.match(source, /\.ytp-subtitles-button/);
  assert.match(source, /Array\.from\(state\.controls\.children\)/);
  assert.match(source, /captions\?\.parentNode === state\.controls/);
  assert.doesNotMatch(source, /state\.controls\.insertBefore\(host, captions\.nextSibling\)/);
  assert.match(source, /yt-navigate-finish/);
  assert.match(source, /youtubeBilingualOn/);
  assert.match(source, /attachShadow\(\{ mode: "open" \}\)/);
  assert.match(source, /host\.className = "light-translate-youtube-host"/);
  assert.doesNotMatch(source, /host\.className = "ytp-button"/);
  assert.match(source, /LightTranslateYoutube/);
  assert.match(source, /LightTranslateYoutubeTimedText/);
  assert.match(source, /LightTranslateYoutubeTimedText/);
  assert.match(source, /youtubeBilingualTargetLanguage/);
  assert.match(source, /buildControlMenu/);
  assert.match(source, /YOUTUBE_LANGUAGES/);
  assert.match(source, /querySelector\("\.toggle"\)/);
  assert.match(source, /--yt-accent:#f04a17/);
  assert.match(source, /--yt-panel:rgba\(28,28,28,\.94\)/);
  assert.match(source, /:host\{[^}]*line-height:normal;text-shadow:none\}/);
  assert.match(source, /--yt-control-bg:#525252/);
  assert.match(source, /\.root\{position:relative;box-sizing:border-box;height:32px;margin:auto 4px;[^}]*letter-spacing:0;text-transform:none;text-shadow:none/);
  assert.match(source, /\.control-surface\{[^}]*height:32px;display:flex;align-items:center;overflow:hidden;border-radius:9px;background:var\(--yt-control-bg\)/);
  assert.match(source, /\.toggle,\.more\{[^}]*height:32px[^}]*background:transparent[^}]*text-shadow:none/);
  assert.match(source, /\.toggle\{position:relative;min-width:0;padding:0 8px\}/);
  assert.match(source, /\.label\{margin-right:8px;[^}]*font:600 13px\/18px[^}]*text-shadow:none\}/);
  assert.match(source, /\.switch-input\{position:absolute;width:1px;height:1px;[^}]*opacity:0;pointer-events:none\}/);
  assert.match(source, /\.switch-track\{[^}]*width:28px;height:16px[^}]*border-radius:999px[^}]*pointer-events:none/);
  assert.match(source, /\.switch-knob\{[^}]*width:12px;height:12px[^}]*background:#838598/);
  assert.match(source, /\.switch-input:checked \+ \.switch-track\{background:var\(--yt-accent\)\}/);
  assert.match(source, /\.switch-input:checked \+ \.switch-track \.switch-knob\{background:#fff;transform:translateX\(12px\)\}/);
  assert.doesNotMatch(source, /\.toggle:focus-within/);
  assert.match(source, /\.switch-input:focus-visible \+ \.switch-track\{[^}]*0 0 0 2px rgba\(255,255,255,\.68\)/);
  assert.match(source, /\.control-divider\{width:1px;height:18px;[^}]*background:rgba\(255,255,255,\.18\)/);
  assert.match(source, /@media\(max-width:700px\)\{\.label\{display:none\}\.toggle\{padding:0 7px\}/);
  assert.match(source, /@media\(prefers-reduced-motion:reduce\)/);
  assert.match(source, /\.menu\{[^}]*background:var\(--yt-panel\)/);
  assert.match(source, /\.language-menu\{[^}]*width:248px/);
  assert.match(source, /switchTrack\.className = "switch-track"/);
  assert.match(source, /switchKnob\.className = "switch-knob"/);
  assert.match(source, /divider\.className = "control-divider"/);
  assert.match(source, /surface\.className = "control-surface"/);
  assert.match(source, /switchInput\.type = "checkbox"/);
  assert.match(source, /switchInput\.setAttribute\("role", "switch"\)/);
  assert.match(source, /className = "item-icon"/);
  assert.match(source, /className = "more"; more\.innerHTML = '<svg/);
  assert.match(source, /more\.setAttribute\("aria-label", t\("youtube\.settings"\)\)/);
  assert.match(source, /toggleLabel\.append\(mark, label, switchInput, switchTrack\)/);
  assert.match(source, /surface\.append\(toggleLabel, divider, more\); root\.append\(surface, menu\)/);
  assert.match(source, /switchInput\.addEventListener\("change", \(\) => setYoutubeBilingualOn\(switchInput\.checked\)\)/);
  assert.doesNotMatch(source, /addEventListener\("click", toggle\)/);
  assert.match(source, /switchInput\.setAttribute\("aria-label", t\("youtube\.subtitleToggle"\)\)/);
  assert.match(source, /className = "language-picker-trigger language-item"/);
  assert.match(source, /youtubeSubtitleDisplayMode: "bilingual"/);
  assert.match(source, /className = "language-picker-trigger display-item"/);
  assert.match(source, /\[\["bilingual", "youtube\.displayBilingual"\], \["translation", "youtube\.displayTranslation"\]\]/);
  assert.match(source, /chrome\.storage\.sync\.set\(\{ youtubeSubtitleDisplayMode: displayMode \}\)/);
  assert.match(source, /youtubeSubtitleDisplayMode !== "translation"/);
  assert.match(source, /className = "language-search"/);
  assert.match(source, /className = "language-option"/);
  assert.match(source, /filterYoutubeLanguageOptions/);
  assert.match(source, /LIGHT_TRANSLATE_OPEN_SETTINGS/);
  assert.match(source, /section: "subtitles"/);
  assert.match(background, /openOptionsSection\(message\.section,\s*\{/);
  assert.match(background, /options\/options\.html/);
  assert.match(background, /target\.hash = section/);
  assert.match(optionsSource, /window\.addEventListener\("hashchange"/);
  assert.match(options, /id="youtube-bilingual-enabled"/);
  assert.match(options, /id="youtube-subtitle-display-mode" data-setting="youtubeSubtitleDisplayMode"/);
});

test("YouTube captions keep source and translation in a Sider-style overlay", () => {
  assert.match(source, /#ytp-caption-window-container/);
  assert.match(source, /\.ytp-caption-segment/);
  assert.match(source, /timeupdate/);
  assert.match(source, /setSubtitleCues/);
  assert.match(source, /light-translate:youtube-cues/);
  assert.match(source, /lyt-youtube-native-hidden/);
  assert.match(source, /LIGHT_TRANSLATE_BATCH/);
  assert.match(source, /translationOnly/);
  assert.match(source, /getComputedStyle\(segment\)/);
  assert.match(source, /--lyt-youtube-caption-color/);
  assert.match(source, /--lyt-youtube-caption-background/);
  assert.match(css, /var\(--lyt-youtube-caption-color\)/);
  assert.match(css, /var\(--lyt-youtube-caption-background\)/);
  assert.doesNotMatch(css, /#ffd4c8/);
  assert.match(css, /#light-translate-youtube-control\s*\{[^}]*display:\s*inline-flex\s*!important/);
  assert.match(css, /#light-translate-youtube-control\s*\{[^}]*flex:\s*0 0 auto\s*!important/);
  assert.match(css, /#light-translate-youtube-control\s*\{[^}]*align-self:\s*stretch\s*!important/);
  assert.match(css, /#light-translate-youtube-control\s*\{[^}]*height:\s*100%\s*!important/);
  assert.match(css, /#light-translate-youtube-control\s*\{[^}]*transform:\s*none\s*!important/);
  assert.match(css, /#light-translate-youtube-control\s*\{[^}]*text-shadow:\s*none\s*!important/);
  assert.match(css, /#light-translate-youtube-control::before,\s*#light-translate-youtube-control::after\s*\{[^}]*content:\s*none\s*!important/);
  assert.match(css, /--lyt-youtube-accent:\s*#f04a17/);
  assert.match(css, /color:\s*var\(--lyt-youtube-accent\)/);
});

test("YouTube subtitles can follow page translation or use a dedicated service and AI model", () => {
  assert.deepEqual(
    runResolveYoutubeTranslationChoice({
      youtubeTranslationService: "inherit",
      translationService: "ai",
      aiProvider: "openai",
      aiModel: "gpt-page",
    }),
    { service: "ai", provider: "openai", model: "gpt-page" },
  );
  assert.deepEqual(
    runResolveYoutubeTranslationChoice({
      youtubeTranslationService: "bing",
      translationService: "ai",
      aiProvider: "openai",
      aiModel: "gpt-page",
    }),
    { service: "bing", provider: "", model: "" },
  );
  assert.deepEqual(
    runResolveYoutubeTranslationChoice({
      youtubeTranslationService: "ai:deepseek:deepseek%3Av4%2Fflash",
      translationService: "google",
    }),
    { service: "ai", provider: "deepseek", model: "deepseek:v4/flash" },
  );

  assert.match(source, /youtubeTranslationService: "inherit"/);
  assert.match(source, /setCues\(await translateCueTimeline\(sourceCues\)\)/);
  assert.doesNotMatch(source, /timedText\.getCues\(normalizeYoutubeLanguage/);
  assert.match(source, /service: translationChoice\.service/);
  assert.match(source, /aiProvider: translationChoice\.provider/);
  assert.match(source, /aiModel: translationChoice\.model/);
  assert.match(background, /getAiConfiguration\(\{\s*provider: payload\?\.aiProvider,\s*model: payload\?\.aiModel,/);
  assert.match(options, /id="youtube-translation-service"/);
  assert.match(options, /id="test-youtube-translation-service"/);
  assert.match(optionsSource, /function renderYoutubeTranslationChoices/);
  assert.match(optionsSource, /youtubeTranslationService: "inherit"/);
});

test("YouTube can generate a bilingual timeline from the video audio", () => {
  assert.match(source, /className = "item ai-subtitle-item"/);
  assert.match(source, /generateAiSubtitles/);
  assert.match(source, /light-translate:youtube-audio-source/);
  assert.match(source, /LIGHT_TRANSLATE_YOUTUBE_TRANSCRIBE/);
  assert.match(source, /LIGHT_TRANSLATE_YOUTUBE_TRANSCRIBE_CANCEL/);
  assert.match(source, /youtubeAiSubtitleProvider: "auto"/);
  assert.match(source, /state\.aiSubtitleStatus = "transcribing"/);
  assert.match(source, /state\.aiSubtitleStatus = "translating"/);
  assert.match(source, /setCues\(translated\)/);
  assert.match(css, /\.lyt-youtube-subtitles__ai-state/);
  assert.match(css, /\.lyt-youtube-subtitles__ai-action/);
  assert.match(background, /transcribeYoutubeAudio/);
  assert.match(background, /isAllowedYoutubeAudioUrl/);
  assert.match(background, /YOUTUBE_AUDIO_MAX_BYTES/);
  assert.match(background, /timestamp_granularities\[\]/);
  assert.match(options, /id="youtube-ai-subtitle-provider" data-setting="youtubeAiSubtitleProvider"/);
  assert.match(optionsSource, /youtubeAiSubtitleProvider: "auto"/);
});

test("YouTube toggle exposes compact on, off, display, and error states", () => {
  const off = runSyncControl({ on: false, error: "stale failure" });
  assert.equal(off.classes.has("on"), false);
  assert.equal(off.classes.has("error"), false, "an inactive control should not retain a stale error state");
  assert.equal(off.switchInput.checked, false);
  assert.equal(off.switchAttributes["aria-label"], "youtube.subtitleToggle");
  assert.equal(off.switchInput.title, "youtube.turnOn");
  assert.equal(off.label.textContent, "youtube.bilingual");

  const bilingual = runSyncControl({ on: true });
  assert.equal(bilingual.classes.has("on"), true);
  assert.equal(bilingual.switchInput.checked, true);
  assert.equal(bilingual.switchAttributes["aria-label"], "youtube.subtitleToggle");
  assert.equal(bilingual.switchInput.title, "youtube.turnOff");
  assert.equal(bilingual.toggleLabel.dataset.displayMode, "bilingual");
  assert.equal(bilingual.label.textContent, "youtube.bilingual");
  assert.equal(bilingual.languageValue.textContent, "language:zh-Hans");
  assert.equal(bilingual.displayValue.textContent, "youtube.displayBilingual");

  const translation = runSyncControl({ on: true, displayMode: "translation" });
  assert.equal(translation.toggleLabel.dataset.displayMode, "translation");
  assert.equal(translation.label.textContent, "youtube.translation");
  assert.equal(translation.displayValue.textContent, "youtube.displayTranslation");

  const failed = runSyncControl({ on: true, error: "network" });
  assert.equal(failed.classes.has("error"), true);
  assert.equal(failed.switchAttributes["aria-label"], "youtube.subtitleToggle");
  assert.equal(failed.switchInput.title, "failure:network");
});

test("YouTube settings stay open for synthetic caption clicks and close for real outside clicks", () => {
  const host = {};
  assert.equal(runIsTrustedOutsideClick({ isTrusted: false, path: [] }, host), false);
  assert.equal(runIsTrustedOutsideClick({ isTrusted: true, path: [host] }, host), false);
  assert.equal(runIsTrustedOutsideClick({ isTrusted: true, path: [] }, host), true);
  assert.match(source, /if \(!isTrustedOutsideClick\(event, host\)\) return;/);
  assert.match(source, /forceNativeCaptionsOn\(\).*button\.click\(\)/s);
});

test("YouTube content assets are shipped by the extension", () => {
  const entry = manifest.content_scripts.find((item) => item.js.includes("content/youtube.js"));
  assert.ok(entry.js.includes("content/youtube.js"));
  assert.ok(entry.css.includes("content/youtube.css"));
  assert.equal(entry.run_at, "document_end");
  assert.equal(entry.all_frames, true);
});
