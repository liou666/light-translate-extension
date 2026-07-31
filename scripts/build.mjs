import { cp, mkdir, readFile, rm, stat } from "node:fs/promises";
import { execFile } from "node:child_process";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { build } from "esbuild";

const execFileAsync = promisify(execFile);
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const dist = resolve(root, "dist");
const extensionDir = resolve(dist, "轻译-extension");
const runtimeDir = resolve(root, "extension-runtime");
const entries = ["manifest.json", "request-rules.json", "i18n.js", "provider-branding.js", "_locales", "extension-runtime", "content", "popup", "options", "assets"];
const ortRuntimeFiles = [
  "ort-wasm-simd-threaded.asyncify.mjs",
  "ort-wasm-simd-threaded.asyncify.wasm",
];
const commonBuildOptions = {
  bundle: true,
  splitting: false,
  platform: "browser",
  target: ["chrome114"],
  define: {
    "process.env.NODE_ENV": '"production"',
    global: "globalThis",
  },
  inject: [resolve(root, "scripts/process-shim.js")],
  minify: true,
  sourcemap: false,
  metafile: true,
};

await rm(dist, { recursive: true, force: true });
await rm(runtimeDir, { recursive: true, force: true });
await mkdir(runtimeDir, { recursive: true });
const backgroundBuildResult = await build({
  ...commonBuildOptions,
  entryPoints: [resolve(root, "background.js")],
  outfile: resolve(runtimeDir, "background.js"),
  format: "iife",
});
const aiBuildResult = await build({
  ...commonBuildOptions,
  entryPoints: [resolve(root, "ai-translation-runtime.mjs")],
  outfile: resolve(runtimeDir, "ai-translation-runtime.js"),
  format: "iife",
  globalName: "LightTranslateAiRuntime",
});
const miganBuildResult = await build({
  ...commonBuildOptions,
  entryPoints: [resolve(root, "migan-runtime.mjs")],
  outfile: resolve(runtimeDir, "migan-runtime.js"),
  format: "iife",
  globalName: "LightTranslateMiganRuntime",
});
assertNoDynamicImports(backgroundBuildResult, "后台启动包");
assertNoDynamicImports(aiBuildResult, "AI Provider 按需包");
assertNoDynamicImports(miganBuildResult, "MI-GAN 按需包");

function assertNoDynamicImports(buildResult, label) {
  const dynamicImports = Object.entries(buildResult.metafile.outputs).flatMap(([output, metadata]) => (
    metadata.imports
      .filter((entry) => entry.kind === "dynamic-import")
      .map((entry) => `${output} -> ${entry.path}`)
  ));
  if (dynamicImports.length) {
    throw new Error(`${label} 不允许动态 import：${dynamicImports.join(", ")}`);
  }
}
for (const filename of ortRuntimeFiles) {
  await cp(
    resolve(root, "node_modules", "onnxruntime-web", "dist", filename),
    resolve(runtimeDir, filename),
  );
}
await mkdir(extensionDir, { recursive: true });

for (const entry of entries) {
  await cp(resolve(root, entry), resolve(extensionDir, entry), { recursive: true });
}

const manifest = JSON.parse(await readFile(resolve(extensionDir, "manifest.json"), "utf8"));
if (manifest.manifest_version !== 3) throw new Error("只允许构建 Manifest V3 扩展。");

const zipName = `轻译-v${manifest.version}.zip`;
await execFileAsync("zip", ["-qr", resolve(dist, zipName), "轻译-extension"], { cwd: dist });
const backgroundBytes = (await stat(resolve(runtimeDir, "background.js"))).size;
const aiBytes = (await stat(resolve(runtimeDir, "ai-translation-runtime.js"))).size;
const miganBytes = (await stat(resolve(runtimeDir, "migan-runtime.js"))).size;
console.log(`扩展目录：${extensionDir}`);
console.log(`安装包：${resolve(dist, zipName)}`);
console.log(`后台启动包：${backgroundBytes} bytes`);
console.log(`AI Provider 按需包：${aiBytes} bytes`);
console.log(`MI-GAN 按需包：${miganBytes} bytes`);
