import { bootPage } from "../../shared/shell.js";
import { api } from "../../shared/api.js";
import {
  alertBox,
  card,
  emptyState,
  flash,
  formatDate,
  formatNumber,
  initDataTable,
  jsonBlock,
  kvList,
  levelBadge,
  loading,
  node,
  openModal,
  setButtonBusy,
  table,
} from "../../shared/ui.js";

const LEVELS = ["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"];

export async function renderSearch(container) {
  const queryInput = node("input", {
    id: "search-query",
    className: "form-control",
    attrs: { type: "search", placeholder: "Message, utilisateur, IP, action…" },
  });
  const levelSelect = node("select", {
    id: "search-level",
    className: "form-select",
    children: [
      node("option", { text: "Tous les niveaux", attrs: { value: "" } }),
      ...LEVELS.map((level) => node("option", { text: level, attrs: { value: level } })),
    ],
  });
  const serviceInput = node("input", {
    id: "search-service",
    className: "form-control",
    attrs: { type: "text", placeholder: "ex. auth-service" },
  });
  const dateFromInput = node("input", {
    id: "search-date-from",
    className: "form-control",
    attrs: { type: "date" },
  });
  const dateToInput = node("input", {
    id: "search-date-to",
    className: "form-control",
    attrs: { type: "date" },
  });

  const resultsBody = node("div", {
    children: [emptyState("Prêt à rechercher", "Saisissez des critères puis lancez la recherche.")],
  });
  const resultsCount = node("span", { className: "muted", text: "—" });
  const searchButton = node("button", {
    className: "btn btn-primary",
    text: "Rechercher",
    attrs: { type: "submit" },
  });
  const resetButton = node("button", {
    className: "btn btn-outline-secondary",
    text: "Reset",
    attrs: { type: "button" },
  });
  const exportButton = node("button", {
    className: "btn btn-outline-success",
    text: "Export CSV",
    attrs: { type: "button" },
  });

  const form = node("form", {
    className: "row g-3",
    children: [
      field("Texte libre", queryInput, "col-xl-4 col-md-6"),
      field("Niveau", levelSelect, "col-xl-2 col-md-3"),
      field("Service", serviceInput, "col-xl-2 col-md-3"),
      field("Du", dateFromInput, "col-xl-2 col-md-3"),
      field("Au", dateToInput, "col-xl-2 col-md-3"),
      node("div", {
        className: "col-12",
        children: node("div", {
          className: "form-actions",
          children: [searchButton, resetButton, exportButton],
        }),
      }),
    ],
  });

  container.replaceChildren(
    node("div", {
      className: "stack",
      children: [
        node("div", {
          className: "toolbar",
          attrs: { style: "justify-content: flex-end" },
          children: [
            node("a", { className: "btn btn-outline-secondary", text: "Historique", attrs: { href: "/history" } }),
          ],
        }),
        card({
          title: "Filtres",
          subtitle: "Combinez les critères pour affiner la recherche",
          body: form,
        }),
        node("section", {
          className: "card",
          children: [
            node("div", {
              className: "card-header",
              children: [
                node("div", {
                  children: [
                    node("h2", { text: "Résultats" }),
                    node("p", { children: [resultsCount] }),
                  ],
                }),
                node("span", { className: "badge bg-primary", text: "50 logs / page" }),
              ],
            }),
            node("div", { className: "card-body tight", children: [resultsBody] }),
          ],
        }),
      ],
    }),
  );

  const restored = sessionStorage.getItem("sm_search_restore");
  let restoredApplied = false;
  if (restored) {
    try {
      const item = JSON.parse(restored);
      queryInput.value = item.query || "";
      levelSelect.value = item.filters?.level || "";
      serviceInput.value = item.filters?.service || "";
      dateFromInput.value = toDateInput(item.filters?.date_from);
      dateToInput.value = toDateInput(item.filters?.date_to);
      sessionStorage.removeItem("sm_search_restore");
      restoredApplied = true;
      window.setTimeout(() => runSearch(), 0);
    } catch (_error) {
      sessionStorage.removeItem("sm_search_restore");
    }
  }

  const initialQuery = new URLSearchParams(location.search).get("q");
  if (!restoredApplied && initialQuery) {
    queryInput.value = initialQuery;
    window.setTimeout(() => runSearch(), 0);
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    runSearch();
  });

  resetButton.addEventListener("click", () => {
    form.reset();
    resultsCount.textContent = "—";
    resultsBody.replaceChildren(
      emptyState("Recherche réinitialisée", "Saisissez des critères puis lancez la recherche."),
    );
  });

  exportButton.addEventListener("click", async () => {
    setButtonBusy(exportButton, true, "Export…");
    try {
      const params = buildParams();
      params.delete("per_page");
      await api.download(`/logs/export?${params.toString()}`, "security-logs.csv");
      flash("Export CSV généré.", "success");
    } catch (error) {
      flash(error.message, "error");
    } finally {
      setButtonBusy(exportButton, false);
    }
  });

  function field(labelText, control, columnClass) {
    return node("div", {
      className: columnClass,
      children: [
        node("label", {
          className: "form-label",
          text: labelText,
          attrs: { for: control.id },
        }),
        control,
      ],
    });
  }

  function buildParams() {
    const params = new URLSearchParams();
    const q = queryInput.value.trim();
    if (q) params.set("q", q);
    if (levelSelect.value) params.set("level", levelSelect.value);
    if (serviceInput.value.trim()) params.set("service", serviceInput.value.trim());
    if (dateFromInput.value) params.set("date_from", `${dateFromInput.value}T00:00:00Z`);
    if (dateToInput.value) params.set("date_to", `${dateToInput.value}T23:59:59Z`);
    params.set("page", "1");
    params.set("per_page", "200");
    return params;
  }

  async function runSearch() {
    resultsBody.replaceChildren(loading("Recherche dans Elasticsearch…"));
    setButtonBusy(searchButton, true, "Recherche…");
    try {
      const response = await api.get(`/logs?${buildParams().toString()}`);
      if (!resultsBody.isConnected) {
        return;
      }
      renderResults(response);
      flash(`${formatNumber(response.total)} résultat(s) trouvé(s).`, "success", 2500);
    } catch (error) {
      if (resultsBody.isConnected) {
        resultsCount.textContent = "—";
        resultsBody.replaceChildren(alertBox(error.message));
        flash(error.message, "error");
      }
    } finally {
      setButtonBusy(searchButton, false);
    }
  }

  function renderResults(response) {
    resultsCount.textContent = `${formatNumber(response.total)} résultat(s)`;
    const wrapper = table(
      ["Date/Heure", "Niveau", "Service", "Message", "Actions"],
      response.items,
      (item) => [
        formatDate(item.timestamp),
        levelBadge(item.level),
        item.service || "—",
        node("span", {
          className: "cell-message",
          text: item.message || "—",
          attrs: { title: item.message || "" },
        }),
        node("button", {
          className: "btn btn-sm btn-outline-primary",
          text: "Détails",
          attrs: { type: "button" },
          on: { click: () => openLogDetail(item.id) },
        }),
      ],
      { empty: emptyState("Aucun résultat", "Aucun journal ne correspond à ces critères.") },
    );

    resultsBody.replaceChildren(wrapper);
    const tableElement = wrapper.querySelector("table");
    if (!tableElement) {
      return;
    }

    Array.from(tableElement.tBodies[0].rows).forEach((row, index) => {
      const timestamp = response.items[index]?.timestamp;
      const order = timestamp ? new Date(timestamp).getTime() : 0;
      row.cells[0].setAttribute("data-order", Number.isFinite(order) ? String(order) : "0");
    });

    initDataTable(tableElement, {
      order: [[0, "desc"]],
      columnDefs: [{ targets: 0, type: "num" }],
    });
  }

  async function openLogDetail(logId) {
    try {
      const response = await api.get(`/logs/${encodeURIComponent(logId)}`);
      const item = response.data;
      openModal({
        title: "Détail du journal",
        subtitle: item.id,
        wide: true,
        body: node("div", {
          className: "stack",
          children: [
            kvList([
              ["Date", formatDate(item.timestamp)],
              ["Niveau", levelBadge(item.level)],
              ["Service", item.service],
              ["IP source", item.source_ip],
              ["Utilisateur", item.user],
              ["Fichier", item.file_id],
              ["Message", item.message],
            ]),
            node("div", {
              className: "detail-section",
              children: [node("h3", { text: "Événement" }), jsonBlock(item.event || {})],
            }),
            item.tags && item.tags.length
              ? node("div", {
                  className: "detail-section",
                  children: [
                    node("h3", { text: "Tags" }),
                    node("div", {
                      className: "chip-list",
                      children: item.tags.map((tag) =>
                        node("span", { className: "badge bg-secondary", text: tag }),
                      ),
                    }),
                  ],
                })
              : null,
          ],
        }),
      });
    } catch (error) {
      flash(error.message, "error");
    }
  }
}

function toDateInput(value) {
  if (!value) {
    return "";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "";
  }
  return date.toISOString().slice(0, 10);
}

bootPage(renderSearch, { route: "search", title: 'Recherche de journaux' });
