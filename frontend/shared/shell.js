import { api } from "./api.js";
import { canAccess, logout, restoreSession } from "./auth.js";
import { getConfig } from "./config.js";
import { alertBox } from "./ui.js";

const ICONS = {
  dashboard:
    '<svg viewBox="0 0 24 24" focusable="false"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
  security:
    '<svg viewBox="0 0 24 24" focusable="false"><path d="M12 3 19 6v5c0 4.5-2.9 7.6-7 9-4.1-1.4-7-4.5-7-9V6l7-3Z"/><path d="m9 12 2 2 4-4"/></svg>',
  upload:
    '<svg viewBox="0 0 24 24" focusable="false"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>',
  search:
    '<svg viewBox="0 0 24 24" focusable="false"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  history:
    '<svg viewBox="0 0 24 24" focusable="false"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/><path d="M12 7v5l3 2"/></svg>',
  kibana:
    '<svg viewBox="0 0 24 24" focusable="false"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/><path d="m13 16 2-3 2 1 3-4"/></svg>',
  admin:
    '<svg viewBox="0 0 24 24" focusable="false"><path d="M4 6h16"/><path d="M4 12h16"/><path d="M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="7" cy="18" r="2"/></svg>',
  logout:
    '<svg viewBox="0 0 24 24" focusable="false"><path d="M10 17l5-5-5-5"/><path d="M15 12H3"/><path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4"/></svg>',
};

const NAV_ITEMS = [
  { route: "dashboard", href: "/dashboard", icon: "dashboard", label: "Tableau de bord" },
  { route: "security", href: "/security", icon: "security", label: "Vue sécurité" },
  { route: "upload", href: "/upload", icon: "upload", label: "Importer des logs", roles: "admin,analyst" },
  { route: "search", href: "/search", icon: "search", label: "Recherche" },
  { route: "history", href: "/history", icon: "history", label: "Historique" },
  { route: "kibana", href: "/kibana", icon: "kibana", label: "Kibana" },
  { route: "admin", href: "/admin/users", icon: "admin", label: "Administration", roles: "admin" },
];

