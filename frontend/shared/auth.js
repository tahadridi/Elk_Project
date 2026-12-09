import { api, clearToken, getToken, setToken } from "./api.js";

export const state = {
  user: null,
};

export async function login(username, password) {
  const payload = await api.post("/auth/login", { username, password });
  setToken(payload.access_token);
  state.user = payload.user;
  return payload.user;
}

export async function restoreSession() {
  if (!getToken()) {
    return null;
  }
  try {
    const payload = await api.get("/auth/me");
    state.user = payload.user;
    return payload.user;
  } catch (_error) {
    clearToken();
    state.user = null;
    return null;
  }
}

export async function logout() {
  try {
    if (getToken()) {
      await api.post("/auth/logout");
    }
  } catch (_error) {
    // The local session is cleared even when the API is unavailable.
  } finally {
    clearToken();
    state.user = null;
  }
}

export function clearSession() {
  clearToken();
  state.user = null;
}

export function hasRole(...roles) {
  return Boolean(state.user && roles.includes(state.user.role));
}

export function canAccess(route) {
  if (!state.user) {
    return false;
  }
  if (route === "upload") {
    return hasRole("admin", "analyst");
  }
  if (route === "admin") {
    return hasRole("admin");
  }
  return true;
}
