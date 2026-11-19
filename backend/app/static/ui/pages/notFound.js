import { node } from "../ui.js";

export async function renderNotFound(container, { path = "" } = {}) {
  container.replaceChildren(
    node("div", {
      className: "not-found",
      children: [
        node("p", { className: "eyebrow", text: "Erreur 404" }),
        node("h2", { text: "Page introuvable" }),
        node("p", {
          className: "muted",
          text: path
            ? `La route « ${path} » n'existe pas dans cette console.`
            : "La page demandée n'existe pas dans cette console.",
        }),
        node("a", { className: "btn btn-primary", text: "Retour au tableau de bord", attrs: { href: "#/dashboard" } }),
      ],
    }),
  );
}
