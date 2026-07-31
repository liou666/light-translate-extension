const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const popupSource = readFileSync(join(__dirname, "..", "popup", "popup.js"), "utf8");
const transactionSource = popupSource.match(
  /async function saveSettingsTransaction\(settings\) \{[\s\S]*?\n\}/,
)?.[0];
const encodeChoiceSource = popupSource.match(/function encodeAiChoice\(provider, model\) \{[\s\S]*?\n\}/)?.[0];
const parseChoiceSource = popupSource.match(/function parseTranslationChoice\(value\) \{[\s\S]*?\n\}/)?.[0];
const choiceSnapshotSource = popupSource.match(/function translationChoiceSnapshot\(settings\) \{[\s\S]*?\n\}/)?.[0];
const saveChoiceSource = popupSource.match(/async function saveTranslationChoice\(\) \{[\s\S]*?\n\}/)?.[0];
const serviceTriggerLabelSource = popupSource.match(/function serviceTriggerLabel\(option, choice\) \{[\s\S]*?\n\}/)?.[0];
const hasAiProviderKeySource = popupSource.match(/function hasAiProviderKey\(providerId\) \{[\s\S]*?\n\}/)?.[0];
const guideToAiProviderSettingsSource = popupSource.match(
  /async function guideToAiProviderSettings\(providerId, messageKey\) \{[\s\S]*?\n\}/,
)?.[0];
const closePopupSurfaceSource = popupSource.match(/function closePopupSurface\(\) \{[\s\S]*?\n\}/)?.[0];
const requestTranslationChoiceSource = popupSource.match(
  /function requestTranslationChoice\(value, \{ requestedMode = "" \} = \{\}\) \{[\s\S]*?\n\}/,
)?.[0];
const selectTranslationModeSource = popupSource.match(/function selectTranslationMode\(mode\) \{[\s\S]*?\n\}/)?.[0];
const selectServiceOptionSource = popupSource.match(/function selectServiceOption\(value\) \{[\s\S]*?\n\}/)?.[0];
const renderAiSetupAvailabilitySource = popupSource.match(
  /function renderAiSetupAvailability\(enabledModels\) \{[\s\S]*?\n\}/,
)?.[0];
const configuredAiProvidersSource = popupSource.match(
  /configuredAiProviders = new Set\(Object\.entries\(localSettings\.aiProviderKeys \|\| \{\}\)[\s\S]*?\.map\(\(\[providerId\]\) => providerId\)\);/,
)?.[0];
const flushTasks = () => new Promise((resolve) => setImmediate(resolve));

function createHarness() {
  assert.ok(transactionSource, "saveSettingsTransaction must remain testable");
  const writes = [];
  const chrome = {
    storage: {
      sync: {
        set(settings) {
          let resolve;
          let reject;
          const promise = new Promise((onResolve, onReject) => {
            resolve = onResolve;
            reject = onReject;
          });
          writes.push({ settings, promise, resolve, reject });
          return promise;
        },
      },
    },
  };
  const context = vm.createContext({ chrome, Promise, Map, Object, Error });
  vm.runInContext(`
    const saveVersions = new Map();
    let storageSaveQueue = Promise.resolve();
    ${transactionSource}
    globalThis.saveSettingsTransaction = saveSettingsTransaction;
  `, context);
  return { save: context.saveSettingsTransaction, writes };
}

function createTranslationChoiceHarness() {
  for (const source of [transactionSource, encodeChoiceSource, parseChoiceSource, choiceSnapshotSource, saveChoiceSource]) {
    assert.ok(source, "translation choice persistence functions must remain testable");
  }
  const writes = [];
  const chrome = {
    storage: {
      sync: {
        set(settings) {
          let resolve;
          let reject;
          const promise = new Promise((onResolve, onReject) => {
            resolve = onResolve;
            reject = onReject;
          });
          writes.push({ settings, resolve, reject });
          return promise;
        },
      },
    },
  };
  const context = vm.createContext({ chrome, Promise, Map, Object, Error, encodeURIComponent, decodeURIComponent });
  vm.runInContext(`
    const saveVersions = new Map();
    let storageSaveQueue = Promise.resolve();
    let currentSettings = { translationService: "ai", aiProvider: "openai", aiModel: "initial-ai" };
    let persistedTranslationChoice = { ...currentSettings };
    let lastDirectService = "google";
    const elements = { translationService: { value: "google" } };
    const renderServicePicker = () => {};
    const showToast = () => {};
    const t = (key) => key;
    ${encodeChoiceSource}
    ${parseChoiceSource}
    ${choiceSnapshotSource}
    ${transactionSource}
    ${saveChoiceSource}
    globalThis.saveTranslationChoice = saveTranslationChoice;
    globalThis.elements = elements;
    globalThis.getChoiceState = () => ({ ...currentSettings });
  `, context);
  return { context, writes };
}

