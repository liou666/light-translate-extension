const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const root = join(__dirname, "..");
const content = readFileSync(join(root, "content", "content.js"), "utf8");
const options = readFileSync(join(root, "options", "options.html"), "utf8");
const optionsSource = readFileSync(join(root, "options", "options.js"), "utf8");
const background = readFileSync(join(root, "background.js"), "utf8");

function resolveChoice(value, settings) {
  const start = content.indexOf("function resolveScopedTranslationChoice(value)");
  const end = content.indexOf("\n  function isContextAwareTranslationEnabled", start);
  assert.ok(start >= 0 && end > start, "scoped service resolver should remain extractable");
  const functionSource = content.slice(start, end);
  const result = vm.runInNewContext(`${functionSource}\nresolveScopedTranslationChoice(value);`, {
    value,
    settings,
    decodeURIComponent,
  });
  return JSON.parse(JSON.stringify(result));
}

test("selection translation can inherit the page service or choose a dedicated model", () => {
  assert.deepEqual(
    resolveChoice("inherit", { translationService: "ai", aiProvider: "openai", aiModel: "gpt-page" }),
    { service: "ai", provider: "openai", model: "gpt-page" },
  );
  assert.deepEqual(
    resolveChoice("google", { translationService: "ai", aiProvider: "openai", aiModel: "gpt-page" }),
    { service: "google", provider: "", model: "" },
  );
  assert.deepEqual(
    resolveChoice("ai:deepseek:deepseek%3Av4%2Fflash", { translationService: "bing" }),
    { service: "ai", provider: "deepseek", model: "deepseek:v4/flash" },
  );
});

test("only selection translation supplies the scoped service override", () => {
  assert.match(content, /selectionTranslationService: "inherit"/);
  assert.match(content, /translationChoice = resolveScopedTranslationChoice\("inherit"\)/);
  assert.match(content, /translationChoice: resolveScopedTranslationChoice\(settings\.selectionTranslationService\)/);
  assert.match(content, /service: translationChoice\.service/);
  assert.match(content, /aiProvider: translationChoice\.provider/);
  assert.match(content, /aiModel: translationChoice\.model/);
  assert.match(options, /id="selection-translation-service"/);
  assert.match(options, /id="test-selection-translation-service"/);
  assert.match(optionsSource, /selectionTranslationService: "inherit"/);
  assert.match(optionsSource, /function renderSelectionTranslationChoices/);
  assert.match(background, /selectionTranslationService: "inherit"/);
});
