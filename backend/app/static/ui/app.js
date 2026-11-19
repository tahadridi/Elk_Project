import { canAccess, clearSession, login, logout, restoreSession, state } from "./auth.js";
import { alertBox, flash, loading, setButtonBusy, toast } from "./ui.js";
import { renderDashboard } from "./pages/dashboard.js";
import { renderSecurity } from "./pages/security.js";
import { renderUpload } from "./pages/upload.js";
import { renderSearch } from "./pages/search.js";
import { renderHistory } from "./pages/history.js";
import { renderKibana } from "./pages/kibana.js";
import { renderNotFound } from "./pages/notFound.js";
import { renderAdmin } from "./pages/admin.js";

const ROUTES = {
  dashboard: renderDashboard,
  security: renderSecurity,
  upload: renderUpload,
  search: renderSearch,
  history: renderHistory,
  kibana: renderKibana,
  admin: renderAdmin,
};

const TITLES = {
  dashboard: "Tableau de bord",
  security: "Vue de sécurité",
  upload: "Importer des journaux",
  search: "Recherche de journaux",
  history: "Historique des recherches",
  kibana: "Dashboard Kibana",
  admin: "Administration",
  "admin/users": "Utilisateurs",
  "admin/settings": "Paramètres",
  "admin/security": "Événements de sécurité",
  "admin/ip-blocks": "Blocages IP",
};

const loginView = document.getElementById("login-view");
const appView = document.getElementById("app-view");
const loginForm = document.getElementById("login-form");
const loginError = document.getElementById("login-error");
const loginSubmit = document.getElementById("login-submit");
const pageContent = document.getElementById("page-content");
const pageTitle = document.getElementById("page-title");
const logoutButton = document.getElementById("logout-button");

let currentCleanup = null;
let renderToken = 0;

function parseHash() {
  const raw = location.hash.replace(/^#\/?/, "");
  const [name = "dashboard", tab = ""] = raw.split("/");
  return {
    name: name || "dashboard",
    tab,
  };
}

function showLogin() {
  loginView.hidden = false;
  appView.hidden = true;
  loginError.hidden = true;
  loginForm.reset();
  window.setTimeout(() => document.getElementById("login-username")?.focus(), 0);
}

function showApp() {
  loginView.hidden = true;
  appView.hidden = false;
  updateUser();
}

function updateUser() {
  if (!state.user) {
    return;
  }
  const name = document.getElementById("user-name");
  const role = document.getElementById("user-role");
  const avatar = document.getElementById("user-avatar");
  if (name) name.textContent = state.user.username;
  if (role) role.textContent = state.user.role;
  if (avatar) avatar.textContent = state.user.username.slice(0, 1).toUpperCase();

  document.querySelectorAll("[data-roles]").forEach((link) => {
    const roles = link.dataset.roles.split(",").map((item) => item.trim());
    link.hidden = !roles.includes(state.user.role);
  });
}

function setActiveNav(name) {
  document.querySelectorAll("[data-route]").forEach((link) => {
    link.classList.toggle("active", link.dataset.route === name);
  });
}

function setPageTitle(name, tab) {
  const key = name === "admin" && tab ? `${name}/${tab}` : name;
  if (pageTitle) {
    pageTitle.textContent = TITLES[key] || TITLES[name] || "Security Monitoring";
  }
}

function setBreadcrumb(items) {
  const root = document.getElementById("breadcrumb");
  if (!root) {
    return;
  }
  root.replaceChildren(
    ...items.map((item, index) => {
      const li = document.createElement("li");
      li.className = "breadcrumb-item";
      if (index === items.length - 1) {
        li.classList.add("active");
        li.setAttribute("aria-current", "page");
        li.textContent = item;
      } else {
        const link = document.createElement("a");
        link.href = "#/dashboard";
        link.textContent = item;
        li.append(link);
      }
      return li;
    }),
  );
}

async function renderCurrentRoute() {
  if (!state.user) {
    showLogin();
    return;
  }

  const token = ++renderToken;
  const { name, tab } = parseHash();

  if (name === "login") {
    location.hash = "#/dashboard";
    return;
  }

  if (!ROUTES[name]) {
    if (currentCleanup) {
      currentCleanup();
      currentCleanup = null;
    }
    setActiveNav("");
    setPageTitle("404", "");
    setBreadcrumb(["Console", "404"]);
    pageContent.replaceChildren(loading("Recherche de la page…"));
    const cleanup = await renderNotFound(pageContent, { path: name });
    if (token === renderToken) {
      currentCleanup = cleanup;
    }
    return;
  }

  if (!canAccess(name)) {
    toast("Vous n'avez pas accès à cette section.", "warning");
    location.hash = "#/dashboard";
    return;
  }

  if (currentCleanup) {
    currentCleanup();
    currentCleanup = null;
  }

  setActiveNav(name);
  setPageTitle(name, tab);
  setBreadcrumb(["Console", TITLES[name] || "Security Monitoring"]);
  pageContent.replaceChildren(loading("Chargement de la page…"));

  try {
    const cleanup = await ROUTES[name](pageContent, { user: state.user, tab });
    if (token === renderToken && typeof cleanup === "function") {
      currentCleanup = cleanup;
    }
  } catch (error) {
    if (token !== renderToken) {
      return;
    }
    pageContent.replaceChildren(alertBox(error.message));
    toast(error.message, "error");
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.hidden = true;
  setButtonBusy(loginSubmit, true, "Connexion…");

  try {
    const username = document.getElementById("login-username").value.trim();
    const password = document.getElementById("login-password").value;
    await login(username, password);
    showApp();
    if (!location.hash || location.hash === "#/login" || location.hash === "#") {
      location.hash = "#/dashboard";
    }
    await renderCurrentRoute();
    flash(`Bienvenue ${state.user.username}.`, "success");
  } catch (error) {
    loginError.textContent = error.message;
    loginError.hidden = false;
  } finally {
    setButtonBusy(loginSubmit, false);
  }
});

logoutButton.addEventListener("click", async () => {
  await logout();
  showLogin();
  location.hash = "#/login";
  flash("Vous êtes déconnecté.", "success");
});

window.addEventListener("hashchange", () => {
  if (state.user) {
    renderCurrentRoute();
  }
});

window.addEventListener("sm:auth-expired", () => {
  clearSession();
  showLogin();
  location.hash = "#/login";
  toast("Votre session a expiré. Reconnectez-vous.", "warning");
});

async function boot() {
  const user = await restoreSession();
  if (user) {
    showApp();
    if (!location.hash || location.hash === "#/login" || location.hash === "#") {
      location.hash = "#/dashboard";
    }
    await renderCurrentRoute();
  } else {
    showLogin();
  }
}

document.addEventListener("DOMContentLoaded", boot);
