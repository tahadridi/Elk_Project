import { api } from "../api.js";
import {
  alertBox,
  card,
  confirmDialog,
  emptyState,
  flash,
  formatDate,
  initDataTable,
  loading,
  node,
  table,
} from "../ui.js";

export async function renderHistory(container) {
  const body = node("div", { children: [loading("Chargement de l'historique…")] });
  const clearButton = node("button", {
    className: "btn btn-sm btn-outline-danger",
    text: "Tout effacer",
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
                node("p", { className: "eyebrow", text: "Module 4" }),
                node("h2", { text: "Historique des recherches" }),
                node("p", {
                  className: "muted",
                  text: "Vos dernières requêtes sont conservées et peuvent être relancées en un clic.",
                }),
              ],
            }),
            node("a", { className: "btn btn-primary", text: "Nouvelle recherche", attrs: { href: "#/search" } }),
          ],
        }),
        card({
          title: "Recherches enregistrées",
          subtitle: "Triables et paginées par 50 entrées",
          actions: clearButton,
          body,
        }),
      ],
    }),
  );

  function summary(filters = {}) {
    const parts = [];
    if (filters.level) parts.push(filters.level);
    if (filters.service) parts.push(filters.service);
    if (filters.date_from || filters.date_to) parts.push("période");
    return parts.length ? parts.join(" · ") : "Aucun filtre";
  }

  function restore(item) {
    sessionStorage.setItem("sm_search_restore", JSON.stringify(item));
    location.hash = "#/search";
  }

  clearButton.addEventListener("click", async () => {
    const confirmed = await confirmDialog({
      title: "Effacer l'historique",
      message: "Toutes vos recherches enregistrées seront supprimées.",
      confirmLabel: "Effacer",
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    try {
      await api.delete("/search/history");
      flash("Historique effacé.", "success");
      await load();
    } catch (error) {
      flash(error.message, "error");
    }
  });

  async function load() {
    body.replaceChildren(loading("Chargement de l'historique…"));
    try {
      const response = await api.get("/search/history?per_page=200");
      if (!body.isConnected) {
        return;
      }
      if (!response.items.length) {
        body.replaceChildren(
          emptyState("Historique vide", "Vos recherches apparaîtront ici après une recherche."),
        );
        return;
      }
      const wrapper = table(
        ["Requête", "Filtres", "Date", "Actions"],
        response.items,
        (item) => [
          node("span", { className: "cell-strong", text: item.query || "Recherche filtrée" }),
          summary(item.filters),
          formatDate(item.created_at),
          node("button", {
            className: "btn btn-sm btn-outline-primary",
            text: "Relancer",
            attrs: { type: "button" },
            on: { click: () => restore(item) },
          }),
        ],
      );
      body.replaceChildren(wrapper);
      const tableElement = wrapper.querySelector("table");
      if (tableElement) {
        Array.from(tableElement.tBodies[0].rows).forEach((row, index) => {
          const value = response.items[index]?.created_at;
          const order = value ? new Date(value).getTime() : 0;
          row.cells[2].setAttribute("data-order", Number.isFinite(order) ? String(order) : "0");
        });
        initDataTable(tableElement, {
          order: [[2, "desc"]],
          columnDefs: [{ targets: 2, type: "num" }],
        });
      }
    } catch (error) {
      body.replaceChildren(alertBox(error.message));
    }
  }

  await load();
}