function createAiChoiceGuardHarness({
  configuredProviders = [],
  initialSettings = {
    translationService: "google",
    aiProvider: "openai",
    aiModel: "gpt-5.4-nano",
  },
  initialValue = "google",
  preferredValue = "ai:openai:gpt-5.4-nano",
} = {}) {
  for (const source of [
    transactionSource,
    encodeChoiceSource,
    parseChoiceSource,
    saveChoiceSource,
    hasAiProviderKeySource,
    requestTranslationChoiceSource,
    selectTranslationModeSource,
    selectServiceOptionSource,
  ]) {
    assert.ok(source, "AI translation choice guard functions must remain testable");
  }

  const writes = [];
  const chrome = {
    storage: {
      sync: {
        set(settings) {
          writes.push(structuredClone(settings));
          return Promise.resolve();
        },
      },
    },
  };
  const context = vm.createContext({
    chrome,
    Promise,
    Map,
    Object,
    Error,
    Event: class Event {
      constructor(type, options = {}) {
        this.type = type;
        this.bubbles = options.bubbles === true;
      }
    },
    encodeURIComponent,
    decodeURIComponent,
  });
  vm.runInContext(`
    const saveVersions = new Map();
    let storageSaveQueue = Promise.resolve();
    let currentSettings = ${JSON.stringify(initialSettings)};
    let persistedTranslationChoice = { ...currentSettings };
    let lastDirectService = "google";
    let configuredAiProviders = new Set(${JSON.stringify(configuredProviders)});
    let dispatchedChanges = 0;
    const pendingSaves = [];
    const settingsGuides = [];
    const elements = {
      translationService: {
        value: ${JSON.stringify(initialValue)},
        dispatchEvent(event) {
          if (event.type === "change") {
            dispatchedChanges += 1;
            pendingSaves.push(saveTranslationChoice());
          }
          return true;
        },
      },
    };
    const servicePicker = {
      select: elements.translationService,
      trigger: { focus() {} },
    };
    const renderServicePicker = () => {};
    const showToast = () => {};
    const t = (key) => key;
    const closeAiOptions = () => {};
    const closeServicePicker = () => {};
    const getPreferredAiChoice = () => ${JSON.stringify(preferredValue)};
    const guideToAiProviderSettings = (providerId, messageKey) => {
      settingsGuides.push({ providerId, messageKey });
    };
    ${encodeChoiceSource}
    ${parseChoiceSource}
    ${transactionSource}
    ${saveChoiceSource}
    ${hasAiProviderKeySource}
    ${requestTranslationChoiceSource}
    ${selectTranslationModeSource}
    ${selectServiceOptionSource}
    globalThis.selectTranslationMode = selectTranslationMode;
    globalThis.selectServiceOption = selectServiceOption;
    globalThis.getChoiceState = () => ({ ...currentSettings });
    globalThis.getSelectValue = () => elements.translationService.value;
    globalThis.getDispatchedChanges = () => dispatchedChanges;
    globalThis.getSettingsGuides = () => settingsGuides.map((entry) => ({ ...entry }));
    globalThis.waitForSaves = () => Promise.all(pendingSaves);
  `, context);
  return { context, writes };
}

test("translation choices are persisted in interaction order", async () => {
  const { save, writes } = createHarness();
  const first = save({ translationService: "google" });
  const last = save({ translationService: "ai", aiProvider: "openai", aiModel: "gpt-last" });

  await flushTasks();
  assert.equal(writes.length, 1);
  assert.equal(writes[0].settings.translationService, "google");
  writes[0].resolve();
  await first;
  await flushTasks();
  assert.equal(writes.length, 2);
  assert.equal(writes[1].settings.translationService, "ai");
  writes[1].resolve();
  await last;
});

