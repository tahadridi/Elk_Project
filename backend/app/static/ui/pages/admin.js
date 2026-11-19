import { api } from "../api.js";
import {
  alertBox,
  card,
  confirmDialog,
  emptyState,
  formatDate,
  formatNumber,
  jsonBlock,
  kvList,
  loading,
  node,
  openModal,
  roleBadge,
  setButtonBusy,
  statusBadge,
  table,
  toast,
} from "../ui.js";

const TABS = [
  { id: "users", label: "Utilisateurs" },
  { id: "settings", label: "Paramètres" },
  { id: "security", label: "Événements" },
  { id: "ip-blocks", label: "Blocages IP" },
];

export async function renderAdmin(container, { tab = "users" } = {}) {
  const activeTab = TABS.some((item) => item.id === tab) ? tab : "users";
  const section = node("div", { children: [loading("Chargement de l'administration…")] });

  container.replaceChildren(
    node("div", {
      className: "stack",
      children: [
        node("div", {
          className: "page-toolbar",
          children: [
            node("div", {
              children: [
                node("p", { className: "eyebrow", text: "Administration" }),
                node("h2", { text: "Contrôle de la plateforme" }),
                node("p", {
                  className: "muted",
                  text: "Gérez les comptes, les politiques de sécurité et les blocages réseau.",
                }),
              ],
            }),
          ],
        }),
        node("nav", {
          className: "tabs",
          attrs: { "aria-label": "Sections d'administration" },
          children: TABS.map((item) =>
            node("a", {
              className: item.id === activeTab ? "active" : "",
              text: item.label,
              attrs: { href: `#/admin/${item.id}` },
            }),
          ),
        }),
        section,
      ],
    }),
  );

  if (activeTab === "settings") {
    await renderSettings(section);
  } else if (activeTab === "security") {
    await renderSecurityEvents(section);
  } else if (activeTab === "ip-blocks") {
    await renderIpBlocks(section);
  } else {
    await renderUsers(section);
  }
}

async function renderUsers(section) {
  section.replaceChildren(loading("Chargement des utilisateurs…"));

  let users = [];
  try {
    const response = await api.get("/admin/users");
    users = response.users;
  } catch (error) {
    section.replaceChildren(alertBox(error.message));
    return;
  }

  const usernameInput = node("input", {
    attrs: { type: "text", placeholder: "ex. jdupont", minlength: 3, required: true },
  });
  const passwordInput = node("input", {
    attrs: { type: "password", placeholder: "8 caractères minimum", minlength: 8, required: true },
  });
  const roleSelect = node("select", {
    children: ["user", "analyst", "admin"].map((role) =>
      node("option", { text: role, attrs: { value: role } }),
    ),
  });
  const createButton = node("button", {
    className: "btn btn-primary",
    text: "Créer le compte",
    attrs: { type: "submit" },
  });

  const createForm = node("form", {
    className: "form-grid cols-3",
    children: [
      field("Identifiant", usernameInput),
      field("Mot de passe", passwordInput),
      field("Rôle", roleSelect),
      node("div", {
        className: "form-field full",
        children: [node("div", { className: "form-actions", children: [createButton] })],
      }),
    ],
  });

  createForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    setButtonBusy(createButton, true, "Création…");
    try {
      await api.post("/admin/users", {
        username: usernameInput.value.trim(),
        password: passwordInput.value,
        role: roleSelect.value,
      });
      toast("Compte créé.", "success");
      await renderUsers(section);
    } catch (error) {
      toast(error.message, "error");
    } finally {
      setButtonBusy(createButton, false);
    }
  });

  const usersTable = table(
    ["Identifiant", "Rôle", "État", "Créé le", "Dernière connexion", ""],
    users,
    (user) => {
      const roleControl = node("select", {
        attrs: { "aria-label": `Rôle de ${user.username}` },
        children: ["user", "analyst", "admin"].map((role) =>
          node("option", {
            text: role,
            attrs: { value: role, selected: role === user.role },
          }),
        ),
      });
      roleControl.addEventListener("change", async () => {
        const nextRole = roleControl.value;
        try {
          await api.patch(`/admin/users/${encodeURIComponent(user.id)}`, { role: nextRole });
          toast(`Rôle de ${user.username} mis à jour.`, "success");
          await renderUsers(section);
        } catch (error) {
          toast(error.message, "error");
          roleControl.value = user.role;
        }
      });

      const toggleButton = node("button", {
        className: `btn btn-sm ${user.active ? "btn-danger" : ""}`,
        text: user.active ? "Désactiver" : "Réactiver",
        attrs: { type: "button" },
      });
      toggleButton.addEventListener("click", async () => {
        if (user.active) {
          const confirmed = await confirmDialog({
            title: "Désactiver le compte",
            message: `Le compte ${user.username} ne pourra plus se connecter.`,
            confirmLabel: "Désactiver",
            danger: true,
          });
          if (!confirmed) {
            return;
          }
        }
        try {
          await api.patch(`/admin/users/${encodeURIComponent(user.id)}`, {
            active: !user.active,
          });
          toast("Compte mis à jour.", "success");
          await renderUsers(section);
        } catch (error) {
          toast(error.message, "error");
        }
      });

      return [
        node("span", { className: "cell-strong", text: user.username }),
        roleBadge(user.role),
        statusBadge(user.active ? "active" : "inactive"),
        formatDate(user.created_at),
        formatDate(user.last_login_at),
        node("div", { className: "cell-actions", children: [roleControl, toggleButton] }),
      ];
    },
    { empty: emptyState("Aucun utilisateur", "Créez le premier compte administrateur.") },
  );

  section.replaceChildren(
    node("div", {
      className: "stack",
      children: [
        card({
          title: "Créer un utilisateur",
          subtitle: "Le compte est actif immédiatement",
          body: createForm,
        }),
        card({
          title: "Comptes existants",
          subtitle: `${formatNumber(users.length)} compte(s)`,
          body: usersTable,
        }),
      ],
    }),
  );
}

