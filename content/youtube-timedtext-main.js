(function installLightTranslateTimedTextHook() {
  "use strict";

  if (globalThis.__LYT_TIMEDTEXT_HOOK__) return;
  globalThis.__LYT_TIMEDTEXT_HOOK__ = true;

  const EVENT_NAME = "light-translate:youtube-timedtext";
  const AUDIO_EVENT_NAME = "light-translate:youtube-audio-source";
  const AUDIO_REQUEST_EVENT_NAME = "light-translate:youtube-audio-source-request";
  const core = globalThis.LightTranslateTimedTextCore;
  let latestAudioSource = null;
  let latestAudioKey = "";

  function isTimedText(value) {
    try {
      const url = new URL(String(value), location.href);
      return /(^|\.)youtube\.com$/i.test(url.hostname) && url.pathname.endsWith("/api/timedtext");
    } catch {
      return false;
    }
  }

  function publish(url, body, contentType) {
    if (!isTimedText(url)) return;
    document.dispatchEvent(new CustomEvent(EVENT_NAME, {
      detail: {
        url: String(url),
        body: typeof body === "string" ? body : "",
        contentType: typeof contentType === "string" ? contentType : "",
      },
    }));
  }

  function isPlayerApi(value) {
    try {
      const url = new URL(String(value), location.href);
      return /(^|\.)youtube\.com$/i.test(url.hostname)
        && url.pathname.includes("/youtubei/v1/player");
    } catch {
      return false;
    }
  }

  function publishPlayerResponse(data) {
    const source = core?.selectAudioSource?.(data?.streamingData?.adaptiveFormats);
    if (!source) return;
    const videoId = String(data?.videoDetails?.videoId || "");
    const key = `${videoId}:${source.itag}:${source.url}`;
    latestAudioSource = {
      ...source,
      videoId,
      title: String(data?.videoDetails?.title || ""),
      durationSeconds: Math.max(
        0,
        Number(data?.videoDetails?.lengthSeconds) || source.durationMs / 1000 || 0,
      ),
    };
    if (key === latestAudioKey) return;
    latestAudioKey = key;
    document.dispatchEvent(new CustomEvent(AUDIO_EVENT_NAME, { detail: latestAudioSource }));
  }

  function inspectInitialPlayerResponse() {
    publishPlayerResponse(globalThis.ytInitialPlayerResponse);
  }

  document.addEventListener(AUDIO_REQUEST_EVENT_NAME, () => {
    inspectInitialPlayerResponse();
    if (latestAudioSource) {
      document.dispatchEvent(new CustomEvent(AUDIO_EVENT_NAME, { detail: latestAudioSource }));
    }
  });
  document.addEventListener("yt-navigate-finish", inspectInitialPlayerResponse);
  window.setInterval(inspectInitialPlayerResponse, 1000);

  const nativeFetch = globalThis.fetch;
  if (typeof nativeFetch === "function") {
    globalThis.fetch = function lightTranslateFetch(input, init) {
      const url = typeof input === "string" || input instanceof URL ? String(input) : input?.url;
      const result = nativeFetch.apply(this, arguments);
      if (isTimedText(url)) {
        result.then((response) => {
          response.clone().text().then((body) => {
            publish(response.url || url, body, response.headers.get("content-type") || "");
          }).catch(() => publish(response.url || url, "", ""));
        }).catch(() => publish(url, "", ""));
      }
      if (isPlayerApi(url)) {
        result.then((response) => response.clone().json())
          .then(publishPlayerResponse)
          .catch(() => {});
      }
      return result;
    };
  }

  const nativeOpen = XMLHttpRequest.prototype.open;
  const nativeSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function lightTranslateOpen(method, url) {
    this.__lytTimedTextUrl = isTimedText(url) ? new URL(String(url), location.href).href : "";
    this.__lytPlayerApi = isPlayerApi(url);
    return nativeOpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function lightTranslateSend() {
    if (this.__lytTimedTextUrl) {
      this.addEventListener("load", () => {
        let body = "";
        try {
          if (!this.responseType || this.responseType === "text") body = this.responseText || "";
        } catch {}
        publish(this.responseURL || this.__lytTimedTextUrl, body, this.getResponseHeader("content-type") || "");
      }, { once: true });
    }
    if (this.__lytPlayerApi) {
      this.addEventListener("load", () => {
        try {
          const body = this.responseType === "json"
            ? this.response
            : JSON.parse(this.responseText || "{}");
          publishPlayerResponse(body);
        } catch {}
      }, { once: true });
    }
    return nativeSend.apply(this, arguments);
  };
  inspectInitialPlayerResponse();
})();
