import { card, node } from "../ui.js";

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
      title: "Dashboard Kibana Security Overview",
      loading: "lazy",
      referrerpolicy: "no-referrer",
    },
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
                node("p", { className: "eyebrow", text: "Visualisation" }),
                node("h2", { text: "Dashboard Kibana" }),
                node("p", {
                  className: "muted",
                  text: "Security Overview intégré à la console. Les filtres temporels et le rafraîchissement sont gérés dans Kibana.",
                }),
              ],
            }),
            node("div", {
              className: "toolbar",
              children: [
                reloadButton,
                node("a", {
                  className: "btn btn-primary btn-sm",
                  text: "Ouvrir dans un nouvel onglet",
                  attrs: { href: dashboardUrl, target: "_blank", rel: "noopener noreferrer" },
                }),
              ],
            }),
          ],
        }),
        card({
          title: "Security Overview",
          subtitle: "12 visualisations · données des 30 derniers jours",
          body: node("div", { className: "kibana-frame-wrap", children: [frame] }),
        }),
      ],
    }),
  );

  reloadButton.addEventListener("click", () => {
    frame.src = dashboardUrl;
  });
}
