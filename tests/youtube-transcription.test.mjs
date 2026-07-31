import assert from "node:assert/strict";
import test from "node:test";

import {
  YOUTUBE_AUDIO_MAX_BYTES,
  buildYoutubeTranscriptionEndpoint,
  isAllowedYoutubeAudioUrl,
  normalizeYoutubeTranscriptionResponse,
  youtubeAudioFilename,
  youtubeTranscriptionLanguage,
} from "../youtube-transcription.mjs";

test("only accepts HTTPS YouTube media hosts for audio transcription", () => {
  assert.equal(isAllowedYoutubeAudioUrl("https://rr1---sn-test.googlevideo.com/videoplayback?id=abc"), true);
  assert.equal(isAllowedYoutubeAudioUrl("https://googlevideo.com/videoplayback?id=abc"), true);
  assert.equal(isAllowedYoutubeAudioUrl("http://rr1---sn-test.googlevideo.com/videoplayback"), false);
  assert.equal(isAllowedYoutubeAudioUrl("https://googlevideo.com.example.com/audio"), false);
  assert.equal(isAllowedYoutubeAudioUrl("https://example.com/audio.webm"), false);
  assert.equal(YOUTUBE_AUDIO_MAX_BYTES, 24 * 1024 * 1024);
});

test("builds OpenAI-compatible transcription endpoints without duplicating the path", () => {
  assert.equal(
    buildYoutubeTranscriptionEndpoint("openai"),
    "https://api.openai.com/v1/audio/transcriptions",
  );
  assert.equal(
    buildYoutubeTranscriptionEndpoint("groq", "https://gateway.example.com/openai/v1/"),
    "https://gateway.example.com/openai/v1/audio/transcriptions",
  );
  assert.equal(
    buildYoutubeTranscriptionEndpoint("openai", "https://gateway.example.com/v1/audio/transcriptions"),
    "https://gateway.example.com/v1/audio/transcriptions",
  );
  assert.throws(() => buildYoutubeTranscriptionEndpoint("anthropic"), /Unsupported/);
});

test("normalizes verbose transcription segments into the YouTube cue format", () => {
  assert.deepEqual(
    normalizeYoutubeTranscriptionResponse({
      duration: 8,
      segments: [
        { start: 0.2, end: 2.4, text: "  Hello   world " },
        { start: 2.4, end: 5.1, text: "Second line" },
      ],
    }),
    [
      { startMs: 200, endMs: 2400, durationMs: 2200, text: "Hello world" },
      { startMs: 2400, endMs: 5100, durationMs: 2700, text: "Second line" },
    ],
  );
  assert.deepEqual(
    normalizeYoutubeTranscriptionResponse({ text: "Whole transcript" }, 12),
    [{ startMs: 0, endMs: 12000, durationMs: 12000, text: "Whole transcript" }],
  );
});

test("maps subtitle languages and upload filenames for transcription APIs", () => {
  assert.equal(youtubeTranscriptionLanguage("auto"), "");
  assert.equal(youtubeTranscriptionLanguage("zh-Hans"), "zh");
  assert.equal(youtubeTranscriptionLanguage("en"), "en");
  assert.equal(youtubeAudioFilename("audio/webm"), "youtube-audio.webm");
  assert.equal(youtubeAudioFilename("audio/mp4"), "youtube-audio.m4a");
});
