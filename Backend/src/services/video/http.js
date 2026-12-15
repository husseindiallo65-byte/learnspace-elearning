// fetch avec délai maximal ; les erreurs réseau sont remontées sous forme lisible.
async function httpRequest(url, options = {}, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    const reason = error.name === 'AbortError' ? `délai dépassé (${timeoutMs / 1000} s)` : (error.cause?.code || error.message);
    const e = new Error(`serveur injoignable (${reason})`);
    e.network = true;
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
module.exports = { httpRequest };
