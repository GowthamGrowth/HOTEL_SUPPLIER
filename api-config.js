(function (root, factory) {
  const apiConfig = factory();
  if (typeof module === "object" && module.exports) module.exports = apiConfig;
  if (root) root.HotelPosApiConfig = apiConfig;
})(typeof globalThis === "undefined" ? this : globalThis, function () {
  const LOCAL_API_URL = "http://127.0.0.1:8765";

  function isLocalhost(hostname) {
    const host = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
    return host === "localhost" || host === "127.0.0.1" || host === "::1";
  }

  function normalizeApiUrl(value, location) {
    const input = String(value || "").trim();
    if (!input) throw new Error("Enter an API base URL.");

    let url;
    try {
      url = new URL(input);
    } catch {
      throw new Error("Enter a valid API URL, including https://.");
    }

    if (url.protocol !== "https:" && url.protocol !== "http:") {
      throw new Error("The API URL must use HTTPS.");
    }
    if (url.username || url.password || url.search || url.hash || (url.pathname !== "/" && url.pathname !== "")) {
      throw new Error("Enter the API origin only, without credentials, path, query, or fragment.");
    }
    const hostedPage = location &&
      location.protocol !== "file:" &&
      !isLocalhost(location.hostname);
    if (hostedPage && url.protocol !== "https:") {
      throw new Error("HTTPS is required for API connections from a hosted supplier website.");
    }
    if (url.protocol === "http:" && !isLocalhost(url.hostname)) {
      throw new Error("HTTPS is required for API URLs that are not localhost.");
    }
    return url.origin;
  }

  function resolveApiUrl(options) {
    const settings = options || {};
    const location = settings.location || {};
    let candidate = String(settings.override || "").trim();
    if (!candidate) candidate = String(settings.configured || "").trim();

    if (!candidate) {
      const localPage = location.protocol === "file:" || isLocalhost(location.hostname);
      if (localPage) candidate = LOCAL_API_URL;
      else throw new Error("No API URL is configured. Set API_BASE_URL for deployment or enter one in API Settings.");
    }

    return normalizeApiUrl(candidate, location);
  }

  return { isLocalhost, normalizeApiUrl, resolveApiUrl };
});
