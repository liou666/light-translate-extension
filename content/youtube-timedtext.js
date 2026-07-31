(function initializeYoutubeTimedTextBridge() {
  "use strict";

  if (!/(^|\.)youtube\.com$/i.test(location.hostname)) return;
  if (globalThis.__LYT_TIMEDTEXT_BRIDGE__) return;
  globalThis.__LYT_TIMEDTEXT_BRIDGE__ = true;

  const core = globalThis.LightTranslateTimedTextCore;
  if (!core) return;
  const cache = new core.TimedTextCache();
  const pending = new Map();
  let latestTrackUrl = "";

  async function load(url) {
    const key = core.trackKey(url);
    const cached = cache.get(key);
    if (cached) return cached;
    if (pending.has(key)) return pending.get(key);
    const request = fetch(url, { credentials: "include" })
      .then((response) => {
        if (!response.ok) throw new Error(`字幕请求失败 (${response.status})`);
        return response.text();
      })
      .then((body) => cache.set(key, core.mergeCues(core.parseJson3(body))))
      .finally(() => pending.delete(key));
    pending.set(key, request);
    return request;
  }

  async function getCues(targetLanguage) {
    if (!latestTrackUrl) throw new Error("尚未检测到 YouTube 字幕轨道");
    return load(core.buildTlangUrl(latestTrackUrl, targetLanguage));
  }

  document.addEventListener("light-translate:youtube-timedtext", (event) => {
    const detail = event.detail;
    if (!detail || typeof detail.url !== "string") return;
    latestTrackUrl = detail.url;
    if (detail.body && /json/i.test(detail.contentType || "") || /^\s*\{/.test(detail.body || "")) {
      try {
        const cues = core.mergeCues(core.parseJson3(detail.body));
        cache.set(core.trackKey(detail.url), cues);
      } catch {}
    }
    document.dispatchEvent(new CustomEvent("light-translate:youtube-track-ready", {
      detail: { url: latestTrackUrl },
    }));
  });

  globalThis.LightTranslateYoutubeTimedText = {
    get trackUrl() { return latestTrackUrl; },
    getCues,
    cueAt: core.cueAt,
    buildTlangUrl: core.buildTlangUrl,
    clearCache: () => cache.clear(),
  };
})();
