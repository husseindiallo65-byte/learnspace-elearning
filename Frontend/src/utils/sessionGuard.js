const API_ORIGIN = "http://localhost:5000";
const PUBLIC_AUTH = /\/api\/auth\/(login|register|forgot-password|reset-password|verify-email)$/;

/**
 * Session expirée ou révoquée : si l'API répond 401 à une requête authentifiée, le jeton local est supprimé et
 * l'utilisateur est renvoyé vers la connexion (avec un message), au lieu de rester dans un écran cassé.
 * Installé une seule fois au démarrage : couvre toutes les fonctions d'appel à l'API.
 */
export function installSessionGuard() {
  if (window.__sessionGuardInstalled) return;
  window.__sessionGuardInstalled = true;
  const nativeFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const response = await nativeFetch(input, init);
    try {
      const url = typeof input === "string" ? input : input?.url || "";
      if (response.status === 401 && url.startsWith(API_ORIGIN) && !PUBLIC_AUTH.test(url.split("?")[0]) && localStorage.getItem("token")) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");
        if (!window.location.pathname.startsWith("/connexion")) window.location.assign("/connexion?session=expiree");
      }
    } catch { /* ne jamais casser la requête d'origine */ }
    return response;
  };
}
