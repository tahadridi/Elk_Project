import { bootPage } from "../../shared/shell.js";
import { api } from "../../shared/api.js";
import {
  alertBox,
  card,
  emptyState,
  flash,
  formatBytes,
  formatDate,
  formatNumber,
  levelBadge,
  loading,
  node,
  statusBadge,
  table,
  toast,
} from "../../shared/ui.js";

const HEALTH_LABELS = {
  healthy: "En ligne",
  degraded: "Dégradé",
  down: "Hors ligne",
};

const SERVICE_LABELS = {
  elasticsearch: "ElasticSearch",
  logstash: "Logstash",
  mongodb: "MongoDB",
  redis: "Redis",
};

const PERIODS = [
  { value: "30", label: "30 derniers jours" },
  { value: "14", label: "14 derniers jours" },
  { value: "7", label: "7 derniers jours" },
];

const QUICK_RANGES = [
  { id: "1h", label: "1h", points: 4 },
  { id: "24h", label: "24h", points: 8 },
  { id: "7j", label: "7j", points: 7 },
  { id: "30j", label: "30j", points: 30 },
];

const ICONS = {
  logs:
    '<svg viewBox="0 0 24 24" focusable="false"><path d="M12 3 4 7v6c0 5 3.4 7.8 8 9 4.6-1.2 8-4 8-9V7l-8-4Z"/><path d="m9 12 2 2 4-4"/></svg>',
  today:
    '<svg viewBox="0 0 24 24" focusable="false"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6"/><path d="M8 13h8"/><path d="M8 17h5"/></svg>',
  errors:
    '<svg viewBox="0 0 24 24" focusable="false"><path d="M10.3 3.8 2.5 18a2 2 0 0 0 1.8 3h15.4a2 2 0 0 0 1.8-3L13.7 3.8a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
  files:
    '<svg viewBox="0 0 24 24" focusable="false"><ellipse cx="12" cy="5" rx="7" ry="3"/><path d="M5 5v6c0 1.7 3.1 3 7 3s7-1.3 7-3V5"/><path d="M5 11v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/></svg>',
  parsing:
    '<svg viewBox="0 0 24 24" focusable="false"><ellipse cx="12" cy="5" rx="7" ry="3"/><path d="M5 5v6c0 1.7 3.1 3 7 3s7-1.3 7-3V5"/><path d="M5 11v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6"/></svg>',
  refresh:
    '<svg viewBox="0 0 24 24" focusable="false"><path d="M20 6v5h-5"/><path d="M4 18v-5h5"/><path d="M18.4 9A7 7 0 0 0 6.1 6.1L4 11"/><path d="M5.6 15A7 7 0 0 0 17.9 17.9L20 13"/></svg>',
  search:
    '<svg viewBox="0 0 24 24" focusable="false"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
  upload:
    '<svg viewBox="0 0 24 24" focusable="false"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>',
  kibana:
    '<svg viewBox="0 0 24 24" focusable="false"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18"/><path d="M9 21V9"/><path d="m13 16 2-3 2 1 3-4"/></svg>',
  settings:
    '<svg viewBox="0 0 24 24" focusable="false"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-1.6v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z"/></svg>',
  checkCircle:
    '<svg viewBox="0 0 24 24" focusable="false"><circle cx="12" cy="12" r="9"/><path d="m9 12 2 2 4-4"/></svg>',
  warnCircle:
    '<svg viewBox="0 0 24 24" focusable="false"><circle cx="12" cy="12" r="9"/><path d="M12 8v4"/><path d="M12 16h.01"/></svg>',
};

