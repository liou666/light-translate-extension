export const YOUTUBE_AUDIO_MAX_BYTES = 24 * 1024 * 1024;

export const YOUTUBE_TRANSCRIPTION_PROVIDERS = Object.freeze({
  openai: Object.freeze({
    baseUrl: "https://api.openai.com/v1",
    model: "whisper-1",
  }),
  groq: Object.freeze({
    baseUrl: "https://api.groq.com/openai/v1",
    model: "whisper-large-v3-turbo",
  }),
});

export function isAllowedYoutubeAudioUrl(value) {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:"
      && (url.hostname === "googlevideo.com" || url.hostname.endsWith(".googlevideo.com"));
  } catch {
    return false;
  }
}

export function buildYoutubeTranscriptionEndpoint(provider, baseUrl = "") {
  const configuration = YOUTUBE_TRANSCRIPTION_PROVIDERS[provider];
  if (!configuration) throw new TypeError("Unsupported transcription provider");
  const url = new URL(String(baseUrl || configuration.baseUrl));
  url.username = "";
  url.password = "";
  url.search = "";
  url.hash = "";
  const path = url.pathname.replace(/\/+$/, "");
  url.pathname = path.endsWith("/audio/transcriptions")
    ? path
    : `${path}/audio/transcriptions`.replace(/\/{2,}/g, "/");
  return url.href;
}

export function youtubeTranscriptionLanguage(language) {
  const normalized = String(language || "auto");
  if (normalized === "auto") return "";
  if (normalized === "zh-Hans" || normalized === "zh-Hant") return "zh";
  return normalized;
}

export function youtubeAudioFilename(mimeType) {
  const normalized = String(mimeType || "").toLowerCase();
  if (normalized.includes("webm")) return "youtube-audio.webm";
  if (normalized.includes("mp4") || normalized.includes("m4a")) return "youtube-audio.m4a";
  if (normalized.includes("mpeg") || normalized.includes("mp3")) return "youtube-audio.mp3";
  return "youtube-audio.webm";
}

export function normalizeYoutubeTranscriptionResponse(body, durationSeconds = 0) {
  const duration = Math.max(0, Number(durationSeconds) || Number(body?.duration) || 0);
  const rawSegments = Array.isArray(body?.segments) ? body.segments : [];
  const cues = rawSegments.map((segment, index) => {
    const start = Math.max(0, Number(segment?.start) || 0);
    const nextStart = Number(rawSegments[index + 1]?.start);
    const requestedEnd = Number(segment?.end);
    const end = Math.max(
      start + 0.25,
      Number.isFinite(requestedEnd)
        ? requestedEnd
        : Number.isFinite(nextStart)
          ? nextStart
          : duration || start + 4,
    );
    return {
      startMs: Math.round(start * 1000),
      endMs: Math.round(end * 1000),
      durationMs: Math.round((end - start) * 1000),
      text: String(segment?.text || "").replace(/\s+/g, " ").trim(),
    };
  }).filter((cue) => cue.text);

  if (cues.length) return cues;
  const text = String(body?.text || "").replace(/\s+/g, " ").trim();
  if (!text) return [];
  const end = Math.max(4, duration || 4);
  return [{ startMs: 0, endMs: Math.round(end * 1000), durationMs: Math.round(end * 1000), text }];
}
