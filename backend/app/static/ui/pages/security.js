import { api } from "../api.js";
import {
  alertBox,
  card,
  emptyState,
  flash,
  formatDate,
  formatNumber,
  initDataTable,
  loading,
  node,
  setButtonBusy,
  table,
} from "../ui.js";

const SEVERITY_LABELS = {
  critical: "Critique",
  high: "Élevé",
  medium: "Moyen",
  low: "Faible",
  normal: "Normal",
};

const SEVERITY_COLORS = {
  critical: "#ff4d6d",
  high: "#ff9f1c",
  medium: "#ffd166",
  low: "#8ecae6",
  normal: "#4f8cff",
};

const SERIES_COLORS = {
  successful_auth: "#4f8cff",
  failed_auth: "#ff9f1c",
  intrusion_attempts: "#ff4d6d",
  critical_alerts: "#b5179e",
};

const WORLD_GEOJSON_URL = "/static/vendor/leaflet/world-countries.geojson";
let worldGeoJson = null;

async function loadWorldGeoJson() {
  if (worldGeoJson) {
    return worldGeoJson;
  }
  const response = await fetch(WORLD_GEOJSON_URL);
  if (!response.ok) {
    throw new Error("Fond de carte indisponible.");
  }
  worldGeoJson = await response.json();
  return worldGeoJson;
}

function severityBadge(severity) {
  const value = SEVERITY_LABELS[severity] ? severity : "low";
  return node("span", {
    className: `severity-badge severity-${value}`,
    text: SEVERITY_LABELS[value],
  });
}

function originLabel(dataset) {
  if (dataset === "app.live") {
    return "Temps réel";
  }
  return dataset ? `Import ${dataset}` : "Historique";
}

function mapLegend() {
  return node("div", {
    className: "map-legend",
    children: ["normal", "medium", "high", "critical"].map((severity) =>
      node("span", {
        className: "map-legend-item",
        children: [
          node("i", {
            className: "map-legend-dot",
            attrs: { style: `background:${SEVERITY_COLORS[severity]}` },
          }),
          node("span", { text: SEVERITY_LABELS[severity] }),
        ],
      }),
    ),
  });
}

function mapPopup(point) {
  return node("div", {
    className: "map-popup",
    children: [
      node("strong", { text: point.ip || "IP inconnue" }),
      node("span", { text: point.country || "Pays inconnu" }),
      node("span", { text: `Type : ${point.action || "—"}` }),
      node("span", { text: `Origine : ${originLabel(point.dataset)}` }),
      node("span", { text: `Tentatives : ${formatNumber(point.attempts)}` }),
      severityBadge(point.severity),
    ],
  });
}

function doughnutConfig(items, palette) {
  return {
    type: "doughnut",
    data: {
      labels: items.map((item) => item.name),
      datasets: [
        {
          data: items.map((item) => item.count),
          backgroundColor: palette,
          borderColor: "#121a2b",
          borderWidth: 2,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      cutout: "62%",
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: "#d7e3ff", boxWidth: 12, padding: 12 },
        },
      },
    },
  };
}

function horizontalConfig(items) {
  return {
    type: "bar",
    data: {
      labels: items.map((item) => item.ip),
      datasets: [
        {
          label: "Événements suspects",
          data: items.map((item) => item.failed_attempts),
          backgroundColor: "#ff9f1c",
          borderRadius: 4,
        },
      ],
    },
    options: {
      indexAxis: "y",
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      scales: {
        x: { beginAtZero: true, ticks: { color: "#a9b8d8", precision: 0 }, grid: { color: "rgba(255,255,255,.06)" } },
        y: { ticks: { color: "#d7e3ff", font: { size: 11 } }, grid: { display: false } },
      },
      plugins: {
        legend: { display: false },
        tooltip: {
          callbacks: {
            afterLabel: (context) => {
              const item = items[context.dataIndex];
              return [item.country || "Pays inconnu", `Sévérité : ${SEVERITY_LABELS[item.severity] || item.severity}`];
            },
          },
        },
      },
    },
  };
}