export async function renderDashboard(container, { user }) {
  let chart = null;
  let healthChart = null;
  let bannerSparkChart = null;
  let sparkCharts = [];
  let refreshTimer = null;
  let currentSeries = [];
  let activeQuickRange = "24h";

  const topbarActions = document.getElementById("topbar-page-actions");
  const autoRefresh = node("input", {
    id: "dashboard-auto-refresh",
    attrs: { type: "checkbox", "aria-label": "Rafraîchissement automatique" },
  });
  const periodSelect = node("select", {
    id: "dashboard-period",
    className: "dashboard-period",
    attrs: { "aria-label": "Période du graphique" },
    children: PERIODS.map((period) =>
      node("option", { text: period.label, attrs: { value: period.value } }),
    ),
  });
  const refreshButton = node("button", {
    id: "dashboard-refresh",
    className: "btn btn-primary btn-sm dashboard-refresh",
    attrs: { type: "button", "aria-label": "Actualiser le tableau de bord", title: "Actualiser le tableau de bord" },
    children: [iconMarkup("refresh", "button-icon"), node("span", { text: "Actualiser" })],
  });
  const controls = node("div", {
    className: "dashboard-controls",
    children: [
      periodSelect,
      node("label", {
        className: "auto-refresh-label",
        children: [autoRefresh, node("span", { text: "Auto 60 s" })],
      }),
      refreshButton,
    ],
  });

  if (topbarActions) {
    topbarActions.replaceChildren(controls);
  }

  container.replaceChildren(
    node("div", {
      className: "dashboard-content",
      children: [node("div", { id: "dashboard-content" })],
    }),
  );

  const content = container.querySelector("#dashboard-content");

  function destroyCharts() {
    if (chart) {
      chart.destroy();
      chart = null;
    }
    if (healthChart) {
      healthChart.destroy();
      healthChart = null;
    }
    if (bannerSparkChart) {
      bannerSparkChart.destroy();
      bannerSparkChart = null;
    }
    for (const sc of sparkCharts) {
      sc.destroy();
    }
    sparkCharts = [];
  }

  function stopAutoRefresh() {
    if (refreshTimer) {
      window.clearInterval(refreshTimer);
      refreshTimer = null;
    }
  }

  function updateAutoRefresh() {
    stopAutoRefresh();
    if (autoRefresh.checked) {
      refreshTimer = window.setInterval(() => load(false), 60000);
      flash("Rafraîchissement automatique activé.", "info");
    }
  }

  function setRefreshBusy(busy) {
    const label = refreshButton.querySelector("span");
    refreshButton.disabled = busy;
    refreshButton.classList.toggle("is-busy", busy);
    if (label) label.textContent = busy ? "Actualisation…" : "Actualiser";
  }

  async function load(showSpinner = true) {
    setRefreshBusy(true);
    if (showSpinner) {
      content.replaceChildren(loading("Chargement du tableau de bord…"));
    }

    const [statsResult, timeseriesResult, healthResult, filesResult, logsResult, eventsResult] =
      await Promise.allSettled([
        api.get("/stats"),
        api.get("/stats/timeseries"),
        api.health(),
        api.get("/files?per_page=5"),
        api.get("/logs?per_page=8&sort=date&order=desc"),
        user.role === "admin" ? api.get("/admin/security-events?per_page=5") : Promise.resolve(null),
      ]);

    if (!content.isConnected) {
      return;
    }

    const stats = statsResult.status === "fulfilled" ? statsResult.value.stats : null;
    const series = timeseriesResult.status === "fulfilled" && Array.isArray(timeseriesResult.value?.series)
      ? timeseriesResult.value.series
      : [];
    const health = healthResult.status === "fulfilled" ? healthResult.value : null;
    const files = filesResult.status === "fulfilled" ? filesResult.value.items : [];
    const logs = logsResult.status === "fulfilled" ? logsResult.value.items : [];
    const events = eventsResult.status === "fulfilled" && eventsResult.value
      ? eventsResult.value.items
      : [];

    currentSeries = series;
    updateHealthPill(health);

    const blocks = [];

    for (const [result, label] of [
      [statsResult, "statistiques"],
      [timeseriesResult, "évolution des journaux"],
      [healthResult, "contrôle de santé"],
      [filesResult, "derniers imports"],
      [logsResult, "journaux récents"],
      [eventsResult, "événements de sécurité"],
    ]) {
      if (result.status === "rejected") {
        blocks.push(alertBox(`${label} indisponible : ${result.reason.message}`, "warning"));
      }
    }

    const liveTotalSpark = series.length > 1
      ? series.slice(-8).map((p) => Number(p.total) || 0)
      : null;
    const liveErrorSpark = series.length > 1
      ? series.slice(-8).map((p) => Number(p.errors) || 0)
      : null;

    blocks.push(
      node("div", {
        className: "dashboard-kpis",
        children: [
          kpiCard("Journaux indexés", formatNumber(stats?.total_logs), "Total indexé", "blue", "logs", liveTotalSpark),
          kpiCard("Logs du jour", formatNumber(stats?.logs_today), "Depuis minuit", "green", "today", null),
          kpiCard("Logs en erreur", formatNumber(stats?.error_logs), "ERROR + CRITICAL", "red", "errors", liveErrorSpark),
          kpiCard("Fichiers uploadés", formatNumber(stats?.uploaded_files), "Suivi MongoDB", "purple", "files", null),
          kpiCard("Erreurs de parsing", formatNumber(stats?.parse_errors), "Lignes rejetées", "amber", "parsing", null),
        ],
      }),
    );

    const rangePills = node("div", {
      className: "range-pills",
      attrs: { role: "group", "aria-label": "Plage rapide" },
      children: QUICK_RANGES.map((qr) =>
        node("button", {
          className: `range-pill${activeQuickRange === qr.id ? " is-active" : ""}`,
          text: qr.label,
          attrs: { type: "button", "data-range": qr.id },
          on: {
            click: () => {
              activeQuickRange = qr.id;
              for (const btn of content.querySelectorAll(".range-pill")) {
                btn.classList.toggle("is-active", btn.dataset.range === qr.id);
              }
              renderChart(currentSeries);
            },
          },
        }),
      ),
    });

    blocks.push(
      node("div", {
        className: "dashboard-main-grid",
        children: [
          card({
            className: "dashboard-panel evolution-card",
            title: "Évolution des logs",
            subtitle: "Activité des journaux et erreurs sur la période sélectionnée",
            actions: node("div", {
              className: "evolution-actions",
              children: [rangePills, node("span", { id: "chart-period-label", className: "panel-chip" })],
            }),
            body: node("div", {
              className: "chart-wrapper dashboard-chart",
              children: [node("canvas", {
                id: "logs-chart",
                attrs: { role: "img", "aria-label": "Graphique d'évolution des logs" },
              })],
            }),
          }),
          node("div", {
            className: "dashboard-side",
            children: [healthCard(health, series), quickActionsCard(user)],
          }),
        ],
      }),
    );

    const lowerPanels = [
      card({
        className: "dashboard-panel",
        title: "Derniers logs",
        subtitle: "Événements les plus récents indexés",
        actions: node("a", { className: "btn btn-sm", text: "Voir tout →", attrs: { href: "/search" } }),
        body: table(
          ["Date", "Niveau", "Service", "Message"],
          logs,
          (item) => [
            formatDate(item.timestamp),
            levelBadge(item.level),
            item.service || "—",
            node("span", {
              className: "cell-message",
              text: item.message || "—",
              attrs: { title: item.message || "" },
            }),
          ],
          { empty: emptyState("Aucun log", "Les journaux indexés apparaîtront ici.") },
        ),
      }),
      card({
        className: "dashboard-panel",
        title: "Derniers imports",
        subtitle: "Fichiers envoyés vers la chaîne d'ingestion",
        actions: node("a", {
          className: "btn btn-sm",
          text: "Voir tout →",
          attrs: { href: user.role === "user" ? "/search" : "/upload" },
        }),
        body: table(
          ["Fichier", "Statut", "Journaux", "Taille"],
          files,
          (file) => [
            node("span", { className: "cell-strong", text: file.original_name || "—" }),
            statusBadge(file.status),
            formatNumber(file.log_count),
            formatBytes(file.size),
          ],
          { empty: emptyState("Aucun import", "Les fichiers importés apparaîtront ici.") },
        ),
      }),
    ];

    if (user.role === "admin") {
      lowerPanels.unshift(
        card({
          className: "dashboard-panel security-events-panel",
          title: "Derniers événements de sécurité",
          subtitle: "Authentification et contrôle d'accès",
          actions: node("a", { className: "btn btn-sm", text: "Voir tout →", attrs: { href: "/admin/security" } }),
          body: table(
            ["Événement", "Utilisateur", "IP", "Pays", "Date"],
            events,
            (event) => [
              securityEventCell(event.event_type),
              node("span", { className: "cell-strong", text: event.username || "—" }),
              node("span", { className: "cell-mono", text: event.ip || "—" }),
              countryCell(event.country),
              formatDate(event.created_at),
            ],
            { empty: emptyState("Aucun événement", "Aucune activité de sécurité enregistrée.") },
          ),
        }),
      );
    }

    blocks.push(
      node("div", {
        className: "dashboard-lower-grid",
        children: lowerPanels,
      }),
    );

    destroyCharts();
    content.replaceChildren(...blocks);
    updatePeriodLabel();
    renderChart(currentSeries);
    renderHealthChart(health, currentSeries);
    renderSparklines(content);
    setRefreshBusy(false);

    if (!showSpinner) {
      flash("Tableau de bord actualisé.", "success", 2500);
    }
  }

  function renderChart(series) {
    const canvas = content.querySelector("#logs-chart");
    if (!canvas?.isConnected || !window.Chart) {
      if (chart) {
        chart.destroy();
        chart = null;
      }
      return;
    }
    if (chart) {
      chart.destroy();
    }

    const periodLimit = Number(periodSelect.value) || 30;
    const quickCfg = QUICK_RANGES.find((r) => r.id === activeQuickRange);
    const limit = quickCfg ? Math.min(series.length, quickCfg.points) : Math.min(series.length, periodLimit);
    const visible = series.slice(-limit);

    const formatter = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short" });
    const numberFormatter = new Intl.NumberFormat("fr-FR");
    const compactFormatter = new Intl.NumberFormat("fr-FR", {
      notation: "compact",
      maximumFractionDigits: 1,
    });

    const labels = visible.map((point) => {
      const date = new Date(point.date);
      return Number.isNaN(date.getTime()) ? String(point.date || "") : formatter.format(date);
    });

    chart = new window.Chart(canvas, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Journaux",
            data: visible.map((point) => Number(point.total) || 0),
            borderColor: "#2563eb",
            backgroundColor: "rgba(37, 99, 235, 0.14)",
            fill: true,
            tension: 0.42,
            pointRadius: 0,
            pointHoverRadius: 5,
            pointHoverBackgroundColor: "#2563eb",
            borderWidth: 2.2,
          },
          {
            label: "Erreurs",
            data: visible.map((point) => Number(point.errors) || 0),
            borderColor: "#ef4444",
            backgroundColor: "rgba(239, 68, 68, 0.12)",
            fill: true,
            tension: 0.42,
            pointRadius: 0,
            pointHoverRadius: 5,
            pointHoverBackgroundColor: "#ef4444",
            borderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 240 },
        interaction: { mode: "index", intersect: false },
        scales: {
          x: {
            border: { display: false },
            grid: { display: false },
            ticks: {
              color: "#94a3b8",
              font: { family: "Inter, ui-sans-serif, system-ui, sans-serif", size: 11 },
              maxRotation: 0,
              autoSkipPadding: 14,
            },
          },
          y: {
            beginAtZero: true,
            border: { display: false },
            grid: { color: "#eef2f7" },
            ticks: {
              precision: 0,
              color: "#94a3b8",
              font: { family: "Inter, ui-sans-serif, system-ui, sans-serif", size: 11 },
              callback: (value) => compactFormatter.format(value),
            },
          },
        },
        plugins: {
          legend: {
            align: "start",
            labels: {
              boxHeight: 8,
              boxWidth: 8,
              color: "#475569",
              font: { family: "Inter, ui-sans-serif, system-ui, sans-serif", size: 11, weight: "600" },
              padding: 16,
              usePointStyle: true,
              pointStyle: "circle",
            },
          },
          tooltip: {
            backgroundColor: "#0f172a",
            bodyColor: "#e2e8f0",
            bodyFont: { family: "Inter, ui-sans-serif, system-ui, sans-serif", size: 11 },
            callbacks: {
              label: (context) => `${context.dataset.label} : ${numberFormatter.format(context.parsed.y || 0)}`,
            },
            cornerRadius: 10,
            displayColors: true,
            padding: 11,
            titleColor: "#fff",
            titleFont: { family: "Inter, ui-sans-serif, system-ui, sans-serif", size: 11, weight: "600" },
          },
        },
      },
    });
  }

  function renderHealthChart(health, series) {
    const canvas = content.querySelector("#health-pie-chart");
    if (!canvas?.isConnected || !window.Chart) {
      if (healthChart) {
        healthChart.destroy();
        healthChart = null;
      }
      return;
    }
    if (healthChart) {
      healthChart.destroy();
    }

    const checks = Object.values(health?.checks || {});
    let upCount = 0;
    let degradedCount = 0;
    let downCount = 0;

    for (const check of checks) {
      const st = String(check?.status || "down").toLowerCase();
      if (st === "up" || st === "healthy") {
        upCount += 1;
      } else if (st === "degraded") {
        degradedCount += 1;
      } else {
        downCount += 1;
      }
    }

    const total = checks.length;
    const healthyRatio = total > 0 ? Math.round((upCount / total) * 1000) / 10 : 0;
    const issueRatio = total > 0 ? Math.max(0, Math.round((100 - healthyRatio) * 10) / 10) : 100;

    healthChart = new window.Chart(canvas, {
      type: "doughnut",
      data: {
        labels: ["Actifs", "Hors ligne / Dégradés"],
        datasets: [
          {
            data: total > 0 ? [healthyRatio, issueRatio] : [0, 100],
            backgroundColor: ["#16a34a", "#e2e8f0"],
            hoverBackgroundColor: ["#15803d", "#cbd5e1"],
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "78%",
        animation: { duration: 280 },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: "#0f172a",
            cornerRadius: 8,
            padding: 8,
            callbacks: {
              label: (ctx) => ` ${ctx.label} : ${ctx.parsed}%`,
            },
          },
        },
      },
    });

    const bannerCanvas = content.querySelector("#health-banner-spark");
    if (bannerCanvas?.isConnected && Array.isArray(series) && series.length > 1) {
      if (bannerSparkChart) {
        bannerSparkChart.destroy();
      }
      const liveTotals = series.slice(-7).map((p) => Number(p.total) || 0);
      const isOk = downCount === 0 && degradedCount === 0 && total > 0;
      const strokeColor = isOk ? "#16a34a" : "#d97706";
      const fillColor = isOk ? "rgba(22, 163, 74, 0.14)" : "rgba(217, 119, 6, 0.14)";
      bannerSparkChart = new window.Chart(bannerCanvas, {
        type: "line",
        data: {
          labels: liveTotals.map((_, idx) => String(idx + 1)),
          datasets: [
            {
              data: liveTotals,
              borderColor: strokeColor,
              backgroundColor: fillColor,
              fill: true,
              tension: 0.4,
              pointRadius: 0,
              borderWidth: 1.8,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: { legend: { display: false }, tooltip: { enabled: false } },
          scales: {
            x: { display: false },
            y: { display: false },
          },
        },
      });
    }
  }

  function renderSparklines(rootEl) {
    if (!window.Chart) return;
    const canvases = rootEl.querySelectorAll("canvas.kpi-spark");
    for (const cvs of canvases) {
      const tone = cvs.dataset.tone || "blue";
      let raw = null;
      try {
        raw = JSON.parse(cvs.dataset.values || "null");
      } catch {
        raw = null;
      }
      if (!Array.isArray(raw) || raw.length < 2) continue;

      const palette = {
        blue: { stroke: "#2563eb", fill: "rgba(37, 99, 235, 0.14)" },
        green: { stroke: "#16a34a", fill: "rgba(22, 163, 74, 0.14)" },
        red: { stroke: "#ef4444", fill: "rgba(239, 68, 68, 0.14)" },
        purple: { stroke: "#7c3aed", fill: "rgba(124, 58, 237, 0.14)" },
        amber: { stroke: "#d97706", fill: "rgba(217, 119, 6, 0.14)" },
      };
      const colors = palette[tone] || palette.blue;
      const sc = new window.Chart(cvs, {
        type: "line",
        data: {
          labels: raw.map((_, idx) => String(idx + 1)),
          datasets: [
            {
              data: raw,
              borderColor: colors.stroke,
              backgroundColor: colors.fill,
              fill: true,
              tension: 0.42,
              pointRadius: 0,
              borderWidth: 1.8,
            },
          ],
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: false,
          plugins: { legend: { display: false }, tooltip: { enabled: false } },
          scales: {
            x: { display: false },
            y: { display: false },
          },
        },
      });
      sparkCharts.push(sc);
    }
  }

  function updatePeriodLabel() {
    const label = content.querySelector("#chart-period-label");
    const selected = periodSelect.options[periodSelect.selectedIndex];
    if (label) label.textContent = selected?.textContent || "";
  }

  function onPeriodChange() {
    activeQuickRange = null;
    for (const btn of content.querySelectorAll(".range-pill")) {
      btn.classList.remove("is-active");
    }
    updatePeriodLabel();
    renderChart(currentSeries);
  }

  autoRefresh.addEventListener("change", updateAutoRefresh);
  periodSelect.addEventListener("change", onPeriodChange);
  refreshButton.addEventListener("click", () => {
    load().catch((error) => {
      toast(error.message, "error");
      setRefreshBusy(false);
    });
  });

  await load().catch((error) => {
    content.replaceChildren(alertBox(error.message));
    setRefreshBusy(false);
  });

  return () => {
    stopAutoRefresh();
    periodSelect.removeEventListener("change", onPeriodChange);
    destroyCharts();
    if (topbarActions?.contains(controls)) {
      topbarActions.replaceChildren();
    }
  };
}

function iconMarkup(name, className = "stat-icon") {
  const span = node("span", { className, attrs: { "aria-hidden": "true" } });
  span.innerHTML = ICONS[name] || "";
  return span;
}

function kpiCard(label, value, hint, tone, iconName, sparkValues) {
  const hasSpark = Array.isArray(sparkValues) && sparkValues.length >= 2;
  return node("article", {
    className: `stat-card ${tone}`,
    children: [
      node("div", {
        className: "stat-card-top",
        children: [
          iconMarkup(iconName),
          node("span", { className: "stat-label", text: label }),
        ],
      }),
      node("p", { className: "stat-value", text: value }),
      node("div", {
        className: "stat-card-bottom",
        children: [
          node("span", { className: "stat-hint", text: hint }),
          hasSpark
            ? node("div", {
                className: "kpi-spark-wrap",
                children: [
                  node("canvas", {
                    className: "kpi-spark",
                    dataset: { tone, values: JSON.stringify(sparkValues) },
                    attrs: { "aria-hidden": "true" },
                  }),
                ],
              })
            : null,
        ],
      }),
    ],
  });
}

function healthCard(health, series) {
  const status = health?.status || "down";
  const checks = health?.checks || {};
  const entries = Object.entries(checks);
  const upCount = entries.filter(([, c]) => ["up", "healthy"].includes(String(c.status || "").toLowerCase())).length;
  const issueCount = entries.length - upCount;
  const availability = entries.length > 0 ? Math.round((upCount / entries.length) * 1000) / 10 : 0;
  const hasSeriesSpark = Array.isArray(series) && series.length > 1;

  const serviceRows = entries.map(([name, check]) => {
    const checkStatus = String(check.status || "down").toLowerCase();
    const latency = check.latency_ms;
    const metricText = latency !== undefined && latency !== null && Number.isFinite(Number(latency))
      ? `${Math.round(Number(latency))} ms`
      : "—";
    return node("div", {
      className: "health-service-row",
      attrs: { title: check.error || "" },
      children: [
        node("span", { className: `health-dot ${checkStatus}` }),
        node("span", { className: "health-service-name", text: SERVICE_LABELS[name] || name }),
        node("span", { className: "health-service-metric", text: metricText }),
      ],
    });
  });

  const isHealthy = issueCount === 0 && entries.length > 0;

  return card({
    className: "dashboard-panel health-panel",
    title: "Santé de la plateforme",
    subtitle: "Disponibilité des services critiques",
    actions: node("span", {
      className: `health-live-badge ${isHealthy ? "is-ok" : "is-warn"}`,
      text: HEALTH_LABELS[status] || "État inconnu",
    }),
    body: node("div", {
      className: "health-card",
      children: [
        node("div", {
          className: "health-overview-row",
          children: [
            node("div", {
              className: "health-pie-wrap",
              children: [
                node("canvas", {
                  id: "health-pie-chart",
                  attrs: { role: "img", "aria-label": "Graphique de disponibilité de la plateforme" },
                }),
                node("div", {
                  className: "health-pie-center",
                  children: [
                    node("strong", { text: `${availability}%` }),
                    node("span", { text: "Disponibilité" }),
                  ],
                }),
              ],
            }),
            serviceRows.length
              ? node("div", { className: "health-services-col", children: serviceRows })
              : emptyState("Aucun contrôle", "Aucun détail reçu."),
          ],
        }),
        entries.length
          ? node("div", {
              className: `health-status-banner ${isHealthy ? "is-ok" : "is-warn"}`,
              children: [
                iconMarkup(isHealthy ? "checkCircle" : "warnCircle", "health-banner-icon"),
                node("div", {
                  className: "health-banner-copy",
                  children: [
                    node("strong", {
                      text: isHealthy
                        ? "Aucune anomalie détectée"
                        : `${issueCount} service${issueCount > 1 ? "s" : ""} nécessite une attention`,
                    }),
                    node("span", {
                      text: `${upCount}/${entries.length} services actifs`,
                    }),
                  ],
                }),
                hasSeriesSpark
                  ? node("div", {
                      className: "health-banner-spark",
                      children: [node("canvas", { id: "health-banner-spark", attrs: { "aria-hidden": "true" } })],
                    })
                  : null,
              ],
            })
          : null,
      ],
    }),
  });
}

function quickActionsCard(user) {
  const actions = [
    {
      href: "/search",
      icon: "search",
      tone: "blue",
      title: "Voir les logs",
      description: "Explorer les événements",
    },
    user.role === "admin" || user.role === "analyst"
      ? {
          href: "/upload",
          icon: "upload",
          tone: "green",
          title: "Importer des logs",
          description: "Ajouter de nouvelles données",
        }
      : {
          href: "/security",
          icon: "logs",
          tone: "green",
          title: "Vue sécurité",
          description: "Analyser la posture",
        },
    {
      href: "/kibana",
      icon: "kibana",
      tone: "purple",
      title: "Accéder à Kibana",
      description: "Analyse des données",
    },
    user.role === "admin"
      ? {
          href: "/admin/users",
          icon: "settings",
          tone: "amber",
          title: "Gérer le système",
          description: "Paramètres et administration",
        }
      : {
          href: "/history",
          icon: "settings",
          tone: "amber",
          title: "Historique",
          description: "Requêtes enregistrées",
        },
  ];

  return card({
    className: "dashboard-panel quick-actions-panel",
    title: "Actions rapides",
    body: node("div", {
      className: "quick-actions",
      children: actions.map((action) =>
        node("a", {
          className: `quick-action tone-${action.tone}`,
          attrs: { href: action.href },
          children: [
            iconMarkup(action.icon, `quick-action-icon ${action.tone}`),
            node("span", {
              className: "quick-action-copy",
              children: [
                node("strong", { text: action.title }),
                node("span", { text: action.description }),
              ],
            }),
          ],
        }),
      ),
    }),
  });
}

function securityEventCell(eventType) {
  const raw = String(eventType || "—");
  const lower = raw.toLowerCase();
  const isFail = lower.includes("failed") || lower.includes("block") || lower.includes("denied") || lower.includes("locked");
  return node("span", {
    className: `sec-event-pill ${isFail ? "is-fail" : "is-ok"}`,
    children: [
      node("span", { className: "sec-event-dot", attrs: { "aria-hidden": "true" } }),
      node("span", { text: raw }),
    ],
  });
}

function countryCell(country) {
  const label = country || "—";
  return node("span", {
    className: "country-cell",
    children: [
      node("span", { className: "country-marker", attrs: { "aria-hidden": "true" } }),
      node("span", { text: label }),
    ],
  });
}

function updateHealthPill(health) {
  const pill = document.getElementById("health-pill");
  const dot = document.getElementById("notification-dot");
  const status = health?.status || "down";
  if (pill) {
    pill.className = `pill pill-${status}`;
    pill.textContent = HEALTH_LABELS[status] || "Santé inconnue";
  }
  if (dot) {
    dot.hidden = status === "healthy";
  }
}

bootPage(renderDashboard, { route: "dashboard", title: "Tableau de bord" });