async function renderSettings(section) {
  section.replaceChildren(loading("Chargement des paramètres…"));

  let settings;
  let countries;
  try {
    const [settingsResponse, countriesResponse] = await Promise.all([
      api.get("/admin/settings"),
      api.get("/admin/geo/countries"),
    ]);
    settings = settingsResponse.settings;
    countries = countriesResponse.countries;
  } catch (error) {
    section.replaceChildren(alertBox(error.message));
    return;
  }

  const auth = settings.auth || {};
  const geo = settings.geo || {};
  const uploads = settings.uploads || {};
  const search = settings.search || {};

  const authCard = settingsCard({
    title: "Authentification",
    subtitle: "Verrouillage temporaire après échecs",
    fields: [
      field("Tentatives maximum", numberInput(auth.max_failures, 1, 100)),
      field("Durée du blocage (minutes)", numberInput(auth.block_minutes, 1, 1440)),
    ],
    onSave: (body, feedback) => saveSection("auth", body, feedback, {
      max_failures: Number(body.querySelector("input").value),
      block_minutes: Number(body.querySelectorAll("input")[1].value),
    }),
  });

  const allowedSelect = countrySelect(countries, geo.allowed_countries || []);
  const blockedSelect = countrySelect(countries, geo.blocked_countries || []);
  const geoEnabled = checkboxRow("Activer la politique GeoIP", geo.enabled !== false);
  const privateAllowed = checkboxRow("Autoriser les IP privées", geo.allow_private_ips !== false);
  const geoMode = node("select", {
    children: [
      node("option", { text: "Liste blanche", attrs: { value: "allowlist", selected: geo.mode !== "blocklist" } }),
      node("option", { text: "Liste noire", attrs: { value: "blocklist", selected: geo.mode === "blocklist" } }),
    ],
  });
  const unknownCountry = node("select", {
    children: [
      node("option", { text: "Refuser", attrs: { value: "deny", selected: geo.unknown_country !== "allow" } }),
      node("option", { text: "Autoriser", attrs: { value: "allow", selected: geo.unknown_country === "allow" } }),
    ],
  });

  const geoCard = settingsCard({
    title: "Politique GeoIP",
    subtitle: "Filtrage des connexions par pays",
    fields: [
      node("div", { className: "form-field full", children: [geoEnabled] }),
      node("div", { className: "form-grid cols-2 full", children: [
        field("Mode", geoMode),
        field("Pays inconnu", unknownCountry),
      ] }),
      field("Pays autorisés", allowedSelect, "Utilisé en mode liste blanche."),
      field("Pays bloqués", blockedSelect, "Utilisé en mode liste noire."),
      node("div", { className: "form-field full", children: [privateAllowed] }),
    ],
    onSave: (body, feedback) => {
      const selects = body.querySelectorAll("select[multiple]");
      return saveSection("geo", body, feedback, {
        enabled: geoEnabled.querySelector("input").checked,
        mode: geoMode.value,
        unknown_country: unknownCountry.value,
        allow_private_ips: privateAllowed.querySelector("input").checked,
        allowed_countries: selectedValues(selects[0]),
        blocked_countries: selectedValues(selects[1]),
      });
    },
  });

  const extensionChecks = ["csv", "json", "txt"].map((extension) =>
    checkboxRow(extension.toUpperCase(), (uploads.allowed_extensions || []).includes(extension), extension),
  );
  const uploadsCard = settingsCard({
    title: "Imports",
    subtitle: "Validation des fichiers",
    fields: [
      field("Taille maximale (Mo)", numberInput(uploads.max_size_mb, 1, 1024)),
      node("div", {
        className: "form-field full",
        children: [
          node("span", { text: "Extensions autorisées" }),
          node("div", { className: "checkbox-grid", children: extensionChecks }),
        ],
      }),
    ],
    onSave: (body, feedback) => {
      const checks = Array.from(body.querySelectorAll("input[type=checkbox][data-extension]"));
      return saveSection("uploads", body, feedback, {
        max_size_mb: Number(body.querySelector("input[type=number]").value),
        allowed_extensions: checks.filter((input) => input.checked).map((input) => input.dataset.extension),
      });
    },
  });

  const searchCard = settingsCard({
    title: "Recherche",
    subtitle: "Pagination des résultats",
    fields: [field("Résultats par page", numberInput(search.page_size, 1, 200))],
    onSave: (body, feedback) =>
      saveSection("search", body, feedback, {
        page_size: Number(body.querySelector("input[type=number]").value),
      }),
  });

  section.replaceChildren(
    node("div", {
      className: "stack",
      children: [authCard, geoCard, uploadsCard, searchCard],
    }),
  );
}

