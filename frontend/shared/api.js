const API_BASE = "/api/v1";
const TOKEN_KEY = "sm_access_token";

export class ApiError extends Error {
  constructor(message, status = 0, code = "REQUEST_FAILED", details = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getToken() {
  return sessionStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  sessionStorage.setItem(TOKEN_KEY, token);
}

export function clearToken() {
  sessionStorage.removeItem(TOKEN_KEY);
}

async function parseBody(response) {
  if (response.status === 204) {
    return null;
  }
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return response.json();
  }
  return response.text();
}

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const token = getToken();
  const body = options.body;

  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  if (body !== undefined && body !== null && !(body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
      body:
        body === undefined || body === null || body instanceof FormData
          ? body
          : JSON.stringify(body),
    });
  } catch (_error) {
    throw new ApiError(
      "Le service est injoignable. Vérifiez que la plateforme est démarrée.",
      0,
      "NETWORK_ERROR",
    );
  }

  const payload = await parseBody(response);

  if (!response.ok) {
    if (response.status === 401 && token) {
      clearToken();
      window.dispatchEvent(new CustomEvent("sm:auth-expired"));
    }
    const error = payload && typeof payload === "object" ? payload.error : null;
    throw new ApiError(
      error?.message || `La requête a échoué (HTTP ${response.status})`,
      response.status,
      error?.code || "REQUEST_FAILED",
      error?.details || null,
    );
  }

  return payload;
}

export const api = {
  get(path) {
    return request(path);
  },

  post(path, body) {
    return request(path, { method: "POST", body });
  },

  put(path, body) {
    return request(path, { method: "PUT", body });
  },

  patch(path, body) {
    return request(path, { method: "PATCH", body });
  },

  delete(path) {
    return request(path, { method: "DELETE" });
  },

  upload(path, formData) {
    return request(path, { method: "POST", body: formData });
  },

  async health() {
    let response;
    try {
      response = await fetch("/health", {
        headers: { Accept: "application/json" },
      });
    } catch (_error) {
      throw new ApiError("Le service de santé est injoignable.", 0, "NETWORK_ERROR");
    }
    const payload = await parseBody(response);
    if (!response.ok && response.status !== 503) {
      const error = payload && typeof payload === "object" ? payload.error : null;
      throw new ApiError(
        error?.message || `Le contrôle de santé a échoué (HTTP ${response.status})`,
        response.status,
        error?.code || "HEALTH_FAILED",
      );
    }
    return payload;
  },

  async download(path, filename) {
    const headers = new Headers();
    const token = getToken();
    if (token) {
      headers.set("Authorization", `Bearer ${token}`);
    }

    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, { headers });
    } catch (_error) {
      throw new ApiError("L'export est injoignable.", 0, "NETWORK_ERROR");
    }

    if (!response.ok) {
      if (response.status === 401 && token) {
        clearToken();
        window.dispatchEvent(new CustomEvent("sm:auth-expired"));
      }
      const payload = await parseBody(response);
      const error = payload && typeof payload === "object" ? payload.error : null;
      throw new ApiError(
        error?.message || "L'export a échoué.",
        response.status,
        error?.code || "EXPORT_FAILED",
      );
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.append(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  },
};
