(function createYoutubeTimedTextCore(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else {
    root.LightTranslateTimedTextCore = api;
    root.LightTranslateYoutubeParser = api;
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function youtubeTimedTextFactory() {
  "use strict";

  function textFromSegments(segments) {
    return (Array.isArray(segments) ? segments : [])
      .map((segment) => typeof segment?.utf8 === "string" ? segment.utf8 : "")
      .join("")
      .replace(/\n+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function parseJson3(input) {
    const data = typeof input === "string" ? JSON.parse(input) : input;
    if (!data || !Array.isArray(data.events)) return [];
    const cues = [];
    for (const event of data.events) {
      const text = textFromSegments(event?.segs);
      const startMs = Number(event?.tStartMs);
      if (!text || !Number.isFinite(startMs)) continue;
      const durationMs = Math.max(0, Number(event?.dDurationMs) || 0);
      cues.push({ startMs, durationMs, endMs: startMs + durationMs, text });
    }
    return cues.sort((a, b) => a.startMs - b.startMs);
  }

  function mergeCues(cues, options = {}) {
    const maxGapMs = Number.isFinite(options.maxGapMs) ? options.maxGapMs : 150;
    const maxChars = Number.isFinite(options.maxChars) ? options.maxChars : 85;
    const merged = [];
    for (const cue of Array.isArray(cues) ? cues : []) {
      if (!cue?.text || /^\[(?:music|音乐)\]$/i.test(cue.text.trim())) continue;
      const previous = merged.at(-1);
      const gap = previous ? cue.startMs - previous.endMs : Infinity;
      if (previous && gap >= 0 && gap <= maxGapMs && previous.text.length + cue.text.length + 1 <= maxChars) {
        previous.text = `${previous.text} ${cue.text}`.replace(/\s+/g, " ").trim();
        previous.endMs = Math.max(previous.endMs, cue.endMs);
        previous.durationMs = previous.endMs - previous.startMs;
      } else merged.push({ ...cue });
    }
    return merged;
  }

  function buildTlangUrl(input, targetLanguage) {
    const url = new URL(String(input), "https://www.youtube.com");
    url.searchParams.set("fmt", "json3");
    if (targetLanguage) url.searchParams.set("tlang", targetLanguage);
    else url.searchParams.delete("tlang");
    return url.href;
  }

  function trackKey(input) {
    const url = new URL(String(input), "https://www.youtube.com");
    const keys = ["v", "id", "lang", "tlang", "kind", "name"];
    return keys.map((key) => `${key}=${url.searchParams.get(key) || ""}`).join("&");
  }

  function cueAt(cues, timeMs) {
    const list = Array.isArray(cues) ? cues : [];
    let low = 0;
    let high = list.length - 1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      const cue = list[middle];
      if (timeMs < cue.startMs) high = middle - 1;
      else if (timeMs >= cue.endMs) low = middle + 1;
      else return cue;
    }
    return null;
  }

  function selectAudioSource(formats) {
    const candidates = (Array.isArray(formats) ? formats : [])
      .map((format) => {
        const mimeType = String(format?.mimeType || "").split(";")[0].trim().toLowerCase();
        const contentLength = Math.max(0, Number(format?.contentLength) || 0);
        return {
          url: typeof format?.url === "string" ? format.url : "",
          mimeType,
          contentLength,
          bitrate: Math.max(0, Number(format?.bitrate) || 0),
          durationMs: Math.max(0, Number(format?.approxDurationMs) || 0),
          itag: Number(format?.itag) || 0,
        };
      })
      .filter((format) => (
        format.url.startsWith("https://")
        && ["audio/webm", "audio/mp4", "audio/mpeg"].includes(format.mimeType)
      ));
    candidates.sort((a, b) => {
      if (a.contentLength && b.contentLength && a.contentLength !== b.contentLength) {
        return a.contentLength - b.contentLength;
      }
      if (a.contentLength !== b.contentLength) return a.contentLength ? -1 : 1;
      return a.bitrate - b.bitrate;
    });
    return candidates[0] || null;
  }

  class TimedTextCache {
    constructor(limit = 24) {
      this.limit = limit;
      this.values = new Map();
    }
    get(key) {
      if (!this.values.has(key)) return undefined;
      const value = this.values.get(key);
      this.values.delete(key);
      this.values.set(key, value);
      return value;
    }
    set(key, value) {
      this.values.delete(key);
      this.values.set(key, value);
      while (this.values.size > this.limit) this.values.delete(this.values.keys().next().value);
      return value;
    }
    clear() { this.values.clear(); }
  }

  return { parseJson3, mergeCues, buildTlangUrl, trackKey, cueAt, selectAudioSource, TimedTextCache };
});
