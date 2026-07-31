(() => {
  const syncState = {
    uiLanguage: "zh-CN",
    floatingBallEnabled: true,
    floatingBallClickAction: "panel",
    floatingBallCompact: false,
    floatingBallDisabledHosts: {
      "*.example.com/preview*": true,
      "*.example.com/download-subtitle*": true,
      "docs.example.com/*": true,
      "https://localhost/index.html*": true,
    },
    floatingBallSide: "right",
    floatingBallTransparency: 30,
  };
  const previewParams = new URLSearchParams(location.search);
  if (previewParams.get("expertSet") === "single") {
    syncState.aiExpert = "general";
    syncState.enabledAiExperts = ["general"];
  }
  const localState = { aiProviderKeys: {}, aiProviderModelCatalogs: {} };
  const listeners = [];
  const aiExperts = import("../ai-experts.mjs")
    .then(({ listAiExpertMetadata }) => listAiExpertMetadata());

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
        queueMicrotask(() => listeners.forEach((listener) => listener(changes, areaName)));
      },
    };
  }

  globalThis.chrome = {
    storage: {
      sync: createStorageArea(syncState, "sync"),
      local: createStorageArea(localState, "local"),
      onChanged: {
        addListener(listener) {
          listeners.push(listener);
        },
      },
    },
    runtime: {
      async sendMessage(message) {
        if (message?.type === "LIGHT_TRANSLATE_AI_CATALOG") {
          return { ok: true, data: { providers: [], experts: await aiExperts } };
        }
        return { ok: true };
      },
    },
    permissions: {
      async contains() {
        return true;
      },
      async request() {
        return true;
      },
    },
    tabs: {
      async create() {
        return null;
      },
    },
  };
  globalThis.__optionsPreview = {
    getSync: () => ({ ...syncState }),
    updateSync: (values) => chrome.storage.sync.set(values),
  };

  if (!location.hash) history.replaceState(null, "", `${location.pathname}#floating-ball`);
})();
