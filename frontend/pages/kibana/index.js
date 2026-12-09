import { bootPage } from "../../shared/shell.js";
import { card, node } from "../../shared/ui.js";

export async function renderKibana(container) {
  const dashboardUrl =
    document.body.dataset.kibanaDashboardUrl ||
    `${document.body.dataset.kibanaUrl || "http://localhost:5601"}/app/dashboards#/view/security-overview?embed=true`;

  const reloadButton = node("button", {
    className: "btn btn-outline-secondary btn-sm",
    text: "Recharger",
    attrs: { type: "button" },
  });

  const frame = node("iframe", {
    className: "kibana-frame",
    attrs: {
      src: dashboardUrl,
      title: "Dashboard Kibana Vue d'ensemble sécurité",
      loading: "lazy",
      referrerpolicy: "no-referrer",
    },
  });

  container.replaceChildren(
    node("div", {
      className: "stack",
      children: [
        node("div", {
          className: "toolbar",
          attrs: { style: "justify-content: flex-end" },
          children: [
            reloadButton,
            node("a", {
              className: "btn btn-primary btn-sm",
              text: "Ouvrir dans un nouvel onglet",
              attrs: { href: dashboardUrl, target: "_blank", rel: "noopener noreferrer" },
            }),
          ],
        }),
        card({
          title: "Vue d'ensemble sécurité",
          subtitle: "14 visualisations · données des 30 derniers jours",
          body: node("div", { className: "kibana-frame-wrap", children: [frame] }),
        }),
      ],
    }),
  );

  reloadButton.addEventListener("click", () => {
    frame.src = dashboardUrl;
  });
}

bootPage(renderKibana, { route: "kibana", title: 'Dashboard Kibana' });
