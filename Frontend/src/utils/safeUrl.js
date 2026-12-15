/** Ne renvoie l'URL que si elle utilise http(s) : bloque javascript:, data:, vbscript:… (liens et iframes issus du contenu). */
export function safeHttpUrl(value, { httpsOnly = false } = {}) {
  if (typeof value !== "string") return "";
  try {
    const url = new URL(value.trim());
    if (url.protocol === "https:" || (!httpsOnly && url.protocol === "http:")) return url.href;
  } catch { /* URL invalide */ }
  return "";
}
