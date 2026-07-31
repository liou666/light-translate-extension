(() => {
  const syncState = {
    uiLanguage: "zh-CN",
    sourceLanguage: "auto",
    targetLanguage: "zh-Hans",
    translationService: "ai",
    aiProvider: "openai",
    aiModel: "gpt-5.4-nano",
    aiProviderSettings: {
      openai: { enabled: true, enabledModels: ["gpt-5.4-nano"] },
    },
    aiExpert: "general",
    enabledAiExperts: [],
    contextAwareTranslation: true,
  };
  const localState = {
    aiProviderKeys: { openai: "preview-key" },
    aiProviderModelCatalogs: {},
  };
  const storageListeners = [];
  const runtimeListeners = [];
  const catalog = Promise.all([
    import("../ai-experts.mjs").then(({ listAiExpertMetadata }) => listAiExpertMetadata()),
  ]).then(([experts]) => ({
    experts,
    providers: [{
      id: "openai",
      label: "OpenAI",
      defaultModel: "gpt-5.4-nano",
      models: [{ id: "gpt-5.4-nano", name: "GPT-5.4 nano", kind: "chat" }],
    }],
  }));

  function createStorageArea(state, areaName) {
    return {
      async get(defaults = {}) {
        return { ...defaults, ...state };
      },
      async set(values) {
        const changes = {};
        for (const [key, newValue] of Object.entries(values)) {
          changes[key] = { oldValue: state[key], newValue };
          state[key] = newValue;
        }
        queueMicrotask(() => storageListeners.forEach((listener) => listener(changes, areaName)));
      },
    };
  }

  globalThis.chrome = {
    storage: {
      sync: createStorageArea(syncState, "sync"),
      local: createStorageArea(localState, "local"),
      onChanged: {
        addListener(listener) {
          storageListeners.push(listener);
        },
      },
    },
    runtime: {
      async sendMessage(message) {
        if (message?.type === "LIGHT_TRANSLATE_AI_CATALOG") {
          return { ok: true, data: await catalog };
        }
        return { ok: true };
      },
      async getPlatformInfo() {
        return { os: "mac" };
      },
      onMessage: {
        addListener(listener) {
          runtimeListeners.push(listener);
        },
      },
      async openOptionsPage() {
        return null;
      },
    },
    tabs: {
      async query() {
        return [];
      },
      async sendMessage() {
        return null;
      },
      async create() {
        return null;
      },
      async reload() {
        return null;
      },
    },
  };

  globalThis.__popupPreview = {
    getSync: () => ({ ...syncState }),
    updateSync: (values) => chrome.storage.sync.set(values),
  };
})();
