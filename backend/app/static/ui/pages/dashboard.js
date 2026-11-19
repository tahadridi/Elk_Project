import { api } from "../api.js";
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
  setButtonBusy,
  statCard,
  statusBadge,
  table,
  toast,
} from "../ui.js";

const HEALTH_LABELS = {
  healthy: "Système sain",
  degraded: "Système dégradé",
  down: "Système indisponible",
};

export async function renderDashboard(container, { user }) {
  let chart = null;
  let refreshTimer = null;

  const autoRefresh = node("input", {
    id: "dashboard-auto-refresh",
    attrs: { type: "checkbox" },
  });
  const refreshButton = node("button", {
    id: "dashboard-refresh",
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
                node("p", { className: "eyebrow", text: "Vue d'ensemble" }),
                node("h2", { text: `Bonjour ${user.username}` }),
                node("p", {
                  className: "muted",
                  text: "Volumes, évolution des journaux et derniers événements indexés.",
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
        node("div", { id: "dashboard-content" }),
      ],
    }),
  );

  const content = container.querySelector("#dashboard-content");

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

  async function load(showSpinner = true) {
    setButtonBusy(refreshButton, true, "Actualisation…");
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
    const series = timeseriesResult.status === "fulfilled" ? timeseriesResult.value.series : [];
    const health = healthResult.status === "fulfilled" ? healthResult.value : null;
    const files = filesResult.status === "fulfilled" ? filesResult.value.items : [];
    const logs = logsResult.status === "fulfilled" ? logsResult.value.items : [];
    const events = eventsResult.status === "fulfilled" && eventsResult.value
      ? eventsResult.value.items
      : [];

    updateHealthPill(health);

    const blocks = [];

    for (const [result, label] of [
      [statsResult, "statistiques"],
      [timeseriesResult, "évolution des journaux"],
      [healthResult, "contrôle de santé"],
    ]) {
      if (result.status === "rejected") {
        blocks.push(alertBox(`${label} indisponible : ${result.reason.message}`, "warning"));
      }
    }

    blocks.push(
      node("div", {
        className: "row g-3",
        children: [
          kpiColumn(statCard("Journaux indexés", formatNumber(stats?.total_logs), "Total Elasticsearch", "blue")),
          kpiColumn(statCard("Logs du jour", formatNumber(stats?.logs_today), "Depuis minuit", "green")),
          kpiColumn(statCard("Logs en erreur", formatNumber(stats?.error_logs), "ERROR + CRITICAL", "red")),
          kpiColumn(statCard("Fichiers uploadés", formatNumber(stats?.uploaded_files), "Suivi MongoDB", "purple")),
          kpiColumn(statCard("Erreurs de parsing", formatNumber(stats?.parse_errors), "Lignes rejetées", "yellow")),
        ],
      }),
    );

    blocks.push(
      node("div", {
        className: "row g-3",
        children: [
          node("div", {
            className: "col-xl-8 col-12",
            children: card({
              title: "Évolution des logs",
              subtitle: "30 derniers jours · total et erreurs",
              body: node("div", {
                className: "chart-wrapper",
                children: [node("canvas", { id: "logs-chart", attrs: { role: "img", "aria-label": "Graphique d'évolution des logs" } })],
              }),
            }),
          }),
          node("div", {
            className: "col-xl-4 col-12",
            children: node("div", {
              className: "stack",
              children: [healthCard(health), quickActionsCard(user)],
            }),
          }),
        ],
      }),
    );

    blocks.push(
      node("div", {
        className: "row g-3",
        children: [
          node("div", {
            className: "col-xl-7 col-12",
            children: card({
              title: "Derniers logs",
              subtitle: "Événements les plus récents indexés",
              actions: node("a", { className: "btn btn-sm", text: "Rechercher", attrs: { href: "#/search" } }),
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
          }),
          node("div", {
            className: "col-xl-5 col-12",
            children: card({
              title: "Derniers imports",
              subtitle: "Fichiers envoyés vers la chaîne d'ingestion",
              actions: node("a", {
                className: "btn btn-sm",
                text: "Tout voir",
                attrs: { href: user.role === "user" ? "#/search" : "#/upload" },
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
          }),
        ],
      }),
    );

    if (user.role === "admin") {
      blocks.push(
        card({
          title: "Derniers événements de sécurité",
          subtitle: "Authentification et administration",
          actions: node("a", { className: "btn btn-sm", text: "Tout voir", attrs: { href: "#/admin/security" } }),
          body: table(
            ["Événement", "Utilisateur", "IP", "Pays", "Date"],
            events,
            (event) => [
              node("span", { className: "badge neutral", text: event.event_type || "—" }),
              event.username || "—",
              node("span", { className: "cell-mono", text: event.ip || "—" }),
              event.country || "—",
              formatDate(event.created_at),
            ],
            { empty: emptyState("Aucun événement", "Aucune activité de sécurité enregistrée.") },
          ),
        }),
      );
    }

    content.replaceChildren(...blocks);
    renderChart(series);
    setButtonBusy(refreshButton, false);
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
    const formatter = new Intl.DateTimeFormat("fr-FR", { day: "2-digit", month: "short" });
    const labels = series.map((point) => {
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
            data: series.map((point) => point.total),
            borderColor: "#4f8cff",
            backgroundColor: "rgba(79, 140, 255, 0.16)",
            fill: true,
            tension: 0.3,
            pointRadius: 2,
          },
          {
            label: "Erreurs",
            data: series.map((point) => point.errors),
            borderColor: "#ff6b6b",
            backgroundColor: "rgba(255, 107, 107, 0.12)",
            fill: true,
            tension: 0.3,
            pointRadius: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        scales: {
          x: { grid: { display: false } },
          y: { beginAtZero: true, ticks: { precision: 0 } },
        },
        plugins: {
          legend: { labels: { color: "#d7e3ff" } },
          tooltip: { mode: "index", intersect: false },
        },
      },
    });
  }

  autoRefresh.addEventListener("change", updateAutoRefresh);
  refreshButton.addEventListener("click", () => {
    load().catch((error) => {
      toast(error.message, "error");
      setButtonBusy(refreshButton, false);
    });
  });

  await load().catch((error) => {
    content.replaceChildren(alertBox(error.message));
    setButtonBusy(refreshButton, false);
  });

  return () => {
    stopAutoRefresh();
    if (chart) {
      chart.destroy();
      chart = null;
    }
  };
}

function kpiColumn(content) {
  return node("div", { className: "col-xl-2 col-md-4 col-6", children: [content] });
}

function healthCard(health) {
  const status = health?.status || "down";
  const checks = health?.checks || {};
  const checkNodes = Object.entries(checks).map(([name, check]) =>
    node("div", {
      className: "health-item",
      children: [
        node("span", { className: "health-name", text: name }),
        node("span", { className: "health-meta", text: `${check.latency_ms ?? "—"} ms` }),
        statusBadge(check.status),
      ],
    }),
  );

  return card({
    title: "Santé de la plateforme",
    subtitle: "Disponibilité des services critiques",
    actions: statusBadge(status),
    body: node("div", {
      className: "health-card",
      children: [
        node("p", { className: "muted", text: HEALTH_LABELS[status] || "État inconnu" }),
        checkNodes.length
          ? node("div", { className: "health-list", children: checkNodes })
          : emptyState("Aucun contrôle", "Le service de santé n'a pas renvoyé de détails."),
      ],
    }),
  });
}

function quickActionsCard(user) {
  const actions = [
    node("a", { className: "btn btn-primary", text: "Vue sécurité", attrs: { href: "#/security" } }),
    node("a", { className: "btn", text: "Rechercher", attrs: { href: "#/search" } }),
    node("a", { className: "btn", text: "Historique", attrs: { href: "#/history" } }),
  ];

  if (user.role === "admin" || user.role === "analyst") {
    actions.push(node("a", { className: "btn", text: "Importer", attrs: { href: "#/upload" } }));
  }

  actions.push(node("a", { className: "btn", text: "Kibana", attrs: { href: "#/kibana" } }));

  return card({
    title: "Actions rapides",
    subtitle: "Accès direct aux outils",
    body: node("div", { className: "form-actions", children: actions }),
  });
}

function updateHealthPill(health) {
  const pill = document.getElementById("health-pill");
  if (!pill) {
    return;
  }
  const status = health?.status || "down";
  pill.className = `pill pill-${status}`;
  pill.textContent = HEALTH_LABELS[status] || "Santé inconnue";
}