test("a reset supersedes an older failed field save without stale rollback authority", async () => {
  const { save, writes } = createHarness();
  const older = save({ hoverTranslateEnabled: true }).catch((error) => error);
  const reset = save({
    hoverTranslateEnabled: false,
    hoverTranslateTrigger: "ctrl",
    selectionEnabled: true,
    selectionMode: "button",
    autoTranslateLanguages: {},
  });

  await flushTasks();
  writes[0].reject(new Error("older write failed"));
  const olderError = await older;
  assert.equal(olderError.isLatestSettingSave, false);
  await flushTasks();
  assert.equal(writes.length, 2);
  assert.equal(writes[1].settings.hoverTranslateEnabled, false);
  writes[1].resolve();
  await reset;
});

test("two failed rapid translation choices roll back to the last confirmed storage state", async () => {
  const { context, writes } = createTranslationChoiceHarness();
  const first = context.saveTranslationChoice();
  context.elements.translationService.value = "ai:openai:initial-ai";
  const last = context.saveTranslationChoice();

  await flushTasks();
  writes[0].reject(new Error("direct choice failed"));
  await first;
  await flushTasks();
  writes[1].reject(new Error("AI choice failed"));
  await last;
  assert.equal(
    JSON.stringify(context.getChoiceState()),
    JSON.stringify({ translationService: "ai", aiProvider: "openai", aiModel: "initial-ai" }),
  );
});

test("the popup AI model summary shows the selected model name or id, never the provider", () => {
  assert.ok(serviceTriggerLabelSource, "serviceTriggerLabel must remain testable");
  const context = vm.createContext({});
  vm.runInContext(`
    let enabledModels = [];
    const getEnabledAiModels = () => enabledModels;
    const serviceOptionLabel = (option) => option.textContent;
    ${serviceTriggerLabelSource}
    globalThis.setEnabledModels = (models) => { enabledModels = models; };
    globalThis.serviceTriggerLabel = serviceTriggerLabel;
  `, context);

  const choice = { service: "ai", provider: "deepseek", model: "deepseek-v4-flash" };
  context.setEnabledModels([{
    provider: { id: "deepseek", label: "DeepSeek" },
    model: { id: "deepseek-v4-flash", name: "DeepSeek V4 Flash" },
  }]);
  assert.equal(
    context.serviceTriggerLabel({ textContent: "DeepSeek · DeepSeek V4 Flash" }, choice),
    "DeepSeek V4 Flash",
  );

  context.setEnabledModels([{
    provider: { id: "deepseek", label: "DeepSeek" },
    model: { id: "deepseek-v4-flash", name: "" },
  }]);
  assert.equal(
    context.serviceTriggerLabel({ textContent: "DeepSeek · deepseek-v4-flash" }, choice),
    "deepseek-v4-flash",
  );
});

test("popup initialization retains only trimmed AI-key presence, not key values", () => {
  assert.ok(configuredAiProvidersSource, "AI key-presence initialization must remain testable");
  const context = vm.createContext({});
  vm.runInContext(`
    const localSettings = {
      aiProviderKeys: {
        openai: "  secret-openai  ",
        deepseek: "   ",
        anthropic: "secret-anthropic",
        google: null,
      },
    };
    let configuredAiProviders = new Set();
    ${configuredAiProvidersSource}
    globalThis.getConfiguredProviderIds = () => [...configuredAiProviders];
    globalThis.hasRawKeyValue = (value) => configuredAiProviders.has(value);
  `, context);

  assert.equal(JSON.stringify(context.getConfiguredProviderIds()), JSON.stringify(["openai", "anthropic"]));
  assert.equal(context.hasRawKeyValue("secret-openai"), false);
  assert.equal(context.hasRawKeyValue("secret-anthropic"), false);
});

test("selecting AI without a configured key preserves state and guides to its provider", async () => {
  const { context, writes } = createAiChoiceGuardHarness();

  context.selectTranslationMode("ai");
  await flushTasks();

  assert.equal(context.getSelectValue(), "google");
  assert.equal(
    JSON.stringify(context.getChoiceState()),
    JSON.stringify({ translationService: "google", aiProvider: "openai", aiModel: "gpt-5.4-nano" }),
  );
  assert.equal(context.getDispatchedChanges(), 0);
  assert.equal(writes.length, 0);
  assert.equal(
    JSON.stringify(context.getSettingsGuides()),
    JSON.stringify([{ providerId: "openai", messageKey: "popup.model.apiKeyRequired" }]),
  );
});