function timelineConfig(items) {
  return {
    type: "line",
    data: {
      labels: items.map((item) => item.date || ""),
      datasets: [
        {
          label: "Authentifications réussies",
          data: items.map((item) => item.successful_auth),
          borderColor: SERIES_COLORS.successful_auth,
          backgroundColor: "rgba(79,140,255,.14)",
          fill: true,
          tension: 0.3,
          pointRadius: 0,
        },
        {
          label: "Authentifications échouées",
          data: items.map((item) => item.failed_auth),
          borderColor: SERIES_COLORS.failed_auth,
          backgroundColor: "transparent",
          tension: 0.3,
          pointRadius: 0,
        },
        {
          label: "Tentatives d'intrusion",
          data: items.map((item) => item.intrusion_attempts),
          borderColor: SERIES_COLORS.intrusion_attempts,
          backgroundColor: "transparent",
          tension: 0.3,
          pointRadius: 0,
        },
        {
          label: "Alertes critiques",
          data: items.map((item) => item.critical_alerts),
          borderColor: SERIES_COLORS.critical_alerts,
          backgroundColor: "transparent",
          tension: 0.3,
          pointRadius: 0,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      interaction: { mode: "index", intersect: false },
      scales: {
        x: { ticks: { color: "#a9b8d8", maxTicksLimit: 10 }, grid: { display: false } },
        y: { beginAtZero: true, ticks: { color: "#a9b8d8", precision: 0 }, grid: { color: "rgba(255,255,255,.06)" } },
      },
      plugins: {
        legend: {
          position: "bottom",
          labels: { color: "#d7e3ff", boxWidth: 12, padding: 12 },
        },
      },
    },
  };
}

export async function renderSecurity(container) {
  let mapInstance = null;
  let refreshTimer = null;
  const charts = [];

  const autoRefresh = node("input", {
    id: "security-auto-refresh",
    attrs: { type: "checkbox", checked: true },
  });
  const refreshButton = node("button", {
    id: "security-refresh",
    className: "btn btn-primary btn-sm",
    text: "Actualiser",
    attrs: { type: "button" },
  });

  container.replaceChildren(
    node("div", {
      className: "stack",
      children: [
        node("div", {
          className: "page-toolbar",
          children: [
            node("div", {
              children: [
                node("p", { className: "eyebrow", text: "Analyse des menaces" }),
                node("h2", { text: "Vue de sécurité" }),
                node("p", {
                  className: "muted",
                  text: "Journaux importés et événements applicatifs en direct, sur les 30 derniers jours.",
                }),
              ],
            }),
            node("div", {
              className: "toolbar",
              children: [
                node("label", {
                  className: "auto-refresh-label",
                  children: [autoRefresh, node("span", { text: "Auto 60 s" })],
                }),
                refreshButton,
              ],
            }),
          ],
        }),
        node("div", { id: "security-content" }),
      ],
    }),
  );

  const content = container.querySelector("#security-content");

  function stopAutoRefresh() {
    if (refreshTimer) {
      window.clearInterval(refreshTimer);
      refreshTimer = null;
    }
  }

  function updateAutoRefresh() {
    stopAutoRefresh();
    if (!autoRefresh.checked) {
      return;
    }
    refreshTimer = window.setInterval(() => load(false), 60000);
  }

  async function load(showSpinner = true) {
    setButtonBusy(refreshButton, true, "Actualisation…");
    if (showSpinner) {
      content.replaceChildren(loading("Chargement de la vue sécurité…"));
    }
    try {
      const response = await api.get("/stats/security-overview");
      if (!content.isConnected) {
        return;
      }
      render(response);
      setButtonBusy(refreshButton, false);
      if (!showSpinner) {
        flash("Vue sécurité actualisée.", "success", 2500);
      }
    } catch (error) {
      if (content.isConnected) {
        content.replaceChildren(alertBox(error.message));
      }
      flash(error.message, "error");
      setButtonBusy(refreshButton, false);
    }
  }

  async function renderMap(points) {
    const element = content.querySelector("#security-map");
    if (!element || !window.L) {
      return;
    }
    if (mapInstance) {
      mapInstance.remove();
      mapInstance = null;
    }

    let countries;
    try {
      countries = await loadWorldGeoJson();
    } catch (error) {
      if (element.isConnected) {
        element.replaceChildren(alertBox(error.message));
      }
      return;
    }
    if (!element.isConnected) {
      return;
    }

    mapInstance = window.L.map(element, {
      center: [20, 0],
      zoom: 2,
      minZoom: 2,
      maxZoom: 10,
      worldCopyJump: true,
      scrollWheelZoom: false,
    });
    window.L.geoJSON(countries, {
      interactive: false,
      style: {
        color: "#2e4468",
        weight: 1,
        fillColor: "#15233a",
        fillOpacity: 1,
      },
    }).addTo(mapInstance);
    window.L.control
      .attribution({ prefix: false })
      .addAttribution('Fond de carte : <a href="https://www.naturalearthdata.com/">Natural Earth</a> · domaine public')
      .addTo(mapInstance);

    const bounds = [];
    for (const point of points) {
      const color = SEVERITY_COLORS[point.severity] || SEVERITY_COLORS.normal;
      const radius = Math.min(26, Math.max(7, 6 + Math.sqrt(Math.max(point.attempts, 1)) * 2.2));
      const marker = window.L.circleMarker([point.lat, point.lon], {
        radius,
        color,
        weight: 2,
        fillColor: color,
        fillOpacity: 0.62,
      })
        .bindPopup(mapPopup(point))
        .addTo(mapInstance);
      marker.bindTooltip(point.country || point.ip, { direction: "top" });
      bounds.push([point.lat, point.lon]);
    }
    if (bounds.length) {
      mapInstance.fitBounds(bounds, { padding: [24, 24], maxZoom: 5 });
    }
    window.setTimeout(() => mapInstance?.invalidateSize(), 0);
  }

  function renderCharts(data) {
    while (charts.length) {
      charts.pop().destroy();
    }
    const entityCanvas = content.querySelector("#security-entities-chart");
    const classificationCanvas = content.querySelector("#security-classification-chart");
    const ipsCanvas = content.querySelector("#security-ips-chart");
    const timelineCanvas = content.querySelector("#security-timeline-chart");

    if (entityCanvas && window.Chart) {
      charts.push(
        new window.Chart(
          entityCanvas,
          doughnutConfig(data.entities, ["#4f8cff", "#9b5de5", "#00b4d8", "#ff9f1c", "#80ed99"]),
        ),
      );
    }
    if (classificationCanvas && window.Chart) {
      charts.push(
        new window.Chart(
          classificationCanvas,
          doughnutConfig(data.classification, ["#ff9f1c", "#ff4d6d", "#b5179e", "#4f8cff", "#ffd166"]),
        ),
      );
    }
    if (ipsCanvas && window.Chart) {
      charts.push(new window.Chart(ipsCanvas, horizontalConfig(data.suspicious_ips)));
    }
    if (timelineCanvas && window.Chart) {
      charts.push(new window.Chart(timelineCanvas, timelineConfig(data.timeline)));
    }
  }

  function renderAlerts(alerts) {
    const body = content.querySelector("#security-alerts-body");
    if (!body) {
      return;
    }
    if (!alerts.length) {
      body.replaceChildren(emptyState("Aucune alerte", "Aucun événement critique sur les 30 derniers jours."));
      return;
    }
    body.replaceChildren(
      table(
        ["Date", "Sévérité", "Événement", "Origine", "IP", "Pays", "Détail"],
        alerts,
        (alert) => [
          formatDate(alert.timestamp),
          severityBadge(alert.severity),
          node("span", { className: "cell-strong", text: alert.title }),
          node("span", {
            className: `origin-badge ${alert.dataset === "app.live" ? "origin-live" : "origin-import"}`,
            text: originLabel(alert.dataset),
          }),
          node("span", { className: "cell-mono", text: alert.ip || "—" }),
          alert.country || "—",
          node("span", {
            className: "cell-message",
            text: alert.message || alert.action || "—",
            attrs: { title: alert.message || "" },
          }),
        ],
        { empty: emptyState("Aucune alerte", "Aucun événement critique.") },
      ),
    );
    const tableElement = body.querySelector("table");
    if (tableElement) {
      initDataTable(tableElement, { order: [[0, "desc"]] });
    }
  }

  function render(data) {
    const alertCount = data.alerts.length;
    const countryCount = new Set(data.map.map((point) => point.country).filter(Boolean)).size;
    content.replaceChildren(
      node("div", {
        className: "row g-3 security-kpis",
        children: [
          node("div", {
            className: "col-md-3",
            children: [node("div", { className: "security-kpi", children: [node("span", { text: "Points géolocalisés" }), node("strong", { text: formatNumber(data.map.length) })] })],
          }),
          node("div", {
            className: "col-md-3",
            children: [node("div", { className: "security-kpi", children: [node("span", { text: "Pays sources" }), node("strong", { text: formatNumber(countryCount) })] })],
          }),
          node("div", {
            className: "col-md-3",
            children: [node("div", { className: "security-kpi", children: [node("span", { text: "IPs susceptibles" }), node("strong", { text: formatNumber(data.suspicious_ips.length) })] })],
          }),
          node("div", {
            className: "col-md-3",
            children: [node("div", { className: "security-kpi danger", children: [node("span", { text: "Alertes récentes" }), node("strong", { text: formatNumber(alertCount) })] })],
          }),
        ],
      }),
      card({
        title: "A. Threat Activity Map",
        subtitle: "Origines géographiques des activités · taille = nombre d'événements",
        body: node("div", {
          className: "stack",
          children: [mapLegend(), node("div", { id: "security-map", className: "security-map", attrs: { role: "img", "aria-label": "Carte mondiale des activités de sécurité" } })],
        }),
      }),
      node("div", {
        className: "row g-3",
        children: [
          node("div", {
            className: "col-xl-6",
            children: [
              card({
                title: "B. Top Impacted Entities",
                subtitle: "Ressources ciblées déduites du service",
                body: node("div", { className: "chart-wrapper compact", children: [node("canvas", { id: "security-entities-chart" })] }),
              }),
            ],
          }),
          node("div", {
            className: "col-xl-6",
            children: [
              card({
                title: "D. Attack Classification",
                subtitle: "Répartition des types d'attaques détectés",
                body: node("div", { className: "chart-wrapper compact", children: [node("canvas", { id: "security-classification-chart" })] }),
              }),
            ],
          }),
        ],
      }),
      node("div", {
        className: "row g-3",
        children: [
          node("div", {
            className: "col-xl-5",
            children: [
              card({
                title: "C. Top Suspicious IP Addresses",
                subtitle: "Top 10 des IP générant le plus d'échecs",
                body: node("div", { className: "chart-wrapper horizontal", children: [node("canvas", { id: "security-ips-chart" })] }),
              }),
            ],
          }),
          node("div", {
            className: "col-xl-7",
            children: [
              card({
                title: "E. Security Activity Timeline",
                subtitle: "30 derniers jours · rafraîchissement automatique",
                body: node("div", { className: "chart-wrapper", children: [node("canvas", { id: "security-timeline-chart" })] }),
              }),
            ],
          }),
        ],
      }),
      card({
        title: "F. Security Alerts",
        subtitle: "Derniers événements critiques, élevés et moyens",
        body: node("div", { id: "security-alerts-body" }),
      }),
    );

    renderMap(data.map).catch((error) => flash(error.message, "error"));
    renderCharts(data);
    renderAlerts(data.alerts);
  }

  autoRefresh.addEventListener("change", updateAutoRefresh);
  refreshButton.addEventListener("click", () => {
    load().catch((error) => flash(error.message, "error"));
  });

  await load();
  updateAutoRefresh();

  return () => {
    stopAutoRefresh();
    if (mapInstance) {
      mapInstance.remove();
      mapInstance = null;
    }
    while (charts.length) {
      charts.pop().destroy();
    }
  };
}
