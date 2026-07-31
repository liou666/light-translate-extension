const GOOGLE_TRANSLATE_URL = "https://translate.googleapis.com/translate_a/single";
const GOOGLE_BATCH_SEPARATOR = "\n\n\n\n";
const BING_TRANSLATE_URL = "https://api-edge.cognitive.microsofttranslator.com/translate";
const BING_AUTH_URL = "https://edge.microsoft.com/translate/auth";

let bingAccessToken = "";
let bingTokenPromise = null;

function serviceError(code, message, status = 502) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

export function inlineMarkerSignature(value) {
  return [...String(value || "").matchAll(/<(\/?)\s*lt\s*(\d+)\s*>/giu)]
    .map((match) => `${match[1] ? "close" : "open"}:${match[2]}`)
    .sort()
    .join("|");
}

export function preservesInlineMarkers(source, translated) {
  return inlineMarkerSignature(source) === inlineMarkerSignature(translated);
}

function normalizeTranslations(items, translatedTexts, errorCode, errorMessage) {
  if (!Array.isArray(translatedTexts)) throw serviceError(errorCode, errorMessage);

  const translations = [];
  const failures = [];
  items.forEach((item, index) => {
    const id = String(item.id);
    const translation = String(translatedTexts[index] || "").trim();
    if (!translation) {
      failures.push({ id, code: errorCode, message: errorMessage });
      return;
    }
    if (!preservesInlineMarkers(item.text, translation)) {
      failures.push({
        id,
        code: "INCOMPLETE_INLINE_MARKUP",
        message: "翻译服务没有完整保留网页链接或行内格式，请重试。",
      });
      return;
    }
    translations.push({ id, translation });
  });
  return { translations, failures };
}

export async function translateWithGoogle({ sourceLanguage = "auto", targetLanguage, items, fetchImpl = fetch }) {
  const joinedText = items
    .map((item) => String(item.text).replace(/\n{2,}/gu, "\n"))
    .join(GOOGLE_BATCH_SEPARATOR);
  const url = new URL(GOOGLE_TRANSLATE_URL);
  url.searchParams.set("client", "gtx");
  url.searchParams.set("dt", "t");
  url.searchParams.set("dj", "1");
  const googleSourceLanguage = sourceLanguage === "zh-Hans"
    ? "zh-CN"
    : sourceLanguage === "zh-Hant" ? "zh-TW" : sourceLanguage;
  url.searchParams.set("sl", googleSourceLanguage || "auto");
  url.searchParams.set("tl", targetLanguage);
  url.searchParams.set("q", joinedText);

  let response;
  try {
    response = await fetchImpl(url, { signal: AbortSignal.timeout(20_000) });
  } catch (error) {
    if (error?.code) throw error;
    throw serviceError("GOOGLE_TRANSLATE_ERROR", "Google 翻译暂时不可用，请重试或切换服务。");
  }
  if (!response.ok) {
    throw serviceError("GOOGLE_TRANSLATE_ERROR", `Google 翻译返回了 ${response.status}。`);
  }

  const data = await response.json().catch(() => ({}));
  const segments = Array.isArray(data?.sentences)
    ? data.sentences
    : Array.isArray(data?.paragraphGroup)
      ? data.paragraphGroup
      : [];
  const translatedText = segments.map((segment) => String(segment?.trans || "")).join("");
  return normalizeTranslations(
    items,
    translatedText.split(GOOGLE_BATCH_SEPARATOR),
    "GOOGLE_TRANSLATE_ERROR",
    "Google 翻译返回的段落不完整，请重试。",
  );
}

async function getBingAccessToken(fetchImpl, forceRefresh = false) {
  if (forceRefresh) bingAccessToken = "";
  if (bingAccessToken) return bingAccessToken;
  if (bingTokenPromise) return bingTokenPromise;

  bingTokenPromise = (async () => {
    let response;
    try {
      response = await fetchImpl(BING_AUTH_URL, { signal: AbortSignal.timeout(10_000) });
    } catch {
      throw serviceError("BING_TOKEN_ERROR", "无法获取 Microsoft Bing 翻译令牌。");
    }
    if (!response.ok) {
      throw serviceError("BING_TOKEN_ERROR", `Microsoft Bing 令牌服务返回了 ${response.status}。`);
    }
    const token = (await response.text()).trim();
    if (!token) throw serviceError("BING_TOKEN_ERROR", "Microsoft Bing 没有返回翻译令牌。");
    bingAccessToken = token;
    return token;
  })().finally(() => {
    bingTokenPromise = null;
  });
  return bingTokenPromise;
}

export async function translateWithBing({ sourceLanguage = "auto", targetLanguage, items, fetchImpl = fetch }) {
  const url = new URL(BING_TRANSLATE_URL);
  url.searchParams.set("api-version", "3.0");
  url.searchParams.set("to", targetLanguage);
  if (sourceLanguage && sourceLanguage !== "auto") url.searchParams.set("from", sourceLanguage);

  const request = async (token) => fetchImpl(url, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
    },
    body: JSON.stringify(items.map((item) => ({ Text: String(item.text) }))),
    signal: AbortSignal.timeout(20_000),
  });

  let response;
  try {
    response = await request(await getBingAccessToken(fetchImpl));
    if (response.status === 401) {
      response = await request(await getBingAccessToken(fetchImpl, true));
    }
  } catch (error) {
    if (error?.code) throw error;
    throw serviceError("BING_TRANSLATE_ERROR", "Microsoft Bing 翻译暂时不可用，请重试或切换服务。");
  }
  if (!response.ok) {
    throw serviceError("BING_TRANSLATE_ERROR", `Microsoft Bing 翻译返回了 ${response.status}。`);
  }

  const data = await response.json().catch(() => []);
  const translatedTexts = Array.isArray(data)
    ? data.map((item) => item?.translations?.[0]?.text)
    : [];
  return normalizeTranslations(
    items,
    translatedTexts,
    "BING_TRANSLATE_ERROR",
    "Microsoft Bing 翻译返回的段落不完整，请重试。",
  );
}