test("selecting AI with no enabled model preserves state and opens the generic setup guide", async () => {
  const { context, writes } = createAiChoiceGuardHarness({ preferredValue: "" });

  context.selectTranslationMode("ai");
  await flushTasks();

  assert.equal(context.getSelectValue(), "google");
  assert.equal(context.getDispatchedChanges(), 0);
  assert.equal(writes.length, 0);
  assert.equal(
    JSON.stringify(context.getSettingsGuides()),
    JSON.stringify([{ providerId: "openai", messageKey: "popup.model.setupRequired" }]),
  );
});

test("AI setup availability exposes a separate shortcut without changing the selected mode", () => {
  assert.ok(renderAiSetupAvailabilitySource, "AI setup availability must remain testable");
  const context = vm.createContext({});
  vm.runInContext(`
    const elements = {
      aiSetupShortcut: { hidden: true },
      translationModeAi: { disabled: false },
    };
    let currentSettings = { translationService: "google" };
    ${renderAiSetupAvailabilitySource}
    globalThis.renderAiSetupAvailability = renderAiSetupAvailability;
    globalThis.setTranslationService = (service) => { currentSettings.translationService = service; };
    globalThis.getState = () => ({
      shortcutHidden: elements.aiSetupShortcut.hidden,
      aiDisabled: elements.translationModeAi.disabled,
    });
  `, context);

  context.renderAiSetupAvailability([]);
  assert.equal(
    JSON.stringify(context.getState()),
    JSON.stringify({ shortcutHidden: false, aiDisabled: true }),
  );

  context.renderAiSetupAvailability([{ provider: {}, model: {} }]);
  assert.equal(
    JSON.stringify(context.getState()),
    JSON.stringify({ shortcutHidden: true, aiDisabled: false }),
  );

  context.setTranslationService("ai");
  context.renderAiSetupAvailability([]);
  assert.equal(
    JSON.stringify(context.getState()),
    JSON.stringify({ shortcutHidden: false, aiDisabled: false }),
  );
});

test("clicking the already-selected AI mode still guides when its key is missing", async () => {
  const aiChoice = "ai:openai:gpt-5.4-nano";
  const { context, writes } = createAiChoiceGuardHarness({
    initialSettings: {
      translationService: "ai",
      aiProvider: "openai",
      aiModel: "gpt-5.4-nano",
    },
    initialValue: aiChoice,
    preferredValue: aiChoice,
  });

  context.selectTranslationMode("ai");
  await flushTasks();

  assert.equal(context.getSelectValue(), aiChoice);
  assert.equal(context.getDispatchedChanges(), 0);
  assert.equal(writes.length, 0);
  assert.equal(
    JSON.stringify(context.getSettingsGuides()),
    JSON.stringify([{ providerId: "openai", messageKey: "popup.model.apiKeyRequired" }]),
  );
});

test("the AI model dropdown cannot bypass the missing-key guard", async () => {
  const { context, writes } = createAiChoiceGuardHarness();

  context.selectServiceOption("ai:anthropic:claude-sonnet-4");
  await flushTasks();

  assert.equal(context.getSelectValue(), "google");
  assert.equal(context.getDispatchedChanges(), 0);
  assert.equal(writes.length, 0);
  assert.equal(
    JSON.stringify(context.getSettingsGuides()),
    JSON.stringify([{ providerId: "anthropic", messageKey: "popup.model.apiKeyRequired" }]),
  );
});

test("selecting AI with a configured provider key persists the choice normally", async () => {
  const { context, writes } = createAiChoiceGuardHarness({ configuredProviders: ["openai"] });

  context.selectTranslationMode("ai");
  await context.waitForSaves();

  assert.equal(context.getSelectValue(), "ai:openai:gpt-5.4-nano");
  assert.equal(context.getDispatchedChanges(), 1);
  assert.equal(context.getSettingsGuides().length, 0);
  assert.deepEqual(writes, [{
    translationService: "ai",
    aiProvider: "openai",
    aiModel: "gpt-5.4-nano",
  }]);
  assert.equal(
    JSON.stringify(context.getChoiceState()),
    JSON.stringify({ translationService: "ai", aiProvider: "openai", aiModel: "gpt-5.4-nano" }),
  );
});

