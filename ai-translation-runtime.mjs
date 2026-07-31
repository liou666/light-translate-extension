// Provider SDKs live in a separate classic bundle loaded on the first AI request.
import * as anthropicMessagesApi from "@earendil-works/pi-ai/api/anthropic-messages";
import * as googleGenerativeAiApi from "@earendil-works/pi-ai/api/google-generative-ai";
import * as mistralConversationsApi from "@earendil-works/pi-ai/api/mistral-conversations";
import * as openAiCompletionsApi from "@earendil-works/pi-ai/api/openai-completions";
import * as openAiResponsesApi from "@earendil-works/pi-ai/api/openai-responses";
import {
  translateImageWithPi as translateImageWithPiCore,
  translateWithPi as translateWithPiCore,
} from "./ai-translation-core.mjs";

export {
  AI_PROVIDER_CONFIG,
  buildAiImageTranslationPrompt,
  buildAiTranslationPrompt,
  getAiModelDetails,
  listAiCatalog,
} from "./ai-translation-core.mjs";

const providerApis = Object.freeze({
  openai: openAiResponsesApi,
  anthropic: anthropicMessagesApi,
  google: googleGenerativeAiApi,
  openrouter: openAiCompletionsApi,
  xai: openAiCompletionsApi,
  groq: openAiCompletionsApi,
  mistral: mistralConversationsApi,
  deepseek: openAiCompletionsApi,
});

export function translateWithPi(options) {
  return translateWithPiCore({
    ...options,
    streamImpl: async (provider, model, context, streamOptions) => (
      providerApis[provider].streamSimple(model, context, streamOptions).result()
    ),
  });
}

export function translateImageWithPi(options) {
  return translateImageWithPiCore({
    ...options,
    streamImpl: async (provider, model, context, streamOptions) => (
      providerApis[provider].streamSimple(model, context, streamOptions).result()
    ),
  });
}
