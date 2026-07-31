(function initLightTranslateYoutube() {
  "use strict";

  if (!/(^|\.)youtube\.com$/i.test(location.hostname)) return;
  if (globalThis.LightTranslateYoutube?.version) return;

  const I18n = globalThis.LightTranslateI18n;
  const t = (key, variables) => I18n.t(key, variables);

  const DEFAULTS = {
    uiLanguage: "auto",
    sourceLanguage: "auto", targetLanguage: "zh-Hans", translationService: "ai",
    aiProvider: "openai", aiModel: "gpt-5.4-nano",
    aiExpert: "general", contextAwareTranslation: false, translationOnly: false,
    youtubeBilingualEnabled: true, youtubeBilingualOn: false, youtubeBilingualTargetLanguage: "",
    youtubeTranslationService: "inherit",
    youtubeSubtitleDisplayMode: "bilingual",
    youtubeAiSubtitleProvider: "auto",
  };
  const YOUTUBE_LANGUAGES = [
    ["zh-Hant", "Traditional Chinese", "中文（繁體）"],
    ["zh-Hans", "Simplified Chinese", "中文（简体）"],
    ["en", "English", "English"], ["es", "Spanish", "Español"],
    ["fr", "French", "Français"], ["ja", "Japanese", "日本語"],
    ["ko", "Korean", "한국어"], ["de", "German", "Deutsch"],
    ["pt", "Portuguese", "Português"], ["ru", "Russian", "Русский"],
    ["ar", "Arabic", "العربية"],
  ];
  const state = {
    settings: { ...DEFAULTS }, player: null, video: null, controls: null,
    host: null, overlay: null, nativeCaptions: null, captionObserver: null,
    pageObserver: null, route: "", cues: [], activeCueKey: "", fallbackText: "",
    request: 0, error: "", cache: new Map(), timer: 0, controlAbort: null,
    audioSource: null, aiSubtitleStatus: "idle", aiSubtitleError: "",
    aiSubtitleErrorCode: "", aiSubtitleToken: "", noCaptionConfirmed: false,
    noCaptionTimer: 0,
  };

  const api = globalThis.LightTranslateYoutube = {
    version: "2.0.0",
    setCues,
    setSubtitleCues: setCues,
    clearCues() { state.cues = []; state.activeCueKey = ""; renderAtCurrentTime(); },
    updateTime(time) { renderAt(Number(time) || 0); },
    remount,
    getState() {
      return {
        enabled: isOn(),
        route: state.route,
        cueCount: state.cues.length,
        aiSubtitleStatus: state.aiSubtitleStatus,
        hasAudioSource: Boolean(state.audioSource),
      };
    },
  };

  // MAIN-world parsers cannot access this isolated-world object, so accept a DOM bridge too.
  document.addEventListener("light-translate:youtube-cues", (event) => setCues(event.detail));
  document.addEventListener("light-translate:youtube-track-ready", loadTimedTextCues);
  document.addEventListener("light-translate:youtube-audio-source", (event) => setYoutubeAudioSource(event.detail));
  document.addEventListener("yt-navigate-start", resetForNavigation);
  document.addEventListener("yt-navigate-finish", remount);
  document.addEventListener("yt-page-data-updated", ensureMounted);
  chrome.storage.onChanged.addListener(onSettingsChanged);
  initialize();

  async function initialize() {
    try { state.settings = { ...DEFAULTS, ...(await chrome.storage.sync.get(DEFAULTS)) }; } catch (_) {}
    I18n.setLocale(state.settings.uiLanguage);
    state.pageObserver = new MutationObserver(ensureMounted);
    state.pageObserver.observe(document.documentElement, { childList: true, subtree: true });
    ensureMounted();
    requestYoutubeAudioSource();
    state.timer = window.setInterval(ensureMounted, 1000);
  }

  function onSettingsChanged(changes, area) {
    if (area !== "sync") return;
    for (const [key, value] of Object.entries(changes)) if (key in DEFAULTS) state.settings[key] = value.newValue;
    if (changes.uiLanguage) {
      I18n.setLocale(state.settings.uiLanguage);
      remount();
      return;
    }
    if (!isOn()) state.error = "";
    if (!state.settings.youtubeBilingualEnabled) unmount(); else ensureMounted();
    if (
      changes.youtubeBilingualTargetLanguage
      || changes.targetLanguage
      || changes.sourceLanguage
      || changes.youtubeTranslationService
      || changes.translationService
      || changes.aiProvider
      || changes.aiModel
    ) {
      state.cues = []; state.cache.clear(); state.activeCueKey = "";
      if (isOn()) loadTimedTextCues();
    }
    syncControl();
    renderAtCurrentTime(true);
  }

  function currentRoute() { return new URL(location.href).searchParams.get("v") || location.pathname; }
  function isWatchPage() { return location.pathname === "/watch" || location.pathname.startsWith("/shorts/"); }
  function isOn() { return Boolean(state.settings.youtubeBilingualEnabled && state.settings.youtubeBilingualOn); }

  function ensureMounted() {
    if (!state.settings.youtubeBilingualEnabled || !isWatchPage()) { unmount(); return; }
    const player = document.querySelector("#movie_player, ytd-player .html5-video-player, .html5-video-player");
    const controls = player?.querySelector(".ytp-right-controls");
    const video = player?.querySelector("video");
    if (!player || !controls || !video) return;
    const route = currentRoute();
    const intact = state.player === player && state.controls === controls && state.host?.isConnected && state.overlay?.isConnected;
    if (!intact || state.route !== route) {
      if (state.route && state.route !== route) resetForNavigation(); else unmount();
      state.player = player; state.controls = controls; state.video = video; state.route = route;
      mountControl(); mountOverlay(); bindVideo(); bindNativeCaptions();
      requestYoutubeAudioSource();
    } else bindNativeCaptions();
    if (isOn()) forceNativeCaptionsOn();
  }

  function mountControl() {
    state.controlAbort = new AbortController();
    const host = document.createElement("span");
    host.id = "light-translate-youtube-control";
    // Do not use YouTube's .ytp-button class here. It adds a ::before hover
    // capsule and inherited text shadow, which duplicates our Shadow DOM UI.
    host.className = "light-translate-youtube-host";
    host.setAttribute("data-light-translate", "youtube-bilingual-control");
    const shadow = host.attachShadow({ mode: "open" });
    const style = document.createElement("style");
    style.textContent = `
      :host{--yt-accent:#f04a17;--yt-accent-soft:rgba(240,74,23,.2);--yt-control-bg:#525252;--yt-switch-off:#3d3f4b;--yt-panel:rgba(28,28,28,.94);--yt-hover:rgba(255,255,255,.1);--yt-secondary:rgba(255,255,255,.7);--yt-focus:#ff9b80;display:inline-flex;align-items:center;width:auto;height:100%;vertical-align:top;overflow:visible;line-height:normal;text-shadow:none}
      .root{position:relative;box-sizing:border-box;height:32px;margin:auto 4px;color:#eee;font:500 13px/18px Roboto,Arial,sans-serif;letter-spacing:0;text-transform:none;text-shadow:none;-webkit-font-smoothing:antialiased}
      .control-surface{box-sizing:border-box;height:32px;display:flex;align-items:center;overflow:hidden;border-radius:9px;background:var(--yt-control-bg);box-shadow:inset 0 0 0 1px rgba(255,255,255,.06),0 1px 2px rgba(0,0,0,.22)}
      .toggle,.more{all:unset;box-sizing:border-box;height:32px;display:flex;align-items:center;background:transparent;color:inherit;cursor:pointer;text-shadow:none;transition:color .14s cubic-bezier(.2,.8,.2,1),background .14s cubic-bezier(.2,.8,.2,1)}
      .toggle{position:relative;min-width:0;padding:0 8px}
      .more{width:32px;justify-content:center;padding:0;color:rgba(255,255,255,.86);font-size:0;letter-spacing:0}
      .toggle:hover,.more:hover{background:rgba(255,255,255,.07);color:#fff}
      .toggle:active,.more:active{background:rgba(255,255,255,.12)}
      .more:focus-visible{outline:0;box-shadow:inset 0 0 0 2px var(--yt-focus)}
      .toggle.error{color:#ffd2c8}
      .mark{display:grid;place-items:center;width:18px;height:18px;flex:0 0 18px;margin-right:6px;color:currentColor}
      .mark svg{width:18px;height:18px}
      .label{margin-right:8px;white-space:nowrap;font:600 13px/18px Roboto,Arial,sans-serif;text-shadow:none}
      .switch-input{position:absolute;width:1px;height:1px;margin:0;padding:0;opacity:0;pointer-events:none}
      .switch-track{position:relative;box-sizing:border-box;width:28px;height:16px;flex:0 0 28px;padding:2px;border-radius:999px;background:var(--yt-switch-off);box-shadow:inset 0 0 0 1px rgba(255,255,255,.04);pointer-events:none;transition:background .14s cubic-bezier(.2,.8,.2,1)}
      .switch-knob{display:block;width:12px;height:12px;border-radius:50%;background:#838598;box-shadow:0 1px 2px rgba(0,0,0,.32);transition:background .14s cubic-bezier(.2,.8,.2,1),transform .14s cubic-bezier(.2,.8,.2,1)}
      .switch-input:checked + .switch-track{background:var(--yt-accent)}
      .switch-input:checked + .switch-track .switch-knob{background:#fff;transform:translateX(12px)}
      .switch-input:focus-visible + .switch-track{box-shadow:inset 0 0 0 1px rgba(255,255,255,.04),0 0 0 2px rgba(255,255,255,.68)}
      .toggle.on .mark{color:#ff8062}
      .toggle.on .label{color:#fff}
      .toggle.error .switch-track{background:#e65a49}
      .control-divider{width:1px;height:18px;flex:0 0 1px;background:rgba(255,255,255,.18);pointer-events:none}
      .more svg{width:20px;height:20px;fill:currentColor}
      .menu{position:absolute;z-index:2147483647;box-sizing:border-box;right:0;bottom:calc(100% + 8px);width:304px;padding:8px;border:1px solid rgba(255,255,255,.12);border-radius:12px;background:var(--yt-panel);box-shadow:0 8px 24px rgba(0,0,0,.45);backdrop-filter:blur(10px);color:#fff;font-family:Roboto,Arial,sans-serif}
      .menu[hidden]{display:none}
      .item{all:unset;box-sizing:border-box;width:100%;height:48px;padding:0 12px;display:flex;align-items:center;gap:14px;border-radius:8px;color:#fff;cursor:pointer;font:400 14px/20px Roboto,Arial,sans-serif}
      .item:hover,.item:focus-visible{background:var(--yt-hover)}
      .item:focus-visible{outline:2px solid var(--yt-focus);outline-offset:-2px}
      .item:disabled{cursor:default;opacity:.68}
      .item:disabled:hover{background:transparent}
      .item-icon{display:grid;place-items:center;width:24px;height:24px;flex:0 0 24px;color:#fff}
      .item-icon svg{width:24px;height:24px;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
      .ai-subtitle-item .item-icon{color:#ff9b80}
      .item-copy{min-width:0;flex:1;display:flex;align-items:center;gap:10px}
      .item-copy .item-label{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
      .item-copy .item-status{margin-left:auto;color:var(--yt-secondary);font:400 12px/18px Roboto,Arial,sans-serif;white-space:nowrap}
      .divider{height:1px;margin:6px 8px;background:rgba(255,255,255,.2)}
      .language-picker{position:relative;width:100%}
      .language-picker-trigger{all:unset;box-sizing:border-box;width:100%;min-height:52px;display:flex;align-items:center;gap:14px;padding:0 12px;border-radius:8px;color:#fff;cursor:pointer;text-align:left}
      .language-picker-trigger:hover{background:var(--yt-hover)}
      .language-picker-trigger:focus-visible{outline:2px solid var(--yt-focus);outline-offset:-2px}
      .language-picker-copy{min-width:0;flex:1;display:flex;align-items:center;gap:10px}
      .language-picker-copy small{color:#fff;font:400 14px/20px Roboto,Arial,sans-serif;white-space:nowrap}
      .language-picker-copy .value{min-width:0;margin-left:auto;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--yt-secondary);font:400 14px/20px Roboto,Arial,sans-serif}
      .language-picker-chevron{width:8px;height:8px;flex:0 0 auto;margin-right:3px;border-right:1.5px solid var(--yt-secondary);border-bottom:1.5px solid var(--yt-secondary);transform:rotate(-45deg);transition:transform .14s ease}
      .language-picker-trigger[aria-expanded="true"] .language-picker-chevron{transform:rotate(135deg)}
      .language-menu{position:absolute;right:calc(100% + 16px);bottom:0;box-sizing:border-box;width:248px;padding:8px;border:0;border-radius:12px;background:var(--yt-panel);box-shadow:0 8px 24px rgba(0,0,0,.45);color:#fff;z-index:2}
      .language-menu[hidden],.language-option[hidden]{display:none}
      .language-search{box-sizing:border-box;min-height:40px;display:flex;align-items:center;gap:9px;padding:0 11px;border:1px solid rgba(255,255,255,.22);border-radius:8px;background:rgba(255,255,255,.08);color:var(--yt-secondary)}
      .language-search:focus-within{border-color:var(--yt-accent);box-shadow:0 0 0 1px var(--yt-accent)}
      .language-search svg{width:18px;height:18px;flex:0 0 auto;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round}
      .language-search input{all:unset;box-sizing:border-box;min-width:0;width:100%;color:#fff;font:400 14px/20px Roboto,Arial,sans-serif}
      .language-search input::placeholder{color:rgba(255,255,255,.55)}
      .language-option-list{max-height:min(248px,48vh);margin-top:8px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin}
      .language-option{all:unset;box-sizing:border-box;width:100%;min-height:42px;display:flex;align-items:center;padding:0 12px;border-radius:8px;color:#fff;cursor:pointer;font:400 14px/20px Roboto,Arial,sans-serif;text-align:left}
      .language-option:hover,.language-option:focus-visible{background:var(--yt-hover)}
      .language-option:focus-visible{outline:2px solid var(--yt-focus);outline-offset:-2px}
      .language-option[aria-selected="true"]{background:var(--yt-accent-soft);color:#fff;font-weight:500}
      .language-option[aria-selected="true"]::after{content:"✓";margin-left:auto;color:var(--yt-accent);font-size:15px}
      .display-picker{position:relative;width:100%}
      .display-menu{position:absolute;right:calc(100% + 16px);bottom:0;box-sizing:border-box;width:216px;padding:8px;border:0;border-radius:12px;background:var(--yt-panel);box-shadow:0 8px 24px rgba(0,0,0,.45);color:#fff;z-index:2}
      .display-menu[hidden]{display:none}
      .display-option{all:unset;box-sizing:border-box;width:100%;min-height:44px;display:flex;align-items:center;padding:0 12px;border-radius:8px;color:#fff;cursor:pointer;font:400 14px/20px Roboto,Arial,sans-serif;text-align:left}
      .display-option:hover,.display-option:focus-visible{background:var(--yt-hover)}
      .display-option:focus-visible{outline:2px solid var(--yt-focus);outline-offset:-2px}
      .display-option[aria-selected="true"]{background:var(--yt-accent-soft);font-weight:500}
      .display-option[aria-selected="true"]::after{content:"✓";margin-left:auto;color:var(--yt-accent);font-size:15px}
      .language-empty{margin:12px 8px 6px;color:var(--yt-secondary);font:400 13px/18px Roboto,Arial,sans-serif;text-align:center}
      .language-option-list::-webkit-scrollbar{width:6px}
      .language-option-list::-webkit-scrollbar-thumb{border-radius:999px;background:rgba(255,255,255,.3)}
      @media(max-width:700px){.label{display:none}.toggle{padding:0 7px}.mark{margin-right:6px}.menu{right:0}.language-menu,.display-menu{right:-8px;bottom:calc(100% + 8px)}.language-menu{width:min(248px,calc(100vw - 24px))}.display-menu{width:min(216px,calc(100vw - 24px))}}
      @media(prefers-reduced-motion:reduce){.toggle,.more,.switch-track,.switch-knob,.language-picker-chevron{transition:none}}
    `;
    const root = document.createElement("div"); root.className = "root";
    const surface = document.createElement("div"); surface.className = "control-surface";
    const toggleLabel = document.createElement("label"); toggleLabel.className = "toggle";
    const mark = document.createElement("span"); mark.className = "mark"; mark.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="m5 8 6 6"></path><path d="m4 14 6-6 2-3"></path><path d="M2 5h12"></path><path d="M7 2h1"></path><path d="m22 22-5-10-5 10"></path><path d="M14 18h6"></path></svg>';
    const label = document.createElement("span"); label.className = "label"; label.textContent = t("youtube.bilingual");
    const switchInput = document.createElement("input"); switchInput.type = "checkbox"; switchInput.className = "switch-input"; switchInput.setAttribute("role", "switch"); switchInput.setAttribute("aria-label", t("youtube.subtitleToggle"));
    const switchTrack = document.createElement("span"); switchTrack.className = "switch-track"; switchTrack.setAttribute("aria-hidden", "true");
    const switchKnob = document.createElement("span"); switchKnob.className = "switch-knob"; switchTrack.append(switchKnob);
    const divider = document.createElement("span"); divider.className = "control-divider"; divider.setAttribute("aria-hidden", "true");
    const more = document.createElement("button"); more.type = "button"; more.className = "more"; more.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="5" r="1.6"></circle><circle cx="12" cy="12" r="1.6"></circle><circle cx="12" cy="19" r="1.6"></circle></svg>'; more.title = t("youtube.settings"); more.setAttribute("aria-label", t("youtube.settings")); more.setAttribute("aria-haspopup", "menu"); more.setAttribute("aria-expanded", "false");
    const menu = buildControlMenu(shadow);
    toggleLabel.append(mark, label, switchInput, switchTrack); surface.append(toggleLabel, divider, more); root.append(surface, menu); shadow.append(style, root);
    switchInput.addEventListener("change", () => setYoutubeBilingualOn(switchInput.checked));
    more.addEventListener("click", (event) => {
      event.stopPropagation();
      menu.hidden = !menu.hidden;
      more.setAttribute("aria-expanded", String(!menu.hidden));
      closeYoutubeLanguageMenu(shadow);
      closeYoutubeDisplayMenu(shadow);
    });
    document.addEventListener("click", (event) => {
      if (!isTrustedOutsideClick(event, host)) return;
      menu.hidden = true;
      more.setAttribute("aria-expanded", "false");
      closeYoutubeLanguageMenu(shadow);
      closeYoutubeDisplayMenu(shadow);
    }, { signal: state.controlAbort?.signal });
    // Other extensions (notably Sider) can render their own nested elements
    // carrying YouTube control classes. Only use a direct child as an anchor;
    // inserting relative to a nested node throws NotFoundError and aborts mount.
    const captions = Array.from(state.controls.children)
      .find((element) => element.matches?.(".ytp-subtitles-button"));
    if (captions?.parentNode === state.controls) captions.insertAdjacentElement("afterend", host);
    else state.controls.prepend(host);
    state.host = host; syncControl();
  }

  function isTrustedOutsideClick(event, host) {
    return Boolean(event.isTrusted && !event.composedPath().includes(host));
  }

  function buildControlMenu(shadow) {
    const menu = document.createElement("div"); menu.className = "menu"; menu.hidden = true; menu.setAttribute("role", "menu");
    menu.addEventListener("click", (event) => event.stopPropagation());
    const aiSubtitle = document.createElement("button"); aiSubtitle.type = "button"; aiSubtitle.className = "item ai-subtitle-item";
    const aiSubtitleIcon = document.createElement("span"); aiSubtitleIcon.className = "item-icon"; aiSubtitleIcon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 1.1 3.2a3.8 3.8 0 0 0 2.4 2.4L19 10l-3.5 1.4a3.8 3.8 0 0 0-2.4 2.4L12 17l-1.1-3.2a3.8 3.8 0 0 0-2.4-2.4L5 10l3.5-1.4a3.8 3.8 0 0 0 2.4-2.4L12 3Z"></path><path d="m19 16 .6 1.4L21 18l-1.4.6L19 20l-.6-1.4L17 18l1.4-.6L19 16Z"></path></svg>';
    const aiSubtitleCopy = document.createElement("span"); aiSubtitleCopy.className = "item-copy";
    const aiSubtitleLabel = document.createElement("span"); aiSubtitleLabel.className = "item-label";
    const aiSubtitleStatus = document.createElement("small"); aiSubtitleStatus.className = "item-status";
    aiSubtitleCopy.append(aiSubtitleLabel, aiSubtitleStatus); aiSubtitle.append(aiSubtitleIcon, aiSubtitleCopy);
    aiSubtitle.addEventListener("click", () => {
      menu.hidden = true;
      state.host?.shadowRoot?.querySelector(".more")?.setAttribute("aria-expanded", "false");
      generateAiSubtitles();
    });
    const picker = document.createElement("div"); picker.className = "language-picker";
    const language = document.createElement("button"); language.type = "button"; language.className = "language-picker-trigger language-item";
    language.setAttribute("aria-haspopup", "listbox"); language.setAttribute("aria-expanded", "false");
    const languageIcon = document.createElement("span"); languageIcon.className = "item-icon"; languageIcon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h10M9 4v3c0 4-2 7-5 9M7 12c1.5 1.8 3.2 3.1 5 4M14 10l4 10M16 16h5"></path></svg>';
    const copy = document.createElement("span"); copy.className = "language-picker-copy";
    const title = document.createElement("small"); title.textContent = t("youtube.target").replace(/[:：]\s*$/, "");
    const value = document.createElement("span"); value.className = "value";
    const arrow = document.createElement("span"); arrow.className = "language-picker-chevron"; arrow.setAttribute("aria-hidden", "true");
    copy.append(title, value); language.append(languageIcon, copy, arrow);

    const languageMenu = document.createElement("div"); languageMenu.className = "language-menu"; languageMenu.hidden = true; languageMenu.setAttribute("role", "listbox"); languageMenu.setAttribute("aria-label", t("youtube.target"));
    const search = document.createElement("label"); search.className = "language-search";
    search.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-4-4"></path></svg>';
    const searchInput = document.createElement("input"); searchInput.type = "search"; searchInput.autocomplete = "off"; searchInput.spellcheck = false; searchInput.placeholder = t("popup.language.searchPlaceholder"); searchInput.setAttribute("aria-label", t("popup.language.searchPlaceholder"));
    search.append(searchInput);
    const optionList = document.createElement("div"); optionList.className = "language-option-list";
    const empty = document.createElement("p"); empty.className = "language-empty"; empty.hidden = true; empty.textContent = t("popup.language.noResults");
    const optionButtons = [];
    for (const [code, english, nativeName] of YOUTUBE_LANGUAGES) {
      const item = document.createElement("button"); item.type = "button"; item.className = "language-option"; item.dataset.language = code;
      item.dataset.search = normalizeYoutubeLanguageSearch(`${code} ${english} ${nativeName} ${youtubeLanguageDisplayName(code)}`);
      item.setAttribute("role", "option"); item.textContent = youtubeLanguageDisplayName(code);
      item.addEventListener("click", () => selectYoutubeLanguage(code));
      optionButtons.push(item); optionList.append(item);
    }
    languageMenu.append(search, optionList, empty);
    searchInput.addEventListener("input", () => filterYoutubeLanguageOptions(searchInput, optionButtons, empty));
    searchInput.addEventListener("keydown", (event) => {
      const visibleOptions = optionButtons.filter((item) => !item.hidden);
      if (event.key === "ArrowDown" && visibleOptions.length) { event.preventDefault(); visibleOptions[0].focus(); }
      if (event.key === "Enter" && visibleOptions.length === 1) { event.preventDefault(); visibleOptions[0].click(); }
    });
    language.addEventListener("click", () => {
      const willOpen = languageMenu.hidden;
      if (!willOpen) { closeYoutubeLanguageMenu(shadow); return; }
      closeYoutubeDisplayMenu(shadow);
      languageMenu.hidden = false; language.setAttribute("aria-expanded", "true"); searchInput.value = "";
      filterYoutubeLanguageOptions(searchInput, optionButtons, empty);
      window.setTimeout(() => searchInput.focus(), 0);
    });
    languageMenu.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      closeYoutubeLanguageMenu(shadow); language.focus();
    });
    picker.append(language, languageMenu);

    const displayPicker = document.createElement("div"); displayPicker.className = "display-picker";
    const display = document.createElement("button"); display.type = "button"; display.className = "language-picker-trigger display-item";
    display.setAttribute("aria-haspopup", "listbox"); display.setAttribute("aria-expanded", "false");
    const displayIcon = document.createElement("span"); displayIcon.className = "item-icon"; displayIcon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M4 12h12M4 18h8"></path></svg>';
    const displayCopy = document.createElement("span"); displayCopy.className = "language-picker-copy";
    const displayTitle = document.createElement("small"); displayTitle.textContent = t("youtube.displayType");
    const displayValue = document.createElement("span"); displayValue.className = "value";
    const displayArrow = document.createElement("span"); displayArrow.className = "language-picker-chevron"; displayArrow.setAttribute("aria-hidden", "true");
    displayCopy.append(displayTitle, displayValue); display.append(displayIcon, displayCopy, displayArrow);

    const displayMenu = document.createElement("div"); displayMenu.className = "display-menu"; displayMenu.hidden = true; displayMenu.setAttribute("role", "listbox"); displayMenu.setAttribute("aria-label", t("youtube.displayType"));
    for (const [mode, labelKey] of [["bilingual", "youtube.displayBilingual"], ["translation", "youtube.displayTranslation"]]) {
      const item = document.createElement("button"); item.type = "button"; item.className = "display-option"; item.dataset.mode = mode;
      item.setAttribute("role", "option"); item.textContent = t(labelKey);
      item.addEventListener("click", () => selectYoutubeSubtitleDisplayMode(mode));
      displayMenu.append(item);
    }
    display.addEventListener("click", () => {
      const willOpen = displayMenu.hidden;
      if (!willOpen) { closeYoutubeDisplayMenu(shadow); return; }
      closeYoutubeLanguageMenu(shadow);
      displayMenu.hidden = false; display.setAttribute("aria-expanded", "true");
    });
    displayMenu.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      closeYoutubeDisplayMenu(shadow); display.focus();
    });
    displayPicker.append(display, displayMenu);

    const divider = document.createElement("div"); divider.className = "divider";
    const options = document.createElement("button"); options.type = "button"; options.className = "item";
    const optionsIcon = document.createElement("span"); optionsIcon.className = "item-icon"; optionsIcon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"></circle><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6 1.7 1.7 0 0 0 10 3v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"></path></svg>';
    const optionsLabel = document.createElement("span"); optionsLabel.textContent = t("youtube.options").replace(/^⚙\s*/, "");
    options.append(optionsIcon, optionsLabel);
    options.addEventListener("click", () => chrome.runtime.sendMessage({
      type: "LIGHT_TRANSLATE_OPEN_SETTINGS",
      section: "subtitles",
    }));
    menu.append(aiSubtitle, picker, displayPicker, divider, options);
    return menu;
  }

  function normalizeYoutubeLanguageSearch(value) {
    return String(value || "").normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase().trim();
  }

  function youtubeLanguageDisplayName(code) {
    const language = YOUTUBE_LANGUAGES.find(([value]) => value === code);
    const localized = I18n.languageLabel(code) || language?.[1] || code;
    const nativeName = language?.[2];
    return nativeName && nativeName.toLocaleLowerCase() !== localized.toLocaleLowerCase()
      ? `${localized} (${nativeName})`
      : localized;
  }

  function filterYoutubeLanguageOptions(input, options, empty) {
    const query = normalizeYoutubeLanguageSearch(input.value);
    let visibleCount = 0;
    for (const option of options) {
      const visible = !query || option.dataset.search.includes(query);
      option.hidden = !visible;
      if (visible) visibleCount += 1;
    }
    empty.hidden = visibleCount > 0;
  }

  function closeYoutubeLanguageMenu(shadow = state.host?.shadowRoot) {
    const trigger = shadow?.querySelector(".language-item");
    const menu = shadow?.querySelector(".language-menu");
    if (menu) menu.hidden = true;
    trigger?.setAttribute("aria-expanded", "false");
  }

  function closeYoutubeDisplayMenu(shadow = state.host?.shadowRoot) {
    const trigger = shadow?.querySelector(".display-item");
    const menu = shadow?.querySelector(".display-menu");
    if (menu) menu.hidden = true;
    trigger?.setAttribute("aria-expanded", "false");
  }

  async function selectYoutubeSubtitleDisplayMode(mode) {
    const displayMode = mode === "translation" ? mode : "bilingual";
    state.settings.youtubeSubtitleDisplayMode = displayMode;
    closeYoutubeDisplayMenu();
    syncControl();
    renderAtCurrentTime(true);
    try { await chrome.storage.sync.set({ youtubeSubtitleDisplayMode: displayMode }); } catch (_) {}
  }

  async function selectYoutubeLanguage(language) {
    state.settings.youtubeBilingualTargetLanguage = language;
    state.host?.shadowRoot?.querySelector(".menu")?.setAttribute("hidden", "");
    state.host?.shadowRoot?.querySelector(".more")?.setAttribute("aria-expanded", "false");
    closeYoutubeLanguageMenu();
    syncControl();
    try { await chrome.storage.sync.set({ youtubeBilingualTargetLanguage: language }); } catch (_) {}
    state.cues = []; state.cache.clear(); state.activeCueKey = ""; state.request += 1;
    if (!state.settings.youtubeBilingualOn) await setYoutubeBilingualOn(true); else await loadTimedTextCues();
  }

  function effectiveTargetLanguage() { return state.settings.youtubeBilingualTargetLanguage || state.settings.targetLanguage; }

  function currentVideoId() {
    if (location.pathname.startsWith("/shorts/")) return location.pathname.split("/")[2] || "";
    return new URL(location.href).searchParams.get("v") || "";
  }

  function requestYoutubeAudioSource() {
    document.dispatchEvent(new CustomEvent("light-translate:youtube-audio-source-request"));
  }

  function setYoutubeAudioSource(source) {
    if (!source?.url) return;
    const videoId = currentVideoId();
    if (source.videoId && videoId && source.videoId !== videoId) return;
    state.audioSource = {
      url: String(source.url),
      mimeType: String(source.mimeType || ""),
      contentLength: Math.max(0, Number(source.contentLength) || 0),
      durationSeconds: Math.max(0, Number(source.durationSeconds) || 0),
      videoId: String(source.videoId || videoId),
      title: String(source.title || document.title),
    };
    syncControl();
  }

  function isAiSubtitleGenerating() {
    return state.aiSubtitleStatus === "transcribing" || state.aiSubtitleStatus === "translating";
  }

  async function generateAiSubtitles() {
    if (isAiSubtitleGenerating()) return;
    if (!isOn()) {
      state.settings.youtubeBilingualOn = true;
      try { await chrome.storage.sync.set({ youtubeBilingualOn: true }); } catch (_) {}
    }
    requestYoutubeAudioSource();
    if (!state.audioSource) {
      setAiSubtitleFailure({
        code: "YOUTUBE_AUDIO_UNAVAILABLE",
        message: t("youtube.ai.audioUnavailable"),
      });
      return;
    }

    cancelAiSubtitleGeneration();
    const token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
    state.aiSubtitleToken = token;
    state.aiSubtitleStatus = "transcribing";
    state.aiSubtitleError = "";
    state.aiSubtitleErrorCode = "";
    state.noCaptionConfirmed = true;
    state.error = "";
    syncControl();
    renderAiSubtitleState();

    try {
      const response = await chrome.runtime.sendMessage({
        type: "LIGHT_TRANSLATE_YOUTUBE_TRANSCRIBE",
        requestToken: token,
        payload: {
          audioSource: state.audioSource,
          provider: state.settings.youtubeAiSubtitleProvider,
          sourceLanguage: state.settings.sourceLanguage,
          title: state.audioSource.title || document.title,
        },
      });
      if (token !== state.aiSubtitleToken) return;
      if (!response?.ok) {
        const error = new Error(response?.error?.message || t("youtube.ai.requestFailed"));
        error.code = response?.error?.code || "YOUTUBE_TRANSCRIPTION_FAILED";
        throw error;
      }
      const sourceCues = response.data?.cues;
      if (!Array.isArray(sourceCues) || !sourceCues.length) {
        const error = new Error(t("youtube.ai.empty"));
        error.code = "YOUTUBE_TRANSCRIPTION_EMPTY";
        throw error;
      }
      state.aiSubtitleStatus = "translating";
      syncControl();
      renderAiSubtitleState();
      const translated = await translateCueTimeline(sourceCues);
      if (token !== state.aiSubtitleToken) return;
      state.aiSubtitleStatus = "ready";
      state.aiSubtitleError = "";
      state.aiSubtitleErrorCode = "";
      state.aiSubtitleToken = "";
      state.noCaptionConfirmed = false;
      setCues(translated);
      syncControl();
      renderAtCurrentTime(true);
    } catch (error) {
      if (token !== state.aiSubtitleToken) return;
      setAiSubtitleFailure(error);
    }
  }

  function setAiSubtitleFailure(error) {
    state.aiSubtitleStatus = "error";
    state.aiSubtitleErrorCode = String(error?.code || "YOUTUBE_TRANSCRIPTION_FAILED");
    state.aiSubtitleError = aiSubtitleErrorMessage(error);
    state.aiSubtitleToken = "";
    state.noCaptionConfirmed = true;
    syncControl();
    renderAiSubtitleState();
  }

  function aiSubtitleErrorMessage(error) {
    const messages = {
      YOUTUBE_AUDIO_UNAVAILABLE: "youtube.ai.audioUnavailable",
      YOUTUBE_AUDIO_FETCH_FAILED: "youtube.ai.audioFetchFailed",
      YOUTUBE_AUDIO_TOO_LARGE: "youtube.ai.audioTooLarge",
      YOUTUBE_TRANSCRIPTION_API_KEY_MISSING: "youtube.ai.missingApiKey",
      YOUTUBE_TRANSCRIPTION_AUTH_ERROR: "youtube.ai.authError",
      YOUTUBE_TRANSCRIPTION_RATE_LIMIT: "youtube.ai.rateLimit",
      YOUTUBE_TRANSCRIPTION_TIMEOUT: "youtube.ai.timeout",
      YOUTUBE_TRANSCRIPTION_EMPTY: "youtube.ai.empty",
    };
    return t(messages[error?.code] || "youtube.ai.requestFailed");
  }

  function cancelAiSubtitleGeneration() {
    if (!state.aiSubtitleToken) return;
    const token = state.aiSubtitleToken;
    state.aiSubtitleToken = "";
    chrome.runtime.sendMessage({
      type: "LIGHT_TRANSLATE_YOUTUBE_TRANSCRIBE_CANCEL",
      requestToken: token,
    }).catch(() => {});
  }

  function scheduleNoCaptionPrompt() {
    window.clearTimeout(state.noCaptionTimer);
    state.noCaptionTimer = 0;
    if (!isOn() || state.cues.length || state.fallbackText || isAiSubtitleGenerating()) return;
    state.noCaptionTimer = window.setTimeout(() => {
      state.noCaptionTimer = 0;
      if (!isOn() || state.cues.length || state.fallbackText || isAiSubtitleGenerating()) return;
      state.noCaptionConfirmed = true;
      renderAiSubtitleState();
    }, 1400);
  }

  function mountOverlay() {
    const overlay = document.createElement("div");
    overlay.className = "lyt-youtube-subtitles"; overlay.setAttribute("aria-live", "polite"); overlay.hidden = true;
    state.player.append(overlay); state.overlay = overlay;
  }

  function bindVideo() {
    state.video.addEventListener("timeupdate", renderAtCurrentTime);
    state.video.addEventListener("seeking", renderAtCurrentTime);
    state.video.addEventListener("loadedmetadata", renderAtCurrentTime);
  }

  function bindNativeCaptions() {
    const container = state.player?.querySelector("#ytp-caption-window-container");
    if (!container || container === state.nativeCaptions) return;
    state.captionObserver?.disconnect(); state.nativeCaptions = container;
    state.captionObserver = new MutationObserver(readFallbackCaption);
    state.captionObserver.observe(container, { childList: true, subtree: true, characterData: true });
    readFallbackCaption(); syncNativeVisibility();
  }

  function setCues(payload) {
    const raw = Array.isArray(payload) ? payload : payload?.cues;
    if (!Array.isArray(raw)) return false;
    state.cues = raw.map((cue, index) => ({
      id: cue.id ?? index,
      start: Number(cue.start ?? cue.startTime ?? cue.startMs / 1000) || 0,
      end: Number(cue.end ?? cue.endTime ?? cue.endMs / 1000) || Infinity,
      text: String(cue.text ?? cue.source ?? "").trim(),
      translation: String(cue.translation ?? cue.translatedText ?? "").trim(),
    })).filter((cue) => cue.text && cue.end > cue.start).sort((a, b) => a.start - b.start);
    state.noCaptionConfirmed = false;
    window.clearTimeout(state.noCaptionTimer);
    state.noCaptionTimer = 0;
    state.activeCueKey = ""; renderAtCurrentTime(true); return true;
  }

  async function loadTimedTextCues() {
    const timedText = globalThis.LightTranslateYoutubeTimedText;
    if (!timedText?.getCues || isAiSubtitleGenerating() || state.aiSubtitleStatus === "ready") {
      scheduleNoCaptionPrompt();
      return;
    }
    try {
      const sourceCues = await timedText.getCues();
      if (!Array.isArray(sourceCues) || !sourceCues.length) {
        scheduleNoCaptionPrompt();
        return;
      }
      setCues(await translateCueTimeline(sourceCues));
    } catch (_) {
      // Some videos expose no timedtext URL. The native-caption observer remains
      // active as a deliberate fallback.
      scheduleNoCaptionPrompt();
    }
  }

  async function translateCueTimeline(cues) {
    const translated = cues.map((cue) => ({ ...cue }));
    const translationChoice = resolveYoutubeTranslationChoice();
    for (let offset = 0; offset < translated.length; offset += 12) {
      const batch = translated.slice(offset, offset + 12);
      const response = await chrome.runtime.sendMessage({ type: "LIGHT_TRANSLATE_BATCH", payload: {
        sourceLanguage: state.settings.sourceLanguage,
        targetLanguage: effectiveTargetLanguage(),
        service: translationChoice.service,
        aiProvider: translationChoice.provider,
        aiModel: translationChoice.model,
        aiExpert: state.settings.aiExpert,
        contextAware: false,
        items: batch.map((cue, index) => ({ id: `yt-${offset + index}`, text: cue.text })),
      }});
      if (!response?.ok) throw new Error(t("youtube.batchFailed"));
      const byId = new Map((response.data?.translations || []).map((item) => [item.id, item.translation]));
      batch.forEach((cue, index) => { cue.translation = byId.get(`yt-${offset + index}`) || ""; });
    }
    return translated;
  }

  function renderAtCurrentTime(force = false) { renderAt(state.video?.currentTime || 0, force); }
  function renderAt(time, force = false) {
    if (!isOn()) { clearOverlay(); return; }
    const active = state.cues.filter((cue) => time >= cue.start && time < cue.end);
    if (!active.length) {
      if (state.cues.length) clearOverlay();
      else if (state.fallbackText) renderFallback();
      else if (state.noCaptionConfirmed || state.aiSubtitleStatus !== "idle") renderAiSubtitleState();
      else {
        clearOverlay();
        scheduleNoCaptionPrompt();
      }
      return;
    }
    const key = active.map((cue) => cue.id).join("|");
    if (!force && key === state.activeCueKey) return;
    state.activeCueKey = key;
    const source = active.map((cue) => cue.text).join(" ");
    const translated = active.map((cue) => cue.translation).filter(Boolean).join(" ");
    renderCaption(source, translated);
    if (!translated) translate(source, key);
  }

  function readFallbackCaption() {
    syncNativeCaptionStyle();
    state.fallbackText = Array.from(state.nativeCaptions?.querySelectorAll(".ytp-caption-segment") || [])
      .map((node) => node.textContent?.trim()).filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
    if (state.fallbackText) {
      state.noCaptionConfirmed = false;
      window.clearTimeout(state.noCaptionTimer);
      state.noCaptionTimer = 0;
    }
    if (!state.cues.length && isOn()) {
      if (state.fallbackText) renderFallback();
      else scheduleNoCaptionPrompt();
    }
  }

  function renderFallback() {
    if (!state.fallbackText) { clearOverlay(); return; }
    const key = `fallback:${state.fallbackText}`;
    state.activeCueKey = key;
    const cached = state.cache.get(cacheKey(state.fallbackText));
    renderCaption(state.fallbackText, cached || "");
    if (!cached) translate(state.fallbackText, key);
  }

  async function translate(text, cueKey) {
    const key = cacheKey(text);
    if (state.cache.has(key)) { if (cueKey === state.activeCueKey) renderCaption(text, state.cache.get(key)); return; }
    const request = ++state.request; renderCaption(text, "", "loading");
    try {
      const translationChoice = resolveYoutubeTranslationChoice();
      const response = await chrome.runtime.sendMessage({ type: "LIGHT_TRANSLATE_BATCH", payload: {
        sourceLanguage: state.settings.sourceLanguage, targetLanguage: effectiveTargetLanguage(),
        service: translationChoice.service,
        aiProvider: translationChoice.provider,
        aiModel: translationChoice.model,
        aiExpert: state.settings.aiExpert,
        contextAware: translationChoice.service === "ai" && state.settings.contextAwareTranslation,
        pageContext: { title: document.title, url: location.href }, items: [{ id: "youtube-caption", text }],
      }});
      if (!response?.ok) throw new Error(t("youtube.serviceUnavailable"));
      const translated = response.data?.translations?.find((item) => item?.id === "youtube-caption")?.translation;
      if (!translated) throw new Error(t("youtube.noTranslation"));
      state.cache.set(key, translated); state.error = "";
      if (request === state.request && cueKey === state.activeCueKey) renderCaption(text, translated);
    } catch (error) {
      if (request !== state.request || cueKey !== state.activeCueKey) return;
      state.error = error?.message || t("youtube.unknownError"); renderCaption(text, "", "error"); syncControl();
    }
  }

  function resolveYoutubeTranslationChoice() {
    const selected = String(state.settings.youtubeTranslationService || "inherit");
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
      service: state.settings.translationService === "openai" ? "ai" : state.settings.translationService,
      provider: state.settings.aiProvider,
      model: state.settings.aiModel,
    };
  }

  function cacheKey(text) {
    const choice = resolveYoutubeTranslationChoice();
    return `${choice.service}:${choice.provider}:${choice.model}:${state.settings.sourceLanguage}:${effectiveTargetLanguage()}:${state.settings.aiExpert}:${text}`;
  }

  function renderCaption(source, translation, status = "") {
    if (!state.overlay || !isOn() || !source) { clearOverlay(); return; }
    syncNativeCaptionStyle();
    const box = document.createElement("div"); box.className = "lyt-youtube-subtitles__box";
    if (state.settings.youtubeSubtitleDisplayMode !== "translation") { const line = document.createElement("div"); line.className = "lyt-youtube-subtitles__source"; line.textContent = source; box.append(line); }
    const line = document.createElement("div"); line.className = "lyt-youtube-subtitles__translation";
    if (status === "loading") { const spinner = document.createElement("span"); spinner.className = "lyt-youtube-spinner"; line.append(spinner); }
    else if (status === "error") { const retry = document.createElement("button"); retry.className = "lyt-youtube-subtitles__retry"; retry.textContent = t("youtube.retry"); retry.title = state.error; retry.onclick = () => translate(source, state.activeCueKey); line.append(retry); }
    else line.textContent = translation;
    box.append(line); state.overlay.replaceChildren(box); state.overlay.hidden = false; syncNativeVisibility();
  }

  function renderAiSubtitleState() {
    if (!state.overlay || !isOn() || state.aiSubtitleStatus === "ready") {
      clearOverlay();
      return;
    }
    const status = state.aiSubtitleStatus;
    const box = document.createElement("div"); box.className = "lyt-youtube-subtitles__ai-state";
    const icon = document.createElement("span"); icon.className = "lyt-youtube-subtitles__ai-icon";
    if (isAiSubtitleGenerating()) {
      icon.classList.add("is-loading");
      icon.setAttribute("aria-hidden", "true");
    } else {
      icon.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 1.1 3.2a3.8 3.8 0 0 0 2.4 2.4L19 10l-3.5 1.4a3.8 3.8 0 0 0-2.4 2.4L12 17l-1.1-3.2a3.8 3.8 0 0 0-2.4-2.4L5 10l3.5-1.4a3.8 3.8 0 0 0 2.4-2.4L12 3Z"></path></svg>';
    }
    const copy = document.createElement("span"); copy.className = "lyt-youtube-subtitles__ai-copy";
    const title = document.createElement("strong");
    const detail = document.createElement("small");
    if (status === "transcribing") {
      title.textContent = t("youtube.ai.generating");
      detail.textContent = t("youtube.ai.generatingHint");
    } else if (status === "translating") {
      title.textContent = t("youtube.ai.translating");
      detail.textContent = t("youtube.ai.translatingHint");
    } else if (status === "error") {
      title.textContent = t("youtube.ai.failed");
      detail.textContent = state.aiSubtitleError || t("youtube.ai.requestFailed");
    } else {
      title.textContent = t("youtube.ai.noCaptions");
      detail.textContent = t("youtube.ai.hint");
    }
    copy.append(title, detail); box.append(icon, copy);

    if (!isAiSubtitleGenerating()) {
      const action = document.createElement("button"); action.type = "button"; action.className = "lyt-youtube-subtitles__ai-action";
      const openSettings = status === "error" && [
        "YOUTUBE_TRANSCRIPTION_API_KEY_MISSING",
        "YOUTUBE_TRANSCRIPTION_AUTH_ERROR",
      ].includes(state.aiSubtitleErrorCode);
      action.textContent = t(openSettings ? "youtube.ai.openSettings" : status === "error" ? "youtube.ai.retry" : "youtube.ai.generate");
      action.addEventListener("click", () => {
        if (openSettings) {
          chrome.runtime.sendMessage({
            type: "LIGHT_TRANSLATE_OPEN_SETTINGS",
            section: "translation-engine",
          });
        } else generateAiSubtitles();
      });
      box.append(action);
    }
    state.overlay.replaceChildren(box);
    state.overlay.hidden = false;
    syncNativeVisibility();
  }

  function syncNativeCaptionStyle() {
    const segment = state.nativeCaptions?.querySelector(".ytp-caption-segment");
    if (!segment || !state.overlay) return;
    const style = getComputedStyle(segment);
    const properties = {
      "--lyt-youtube-caption-color": style.color,
      "--lyt-youtube-caption-background": style.backgroundColor,
      "--lyt-youtube-caption-font-family": style.fontFamily,
      "--lyt-youtube-caption-font-size": style.fontSize,
      "--lyt-youtube-caption-font-weight": style.fontWeight,
      "--lyt-youtube-caption-line-height": style.lineHeight,
      "--lyt-youtube-caption-letter-spacing": style.letterSpacing,
      "--lyt-youtube-caption-text-shadow": style.textShadow,
    };
    for (const [property, value] of Object.entries(properties)) {
      if (value) state.overlay.style.setProperty(property, value);
    }
  }

  function clearOverlay() { if (state.overlay) { state.overlay.hidden = true; state.overlay.replaceChildren(); } syncNativeVisibility(); }
  function syncNativeVisibility() { state.nativeCaptions?.classList.toggle("lyt-youtube-native-hidden", isOn()); }
  function forceNativeCaptionsOn() { const button = state.player?.querySelector(".ytp-subtitles-button"); if (button && button.getAttribute("aria-pressed") !== "true") button.click(); }

  async function setYoutubeBilingualOn(next) {
    state.settings.youtubeBilingualOn = Boolean(next);
    if (!state.settings.youtubeBilingualOn) {
      state.error = "";
      state.noCaptionConfirmed = false;
      window.clearTimeout(state.noCaptionTimer);
      state.noCaptionTimer = 0;
      if (isAiSubtitleGenerating()) {
        cancelAiSubtitleGeneration();
        state.aiSubtitleStatus = "idle";
      }
    }
    syncControl();
    try { await chrome.storage.sync.set({ youtubeBilingualOn: state.settings.youtubeBilingualOn }); } catch (_) {}
    if (isOn()) {
      requestYoutubeAudioSource();
      forceNativeCaptionsOn();
      loadTimedTextCues();
      scheduleNoCaptionPrompt();
    }
    renderAtCurrentTime(true);
  }

  function syncControl() {
    const toggleLabel = state.host?.shadowRoot?.querySelector(".toggle");
    const switchInput = state.host?.shadowRoot?.querySelector(".switch-input");
    if (!toggleLabel || !switchInput) return;
    const on = isOn();
    const controlError = state.aiSubtitleStatus === "error" ? state.aiSubtitleError : state.error;
    const showError = on && Boolean(controlError);
    const displayMode = state.settings.youtubeSubtitleDisplayMode === "translation" ? "translation" : "bilingual";
    const actionLabel = showError
      ? t("youtube.failure", { reason: controlError })
      : t(on ? "youtube.turnOff" : "youtube.turnOn");
    toggleLabel.classList.toggle("on", on); toggleLabel.classList.toggle("error", showError);
    toggleLabel.dataset.displayMode = displayMode; toggleLabel.title = actionLabel;
    switchInput.checked = on; switchInput.setAttribute("aria-label", t("youtube.subtitleToggle")); switchInput.title = actionLabel;
    const label = state.host?.shadowRoot?.querySelector(".label"); if (label) label.textContent = t(displayMode === "translation" ? "youtube.translation" : "youtube.bilingual");
    const target = effectiveTargetLanguage();
    const value = state.host?.shadowRoot?.querySelector(".language-item .value"); if (value) value.textContent = youtubeLanguageDisplayName(target);
    for (const item of state.host?.shadowRoot?.querySelectorAll(".language-option") || []) item.setAttribute("aria-selected", String(item.dataset.language === target));
    const displayValue = state.host?.shadowRoot?.querySelector(".display-item .value"); if (displayValue) displayValue.textContent = t(displayMode === "translation" ? "youtube.displayTranslation" : "youtube.displayBilingual");
    for (const item of state.host?.shadowRoot?.querySelectorAll(".display-option") || []) item.setAttribute("aria-selected", String(item.dataset.mode === displayMode));
    const aiSubtitle = state.host?.shadowRoot?.querySelector(".ai-subtitle-item");
    const aiSubtitleLabel = aiSubtitle?.querySelector(".item-label");
    const aiSubtitleStatus = aiSubtitle?.querySelector(".item-status");
    if (aiSubtitle) {
      aiSubtitle.disabled = isAiSubtitleGenerating();
      aiSubtitle.setAttribute("aria-label", t(state.aiSubtitleStatus === "ready" ? "youtube.ai.regenerate" : "youtube.ai.generate"));
    }
    if (aiSubtitleLabel) aiSubtitleLabel.textContent = t(state.aiSubtitleStatus === "ready" ? "youtube.ai.regenerate" : "youtube.ai.generate");
    if (aiSubtitleStatus) {
      const statusKey = {
        transcribing: "youtube.ai.generatingShort",
        translating: "youtube.ai.translatingShort",
        ready: "youtube.ai.ready",
        error: "youtube.ai.failedShort",
      }[state.aiSubtitleStatus];
      aiSubtitleStatus.textContent = statusKey ? t(statusKey) : "";
    }
  }

  function resetForNavigation() {
    cancelAiSubtitleGeneration();
    state.cues = [];
    state.cache.clear();
    state.activeCueKey = "";
    state.fallbackText = "";
    state.audioSource = null;
    state.aiSubtitleStatus = "idle";
    state.aiSubtitleError = "";
    state.aiSubtitleErrorCode = "";
    state.noCaptionConfirmed = false;
    state.request += 1;
    unmount();
  }
  function remount() { unmount(); window.setTimeout(ensureMounted, 0); window.setTimeout(ensureMounted, 400); }
  function unmount() {
    window.clearTimeout(state.noCaptionTimer); state.noCaptionTimer = 0;
    state.captionObserver?.disconnect(); state.captionObserver = null;
    if (state.video) { state.video.removeEventListener("timeupdate", renderAtCurrentTime); state.video.removeEventListener("seeking", renderAtCurrentTime); state.video.removeEventListener("loadedmetadata", renderAtCurrentTime); }
    state.controlAbort?.abort(); state.controlAbort = null;
    state.nativeCaptions?.classList.remove("lyt-youtube-native-hidden"); state.host?.remove(); state.overlay?.remove();
    state.player = null; state.video = null; state.controls = null; state.host = null; state.overlay = null; state.nativeCaptions = null;
  }
})();