function settingsCard({ title, subtitle, fields, onSave }) {
  const form = node("form", {
    className: "form-grid cols-2",
    children: fields,
  });
  const saveButton = node("button", {
    className: "btn btn-primary",
    text: "Enregistrer",
    attrs: { type: "submit" },
  });
  const feedback = node("div", { className: "stack" });

  form.append(
    node("div", {
      className: "form-field full",
      children: [node("div", { className: "form-actions", children: [saveButton] })],
    }),
  );

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    onSave(form, feedback, saveButton);
  });

  return card({
    title,
    subtitle,
    body: node("div", { className: "stack", children: [form, feedback] }),
  });
}

async function saveSection(name, body, feedback, payload) {
  const saveButton = body.querySelector("button[type=submit]");
  setButtonBusy(saveButton, true, "Enregistrement…");
  if (feedback) {
    feedback.replaceChildren();
  }
  try {
    const response = await api.put(`/admin/settings/${name}`, payload);
    toast("Paramètres enregistrés.", "success");
    if (feedback && response.warnings && response.warnings.length) {
      feedback.replaceChildren(...response.warnings.map((warning) => alertBox(warning, "warning")));
    }
  } catch (error) {
    toast(error.message, "error");
    if (feedback) {
      feedback.replaceChildren(alertBox(error.message));
    }
  } finally {
    setButtonBusy(saveButton, false);
  }
}

