import test from "node:test";
import assert from "node:assert/strict";
import {
  buildProviderModelsRequest,
  isChatCapableProviderModel,
  normalizeProviderBaseUrl,
  normalizeProviderModelList,
} from "../ai-provider-models.mjs";

test("provider model requests use the correct protocol-specific endpoints", () => {
  assert.equal(
    buildProviderModelsRequest("openai", "https://api.openai.com/v1", "key").url,
    "https://api.openai.com/v1/models",
  );
  assert.equal(
    buildProviderModelsRequest("anthropic", "https://api.anthropic.com", "key").url,
    "https://api.anthropic.com/v1/models",
  );
  assert.equal(
    buildProviderModelsRequest("mistral", "https://api.mistral.ai/v1", "key").url,
    "https://api.mistral.ai/v1/models",
  );
  assert.equal(
    buildProviderModelsRequest("google", "https://generativelanguage.googleapis.com/v1beta", "secret").url,
    "https://generativelanguage.googleapis.com/v1beta/models?key=secret",
  );
});

test("provider model requests use provider-appropriate authentication", () => {
  assert.equal(buildProviderModelsRequest("openrouter", "https://openrouter.ai/api/v1", "secret").headers.Authorization, "Bearer secret");
  assert.deepEqual(buildProviderModelsRequest("anthropic", "https://api.anthropic.com", "secret").headers, {
    Accept: "application/json",
    "x-api-key": "secret",
    "anthropic-version": "2023-06-01",
  });
  assert.equal(buildProviderModelsRequest("google", "https://generativelanguage.googleapis.com/v1beta", "secret").headers.Authorization, undefined);
});

test("provider model responses are normalized, filtered, and deduplicated", () => {
  assert.deepEqual(normalizeProviderModelList("openai", { data: [
    { id: "model-b", name: "Model B" },
    { id: "model-a", name: "Model A" },
    { id: "model-a", name: "Duplicate" },
    { id: "tts-1", name: "Text to speech" },
    { id: "whisper-1", name: "Whisper" },
    { id: "text-embedding-3-small", name: "Embedding" },
    { id: "gpt-image-1", name: "Image generation" },
  ] }), [
    { id: "model-a", name: "Model A", kind: "chat" },
    { id: "model-b", name: "Model B", kind: "chat" },
  ]);
  assert.deepEqual(normalizeProviderModelList("google", { models: [
    { name: "models/gemini-text", displayName: "Gemini Text", supportedGenerationMethods: ["generateContent"] },
    { name: "models/embedding", displayName: "Embedding", supportedGenerationMethods: ["embedContent"] },
  ] }), [{ id: "gemini-text", name: "Gemini Text", kind: "chat" }]);
});

test("provider capability metadata keeps chat models and rejects non-text outputs", () => {
  assert.equal(isChatCapableProviderModel("mistral", {
    id: "mistral-small",
    capabilities: { completion_chat: true },
  }), true);
  assert.equal(isChatCapableProviderModel("mistral", {
    id: "mistral-embed",
    capabilities: { completion_chat: false },
  }), false);
  assert.equal(isChatCapableProviderModel("openrouter", {
    id: "vendor/text-model",
    architecture: { output_modalities: ["text"] },
  }), true);
  assert.equal(isChatCapableProviderModel("openrouter", {
    id: "vendor/media-model",
    architecture: { output_modalities: ["image"] },
  }), false);
});

test("Base URLs discard credentials, query strings, and fragments", () => {
  assert.equal(
    normalizeProviderBaseUrl("https://user:pass@example.com/v1/?token=secret#models"),
    "https://example.com/v1",
  );
  assert.equal(normalizeProviderBaseUrl("file:///tmp/models"), "");
});