test("the missing-key guide opens the exact provider once at the API-key field", async () => {
  assert.ok(guideToAiProviderSettingsSource, "guideToAiProviderSettings must remain testable");
  assert.ok(closePopupSurfaceSource, "closePopupSurface must remain testable");
  const messages = [];
  const toasts = [];
  let closed = 0;
  const chrome = {
    runtime: {
      async sendMessage(message) {
        messages.push(structuredClone(message));
        return { ok: true };
      },
    },
  };
  const context = vm.createContext({ chrome, Error, Promise });
  vm.runInContext(`
    let aiSettingsOpening = false;
    const aiCatalog = [{ id: "deepseek", label: "DeepSeek" }];
    const t = (key, variables = {}) => \`${"${key}"}:\${variables.provider || ""}\`;
    const showToast = (message, options) => globalThis.toasts.push({ message, options });
    const window = { close: () => { globalThis.closed += 1; } };
    const IS_FLOATING_HOME = false;
    globalThis.toasts = [];
    globalThis.closed = 0;
    ${closePopupSurfaceSource}
    ${guideToAiProviderSettingsSource}
    globalThis.guideToAiProviderSettings = guideToAiProviderSettings;
  `, context);
  context.toasts = toasts;
  context.closed = closed;

  await Promise.all([
    context.guideToAiProviderSettings("deepseek", "popup.model.apiKeyRequired"),
    context.guideToAiProviderSettings("deepseek", "popup.model.apiKeyRequired"),
  ]);

  assert.deepEqual(messages, [{
    type: "LIGHT_TRANSLATE_OPEN_SETTINGS",
    section: "translation-engine",
    provider: "deepseek",
    focus: "api-key",
    reason: "missing-api-key",
  }]);
  assert.equal(context.closed, 1);
  assert.equal(context.toasts.length, 1);
  assert.equal(context.toasts[0].message, "popup.model.apiKeyRequired:DeepSeek");
});

test("the no-model guide opens generic AI settings without claiming the API key is missing", async () => {
  assert.ok(guideToAiProviderSettingsSource, "guideToAiProviderSettings must remain testable");
  assert.ok(closePopupSurfaceSource, "closePopupSurface must remain testable");
  const messages = [];
  const chrome = {
    runtime: {
      async sendMessage(message) {
        messages.push(structuredClone(message));
        return { ok: true };
      },
    },
  };
  const context = vm.createContext({ chrome, Error, Promise, Object });
  vm.runInContext(`
    let aiSettingsOpening = false;
    const aiCatalog = [{ id: "openai", label: "OpenAI" }];
    const t = (key) => key;
    const showToast = (message, options) => globalThis.toasts.push({ message, options });
    const window = { close: () => { globalThis.closed += 1; } };
    const IS_FLOATING_HOME = false;
    globalThis.toasts = [];
    globalThis.closed = 0;
    ${closePopupSurfaceSource}
    ${guideToAiProviderSettingsSource}
    globalThis.guideToAiProviderSettings = guideToAiProviderSettings;
  `, context);

  await context.guideToAiProviderSettings("openai", "popup.model.setupRequired");

  assert.deepEqual(messages, [{
    type: "LIGHT_TRANSLATE_OPEN_SETTINGS",
    section: "translation-engine",
  }]);
  assert.equal(context.closed, 1);
  assert.equal(context.toasts.length, 1);
  assert.equal(context.toasts[0].message, "popup.model.setupRequired");
  assert.equal(context.toasts[0].options.tone, "default");
});

test("embedded popup close requests are delegated to the floating panel host", () => {
  assert.ok(closePopupSurfaceSource, "closePopupSurface must remain testable");
  const context = vm.createContext({});
  vm.runInContext(`
    const messages = [];
    const window = {
      parent: { postMessage: (message, origin) => messages.push({ message, origin }) },
      close: () => { throw new Error("embedded popup must not close the browser surface"); },
    };
    const IS_FLOATING_HOME = true;
    ${closePopupSurfaceSource}
    closePopupSurface();
    globalThis.messages = messages;
  `, context);

  assert.deepEqual(structuredClone(context.messages), [{
    message: { type: "LIGHT_TRANSLATE_FLOATING_HOME_CLOSE" },
    origin: "*",
  }]);
});