async function renderSecurityEvents(section) {
  let currentPage = 1;
  const eventTypeInput = node("input", {
    attrs: { type: "text", placeholder: "ex. login_failed" },
  });
  const usernameInput = node("input", {
    attrs: { type: "text", placeholder: "ex. admin" },
  });
  const ipInput = node("input", {
    attrs: { type: "text", placeholder: "ex. 196.203.0.1" },
  });
  const filterButton = node("button", {
    className: "btn btn-primary",
    text: "Filtrer",
    attrs: { type: "submit" },
  });
  const resultsBody = node("div", { children: [loading("Chargement des événements…")] });
  const pagination = node("div", { className: "pagination", hidden: true });

  const form = node("form", {
    className: "form-grid cols-3",
    children: [
      field("Type d'événement", eventTypeInput),
      field("Utilisateur", usernameInput),
      field("Adresse IP", ipInput),
      node("div", {
        className: "form-field full",
        children: [node("div", { className: "form-actions", children: [filterButton] })],
      }),
    ],
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    loadEvents(1);
  });

  async function loadEvents(pageNumber) {
    currentPage = pageNumber;
    resultsBody.replaceChildren(loading("Chargement des événements…"));
    pagination.hidden = true;
    setButtonBusy(filterButton, true, "Chargement…");

    const params = new URLSearchParams({
      page: String(pageNumber),
      per_page: "50",
    });
    if (eventTypeInput.value.trim()) params.set("event_type", eventTypeInput.value.trim());
    if (usernameInput.value.trim()) params.set("username", usernameInput.value.trim());
    if (ipInput.value.trim()) params.set("ip", ipInput.value.trim());

    try {
      const response = await api.get(`/admin/security-events?${params.toString()}`);
      resultsBody.replaceChildren(
        table(
          ["Date", "Événement", "Utilisateur", "IP", "Pays", "Raison"],
          response.items,
          (item) => [
            formatDate(item.created_at),
            node("span", { className: "badge neutral", text: item.event_type || "—" }),
            item.username || "—",
            node("span", { className: "cell-mono", text: item.ip || "—" }),
            item.country || "—",
            item.reason || "—",
          ],
          {
            onRowClick: (item) => openEventDetail(item),
            empty: emptyState("Aucun événement", "Aucun événement ne correspond aux filtres."),
          },
        ),
      );
      renderPagination(response);
    } catch (error) {
      resultsBody.replaceChildren(alertBox(error.message));
    } finally {
      setButtonBusy(filterButton, false);
    }
  }

  function renderPagination(response) {
    pagination.replaceChildren();
    if (!response.pages || response.pages <= 1) {
      pagination.hidden = true;
      return;
    }
    pagination.hidden = false;
    pagination.append(
      node("span", {
        text: `Page ${response.page} sur ${response.pages} · ${formatNumber(response.total)} événement(s)`,
      }),
      node("div", {
        className: "pagination-actions",
        children: [
          node("button", {
            className: "btn btn-sm",
            text: "Précédent",
            attrs: { type: "button", disabled: response.page <= 1 },
            on: { click: () => loadEvents(response.page - 1) },
          }),
          node("button", {
            className: "btn btn-sm",
            text: "Suivant",
            attrs: { type: "button", disabled: response.page >= response.pages },
            on: { click: () => loadEvents(response.page + 1) },
          }),
        ],
      }),
    );
  }

  section.replaceChildren(
    node("div", {
      className: "stack",
      children: [
        card({
          title: "Événements de sécurité",
          subtitle: "Authentification, administration et politiques",
          body: node("div", { className: "stack", children: [form] }),
        }),
        node("section", {
          className: "card",
          children: [
            node("div", {
              className: "card-header",
              children: [
                node("div", {
                  children: [
                    node("h2", { text: "Journal des événements" }),
                    node("p", { text: "Cliquez sur une ligne pour afficher les détails." }),
                  ],
                }),
              ],
            }),
            node("div", { className: "card-body tight", children: [resultsBody] }),
            pagination,
          ],
        }),
      ],
    }),
  );

  await loadEvents(1);
}

function openEventDetail(item) {
  openModal({
    title: "Événement de sécurité",
    subtitle: item.event_type,
    wide: true,
    body: node("div", {
      className: "stack",
      children: [
        kvList([
          ["Date", formatDate(item.created_at)],
          ["Type", item.event_type],
          ["Utilisateur", item.username],
          ["Adresse IP", item.ip],
          ["Pays", item.country],
          ["Raison", item.reason],
        ]),
        node("div", {
          className: "detail-section",
          children: [
            node("h3", { text: "Détails" }),
            jsonBlock(item.details || {}),
          ],
        }),
      ],
    }),
  });
}

