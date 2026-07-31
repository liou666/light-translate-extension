const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = join(__dirname, "..");
const backgroundSource = readFileSync(join(root, "background.js"), "utf8");
const optionsSource = readFileSync(join(root, "options", "options.js"), "utf8");
const openOptionsSource = backgroundSource.match(
  /async function openOptionsSection\(requestedSection, navigation = \{\}\) \{[\s\S]*?\n\}/,
)?.[0];

function createBackgroundHarness({ existingTab = null, failCreate = false } = {}) {
  assert.ok(openOptionsSource, "openOptionsSection must remain testable");
  const calls = { created: [], updated: [], windows: [], openedDefault: 0 };
  const chrome = {
    runtime: {
      getURL: (path) => `chrome-extension://test/${path}`,
      openOptionsPage: async () => { calls.openedDefault += 1; },
    },
    tabs: {
      query: async () => existingTab ? [existingTab] : [],
      create: async (details) => {
        if (failCreate) throw new Error("create failed");
        calls.created.push(details);
      },
      update: async (id, details) => { calls.updated.push({ id, details }); },
    },
    windows: {
      update: async (id, details) => { calls.windows.push({ id, details }); },
    },
  };
  const context = vm.createContext({ chrome, URL, String });
  vm.runInContext(`${openOptionsSource}; globalThis.openOptionsSection = openOptionsSection;`, context);
  return { calls, openOptionsSection: context.openOptionsSection };
}

test("settings deep links encode provider state and keep the section in the hash", async () => {
  const { calls, openOptionsSection } = createBackgroundHarness();
  await openOptionsSection("translation-engine", {
    provider: "deep seek/&?",
    focus: "api-key",
    reason: "missing-api-key",
  });

  assert.equal(calls.created.length, 1);
  const target = new URL(calls.created[0].url);
  assert.equal(target.pathname, "/options/options.html");
  assert.equal(target.searchParams.get("provider"), "deep seek/&?");
  assert.equal(target.searchParams.get("focus"), "api-key");
  assert.equal(target.searchParams.get("reason"), "missing-api-key");
  assert.equal(target.hash, "#translation-engine");
});

test("generic AI setup links to the translation-engine section without a false API-key target", async () => {
  const { calls, openOptionsSection } = createBackgroundHarness();
  await openOptionsSection("translation-engine");

  assert.equal(calls.created.length, 1);
  const target = new URL(calls.created[0].url);
  assert.equal(target.search, "");
  assert.equal(target.hash, "#translation-engine");
});

test("settings deep links reuse and focus an existing options tab", async () => {
  const { calls, openOptionsSection } = createBackgroundHarness({
    existingTab: { id: 17, windowId: 23 },
  });
  await openOptionsSection("subtitles");

  assert.equal(calls.created.length, 0);
  assert.equal(calls.updated[0].id, 17);
  assert.equal(calls.updated[0].details.active, true);
  assert.equal(calls.updated[0].details.url, "chrome-extension://test/options/options.html#subtitles");
  assert.equal(calls.windows[0].id, 23);
  assert.equal(calls.windows[0].details.focused, true);
});

test("settings navigation failures reject so the message response can report them", async () => {
  const { openOptionsSection } = createBackgroundHarness({ failCreate: true });
  await assert.rejects(openOptionsSection("translation-engine"), /create failed/);
});

test("options deep links are validated, transient, and never persist provider selection", () => {
  assert.match(optionsSource, /aiCatalog\.some\(\(provider\) => provider\.id === intent\.provider\)/);
  assert.match(optionsSource, /selectedProviderId = intent\.provider/);
  assert.match(optionsSource, /elements\.aiApiKey\.focus\(\{ preventScroll: true \}\)/);
  assert.match(optionsSource, /settings\.apiKey\.requiredForAi/);
  assert.match(optionsSource, /history\.replaceState\(history\.state, "", `\$\{location\.pathname\}\$\{location\.hash\}`\)/);
  const selectNavigationProvider = optionsSource.match(
    /function selectNavigationProvider\(intent\) \{[\s\S]*?\n\}/,
  )?.[0] || "";
  assert.doesNotMatch(selectNavigationProvider, /chrome\.storage|currentSettings\.aiProvider/);
});
