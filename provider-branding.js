(() => {
  const PROVIDER_ICON_FILES = Object.freeze({
    openai: "openai.svg",
    anthropic: "anthropic.svg",
    google: "google.svg",
    openrouter: "openrouter.svg",
    xai: "xai.svg",
    groq: "groq.svg",
    mistral: "mistral.svg",
    deepseek: "deepseek.svg",
  });

  function iconPath(providerId) {
    const file = PROVIDER_ICON_FILES[String(providerId || "").trim().toLowerCase()];
    return file ? `../assets/providers/${file}` : "";
  }

  globalThis.LightTranslateProviderBranding = Object.freeze({
    iconPath,
    providerIds: Object.freeze(Object.keys(PROVIDER_ICON_FILES)),
  });
})();