const TITLES = {
  dashboard: "Tableau de bord",
  security: "Vue sécurité",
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

const HEALTH_LABELS = {
  healthy: "Système sain",
  degraded: "Système dégradé",
  down: "Système indisponible",
};

function currentTab() {
  const parts = location.pathname.split("/").filter(Boolean);
  return parts.length > 1 ? parts.slice(1).join("/") : "";
}

function breadcrumbMarkup(route, tab) {
  const crumbs = ["Console", TITLES[route] || "Security Monitoring"];
  if (route === "admin" && tab) {
    crumbs.push(TITLES[`admin/${tab}`] || tab);
  }
  return crumbs
    .map(
      (label, index) =>
        `<li class="breadcrumb-item${index === crumbs.length - 1 ? " active" : ""}"${
          index === crumbs.length - 1 ? ' aria-current="page"' : ""
        }>${label}</li>`,
    )
    .join("");
}

function navMarkup() {
  return NAV_ITEMS.map(
    (item) =>
      `<a class="nav-link" href="${item.href}" data-route="${item.route}"${
        item.roles ? ` data-roles="${item.roles}"` : ""
      }><span class="nav-icon" aria-hidden="true">${ICONS[item.icon] || ""}</span>${item.label}</a>`,
  ).join("");
}

function initials(name) {
  return String(name || "?").trim().slice(0, 2).toUpperCase();
}

function roleLabel(role) {
  const labels = { admin: "Administrateur", analyst: "Analyste", user: "Utilisateur" };
  return labels[role] || role;
}

function shellMarkup(route, tab) {
  const key = route === "admin" && tab ? `admin/${tab}` : route;
  const title = TITLES[key] || TITLES[route] || "Security Monitoring";
  return `
    <div id="app-view" class="app-view">
    <aside class="sidebar">
      <a class="sidebar-brand" href="/dashboard" aria-label="Accueil Security Monitoring">
        <span class="brand-mark small" aria-hidden="true">SM</span>
        <span><strong>Security</strong><span>Monitoring</span></span>
      </a>
      <nav class="main-nav nav flex-column" aria-label="Navigation principale">
        ${navMarkup()}
      </nav>
      <div class="sidebar-links">
        <a href="https://localhost:5601" target="_blank" rel="noopener noreferrer" data-kibana-external>Kibana externe <span aria-hidden="true">↗</span></a>
        <a href="/api/v1/docs" target="_blank" rel="noopener noreferrer">API Swagger <span aria-hidden="true">↗</span></a>
      </div>
      <div class="sidebar-account">
        <span id="sidebar-avatar" class="avatar" aria-hidden="true">?</span>
        <span class="account-meta">
          <strong id="sidebar-user-name">—</strong>
          <span id="sidebar-user-role">—</span>
        </span>
        <a id="admin-link" class="account-admin" href="/admin/users" data-roles="admin" aria-label="Administration" title="Administration">${ICONS.admin}</a>
        <button id="logout-button" class="account-logout" type="button" aria-label="Déconnexion" title="Déconnexion">${ICONS.logout}</button>
      </div>
    </aside>
    <div class="main-column">
      <header class="topbar">
        <div class="topbar-title">
          <p class="eyebrow">Console sécurité</p>
          <h1 id="page-title">${title}</h1>
          <nav aria-label="Fil d'Ariane"><ol id="breadcrumb" class="breadcrumb">${breadcrumbMarkup(route, tab)}</ol></nav>
        </div>
        <form id="global-search-form" class="global-search" role="search">
          <span class="search-icon" aria-hidden="true">${ICONS.search}</span>
          <input id="global-search-input" type="search" placeholder="Rechercher dans les logs, IP, événements…" aria-label="Recherche globale" autocomplete="off">
        </form>
        <div class="topbar-actions">
          <span id="health-pill" class="pill pill-muted">Santé inconnue</span>
        </div>
      </header>
      <main id="page-content" class="page-content" tabindex="-1"></main>
      <footer class="app-footer">
       
      </footer>
    </div>
    </div>
  `;
}

function updateUser(user) {
  const set = (id, value) => {
    const el = document.getElementById(id);
    if (el) el.textContent = value;
  };
  set("sidebar-user-name", user.username);
  set("sidebar-user-role", roleLabel(user.role));
  set("sidebar-avatar", initials(user.username));
  document.querySelectorAll("[data-roles]").forEach((link) => {
    const roles = link.dataset.roles.split(",").map((item) => item.trim());
    link.hidden = !roles.includes(user.role);
  });
}

function setActiveNav(route) {
  document.querySelectorAll("[data-route]").forEach((link) => {
    link.classList.toggle("active", link.dataset.route === route);
  });
}

async function updateHealth() {
  const pill = document.getElementById("health-pill");
  if (!pill) return;
  try {
    const payload = await api.health();
    pill.className = `pill pill-${payload.status}`;
    pill.textContent = HEALTH_LABELS[payload.status] || "Santé inconnue";
  } catch (_error) {
    pill.className = "pill pill-down";
    pill.textContent = "Santé indisponible";
  }
}

function bindGlobalSearch() {
  const form = document.getElementById("global-search-form");
  const input = document.getElementById("global-search-input");
  if (!form || !input) return;
  const currentQuery = new URLSearchParams(location.search).get("q");
  if (currentQuery) input.value = currentQuery;
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const query = input.value.trim();
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    location.href = `/search${params.toString() ? `?${params.toString()}` : ""}`;
  });
}

export async function bootPage(render, { route, title }) {
  const config = await getConfig();
  document.body.dataset.kibanaUrl = config.kibana_url;
  document.body.dataset.kibanaDashboardUrl = config.kibana_dashboard_url;
  document.body.dataset.maxUploadMb = String(config.max_upload_mb);
  document.body.dataset.allowedExtensions = config.allowed_extensions;

  const user = await restoreSession();
  if (!user) {
    location.replace(`/login?next=${encodeURIComponent(location.pathname)}`);
    return;
  }
  if (!canAccess(route)) {
    location.replace("/dashboard");
    return;
  }

  const tab = currentTab();
  const app = document.getElementById("app");
  app.innerHTML = shellMarkup(route, tab);
  app.hidden = false;
  setActiveNav(route);
  updateUser(user);
  bindGlobalSearch();
  const kibanaLink = document.querySelector("[data-kibana-external]");
  if (kibanaLink) kibanaLink.href = config.kibana_url;
  if (title) document.getElementById("page-title").textContent = title;

  document.getElementById("logout-button").addEventListener("click", async () => {
    await logout();
    location.replace("/login");
  });

  try {
    await render(document.getElementById("page-content"), { user, tab, config });
  } catch (error) {
    document.getElementById("page-content").replaceChildren(alertBox(error.message));
  }
  updateHealth();
}