async function renderIpBlocks(section) {
  const ipInput = node("input", {
    attrs: { type: "text", placeholder: "ex. 196.203.0.1", required: true },
  });
  const minutesInput = numberInput(15, 1, 1440);
  const reasonInput = node("input", {
    attrs: { type: "text", placeholder: "Motif du blocage" },
  });
  const blockButton = node("button", {
    className: "btn btn-primary",
    text: "Bloquer l'adresse",
    attrs: { type: "submit" },
  });
  const blocksBody = node("div", { children: [loading("Chargement des blocages…")] });

  const form = node("form", {
    className: "form-grid cols-3",
    children: [
      field("Adresse IP", ipInput),
      field("Durée (minutes)", minutesInput),
      field("Raison", reasonInput),
      node("div", {
        className: "form-field full",
        children: [node("div", { className: "form-actions", children: [blockButton] })],
      }),
    ],
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    setButtonBusy(blockButton, true, "Blocage…");
    try {
      await api.post("/admin/ip-blocks", {
        ip: ipInput.value.trim(),
        minutes: Number(minutesInput.value),
        reason: reasonInput.value.trim() || "manual_block",
      });
      toast("Adresse IP bloquée.", "success");
      form.reset();
      minutesInput.value = "15";
      await loadBlocks();
    } catch (error) {
      toast(error.message, "error");
    } finally {
      setButtonBusy(blockButton, false);
    }
  });

  async function loadBlocks() {
    blocksBody.replaceChildren(loading("Chargement des blocages…"));
    try {
      const response = await api.get("/admin/ip-blocks");
      blocksBody.replaceChildren(
        table(
          ["Adresse IP", "Expiration", "Action"],
          response.blocks,
          (block) => {
            const unblockButton = node("button", {
              className: "btn btn-sm",
              text: "Débloquer",
              attrs: { type: "button" },
            });
            unblockButton.addEventListener("click", async () => {
              const confirmed = await confirmDialog({
                title: "Débloquer l'adresse",
                message: `L'adresse ${block.ip} pourra à nouveau tenter de se connecter.`,
                confirmLabel: "Débloquer",
              });
              if (!confirmed) {
                return;
              }
              try {
                await api.delete(`/admin/ip-blocks/${encodeURIComponent(block.ip)}`);
                toast("Adresse IP débloquée.", "success");
                await loadBlocks();
              } catch (error) {
                toast(error.message, "error");
              }
            });
            return [
              node("span", { className: "cell-mono", text: block.ip }),
              formatDuration(block.ttl_seconds),
              node("div", { className: "cell-actions", children: [unblockButton] }),
            ];
          },
          { empty: emptyState("Aucun blocage", "Aucune adresse IP n'est actuellement bloquée.") },
        ),
      );
    } catch (error) {
      blocksBody.replaceChildren(alertBox(error.message));
    }
  }

  section.replaceChildren(
    node("div", {
      className: "stack",
      children: [
        card({
          title: "Bloquer une adresse",
          subtitle: "Blocage temporaire côté Redis",
          body: form,
        }),
        card({
          title: "Adresses bloquées",
          subtitle: "Blocages actifs et expiration",
          body: blocksBody,
        }),
      ],
    }),
  );

  await loadBlocks();
}

function field(labelText, control, hint = "") {
  return node("label", {
    className: "form-field",
    children: [
      node("span", { text: labelText }),
      control,
      hint ? node("span", { className: "form-hint", text: hint }) : null,
    ],
  });
}

function numberInput(value, min, max) {
  return node("input", {
    attrs: {
      type: "number",
      min: String(min),
      max: String(max),
      value: String(value ?? min),
      required: true,
    },
  });
}

function checkboxRow(label, checked, extension = "") {
  const input = node("input", {
    attrs: { type: "checkbox", checked },
    dataset: extension ? { extension } : {},
  });
  return node("label", {
    className: "checkbox-row",
    children: [input, node("span", { text: label })],
  });
}

function countrySelect(countries, selected) {
  const selectedSet = new Set((selected || []).map((code) => String(code).toUpperCase()));
  return node("select", {
    attrs: { multiple: true, size: "8" },
    children: countries.map((country) =>
      node("option", {
        text: `${country.name} (${country.code})`,
        attrs: { value: country.code, selected: selectedSet.has(country.code) },
      }),
    ),
  });
}

function selectedValues(select) {
  return Array.from(select.selectedOptions).map((option) => option.value);
}

function formatDuration(seconds) {
  const value = Number(seconds);
  if (!Number.isFinite(value) || value <= 0) {
    return "—";
  }
  const minutes = Math.ceil(value / 60);
  if (minutes < 60) {
    return `${minutes} min`;
  }
  const hours = Math.floor(minutes / 60);
  const remaining = minutes % 60;
  return remaining ? `${hours} h ${remaining} min` : `${hours} h`;
}
