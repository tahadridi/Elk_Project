const modalRoot = document.getElementById("modal-root");
const toastRoot = document.getElementById("toast-root");
const flashRoot = document.getElementById("flash-root");

export function qs(selector, root = document) {
  return root.querySelector(selector);
}

export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function clear(element) {
  element.replaceChildren();
}

export function node(tag, options = {}) {
  const element = document.createElement(tag);

  if (options.id) {
    element.id = options.id;
  }
  if (options.className) {
    element.className = options.className;
  }
  if (options.text !== undefined && options.text !== null) {
    element.textContent = String(options.text);
  }
  if (options.attrs) {
    for (const [name, value] of Object.entries(options.attrs)) {
      if (value !== undefined && value !== null && value !== false) {
        element.setAttribute(name, value === true ? "" : String(value));
      }
    }
  }
  if (options.dataset) {
    for (const [name, value] of Object.entries(options.dataset)) {
      element.dataset[name] = String(value);
    }
  }
  if (options.on) {
    for (const [eventName, handler] of Object.entries(options.on)) {
      element.addEventListener(eventName, handler);
    }
  }
  const children = Array.isArray(options.children)
    ? options.children
    : options.children === undefined || options.children === null
      ? []
      : [options.children];
  for (const child of children) {
    if (child !== undefined && child !== null && child !== false) {
      element.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
  }
  return element;
}

export function formatDate(value) {
  if (!value) {
    return "—";
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return String(value);
  }
  return new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(date);
}

export function formatNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) {
    return "—";
  }
  return new Intl.NumberFormat("fr-FR").format(number);
}

export function formatBytes(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "—";
  }
  if (bytes < 1024) {
    return `${bytes} o`;
  }
  const units = ["Ko", "Mo", "Go", "To"];
  let amount = bytes / 1024;
  let unit = units[0];
  for (let index = 1; index < units.length && amount >= 1024; index += 1) {
    amount /= 1024;
    unit = units[index];
  }
  return `${amount.toFixed(amount >= 10 ? 0 : 1)} ${unit}`;
}

export function levelBadge(level) {
  const value = String(level || "UNKNOWN").toUpperCase();
  const tones = {
    DEBUG: "neutral",
    INFO: "blue",
    WARNING: "yellow",
    ERROR: "red",
    CRITICAL: "purple",
  };
  return node("span", {
    className: `badge ${tones[value] || "neutral"}`,
    text: value,
  });
}

export function statusBadge(status) {
  const value = String(status || "unknown").toLowerCase();
  const tones = {
    completed: "green",
    healthy: "green",
    up: "green",
    active: "green",
    queued: "blue",
    processing: "blue",
    degraded: "yellow",
    failed: "red",
    down: "red",
    inactive: "neutral",
    unknown: "neutral",
  };
  const labels = {
    completed: "terminé",
    queued: "en attente",
    processing: "en cours",
    failed: "échec",
    healthy: "sain",
    degraded: "dégradé",
    down: "indisponible",
    up: "actif",
    active: "actif",
    inactive: "inactif",
    unknown: "inconnu",
  };
  return node("span", {
    className: `badge ${tones[value] || "neutral"}`,
    text: labels[value] || value,
  });
}

export function roleBadge(role) {
  const tones = { admin: "purple", analyst: "blue", user: "neutral" };
  return node("span", {
    className: `badge ${tones[role] || "neutral"}`,
    text: role || "—",
  });
}

export function emptyState(title, message) {
  return node("div", {
    className: "empty-state",
    children: [
      node("strong", { text: title }),
      node("span", { text: message || "" }),
    ],
  });
}

export function loading(message = "Chargement…") {
  return node("div", {
    className: "loading",
    children: [
      node("span", { className: "spinner", attrs: { "aria-hidden": "true" } }),
      node("span", { text: message }),
    ],
  });
}

export function alertBox(message, tone = "error") {
  return node("div", {
    className: `alert${tone === "warning" ? " warning" : ""}`,
    text: message,
  });
}

export function statCard(label, value, hint = "", tone = "") {
  return node("article", {
    className: `stat-card ${tone}`.trim(),
    children: [
      node("p", { className: "stat-label", text: label }),
      node("p", { className: "stat-value", text: value }),
      node("p", { className: "stat-hint", text: hint }),
    ],
  });
}

export function card({ title, subtitle, actions, body, className = "" }) {
  const header = node("div", {
    className: "card-header",
    children: [
      node("div", {
        children: [
          node("h2", { text: title }),
          subtitle ? node("p", { text: subtitle }) : null,
        ],
      }),
      actions || null,
    ],
  });

  const bodyNode = node("div", {
    className: body && body.classList && body.classList.contains("table-wrap") ? "card-body tight" : "card-body",
    children: [body],
  });

  return node("section", {
    className: `card ${className}`.trim(),
    children: [header, bodyNode],
  });
}

export function table(headers, rows, renderRow, options = {}) {
  if (!rows || rows.length === 0) {
    return options.empty || emptyState("Aucun résultat", "Aucune donnée à afficher.");
  }

  const tableElement = node("table");
  const thead = node("thead");
  const headRow = node("tr");
  for (const header of headers) {
    headRow.append(node("th", { text: header }));
  }
  thead.append(headRow);
  tableElement.append(thead);

  const tbody = node("tbody");
  for (const row of rows) {
    const tr = node("tr", {
      className: options.rowClass ? options.rowClass(row) : "",
    });
    if (options.onRowClick) {
      tr.classList.add("clickable");
      tr.addEventListener("click", (event) => {
        if (event.target.closest("button, a, select, input, label")) {
          return;
        }
        options.onRowClick(row);
      });
    }
    const cells = renderRow(row);
    for (const cell of cells) {
      const td = node("td");
      if (cell instanceof Node) {
        td.append(cell);
      } else {
        td.textContent = cell === undefined || cell === null || cell === "" ? "—" : String(cell);
      }
      tr.append(td);
    }
    tbody.append(tr);
  }
  tableElement.append(tbody);

  return node("div", { className: "table-wrap", children: [tableElement] });
}

export function kvList(items) {
  const list = node("dl", { className: "kv" });
  for (const [label, value] of items) {
    list.append(node("dt", { text: label }));
    const dd = node("dd");
    if (value instanceof Node) {
      dd.append(value);
    } else {
      dd.textContent = value === undefined || value === null || value === "" ? "—" : String(value);
    }
    list.append(dd);
  }
  return list;
}

export function jsonBlock(value) {
  return node("pre", {
    className: "preview",
    text: JSON.stringify(value, null, 2),
  });
}

export function toast(message, tone = "info", timeout = 4200) {
  if (!toastRoot) {
    return;
  }
  const element = node("div", {
    className: `toast ${tone}`,
    text: message,
    attrs: { role: "status" },
  });
  toastRoot.append(element);
  window.setTimeout(() => {
    element.remove();
  }, timeout);
}

export function flash(message, tone = "success", timeout = 6000) {
  if (!flashRoot) {
    return;
  }
  const tones = { success: "success", error: "danger", warning: "warning", info: "info" };
  const element = node("div", {
    className: `alert alert-${tones[tone] || "info"} alert-dismissible fade show`,
    attrs: { role: "alert" },
    children: [
      node("span", { text: message }),
      node("button", {
        className: "btn-close",
        attrs: {
          type: "button",
          "data-bs-dismiss": "alert",
          "aria-label": "Fermer",
        },
      }),
    ],
  });
  flashRoot.append(element);
  if (timeout > 0) {
    window.setTimeout(() => element.remove(), timeout);
  }
}

export function initDataTable(element, options = {}) {
  const jquery = window.jQuery;
  if (!jquery || !jquery.fn.DataTable) {
    throw new Error("DataTables n'est pas disponible.");
  }
  if (jquery.fn.dataTable.isDataTable(element)) {
    jquery(element).DataTable().destroy();
  }
  return jquery(element).DataTable({
    autoWidth: false,
    pageLength: 50,
    lengthChange: false,
    searching: false,
    ordering: true,
    info: false,
    language: {
      emptyTable: "Aucune donnée disponible",
      zeroRecords: "Aucun résultat",
      paginate: {
        first: "Premier",
        previous: "Précédent",
        next: "Suivant",
        last: "Dernier",
      },
      aria: { orderable: "Trier cette colonne", orderableReverse: "Trier dans l'autre sens" },
    },
    ...options,
  });
}

export function setButtonBusy(button, busy, busyLabel = "Traitement…") {
  if (!button) {
    return;
  }
  if (busy) {
    button.dataset.originalLabel = button.textContent;
    button.textContent = busyLabel;
    button.disabled = true;
    button.classList.add("is-busy");
  } else {
    button.textContent = button.dataset.originalLabel || button.textContent;
    button.disabled = false;
    button.classList.remove("is-busy");
    delete button.dataset.originalLabel;
  }
}

let closeActiveModal = null;
let activeOnClose = null;

export function closeModal() {
  if (closeActiveModal) {
    closeActiveModal();
  }
}

export function openModal({ title, subtitle, body, actions, wide = false, onClose = null }) {
  if (!modalRoot) {
    return null;
  }
  closeModal();

  const closeButton = node("button", {
    className: "modal-close",
    text: "✕",
    attrs: { type: "button", "aria-label": "Fermer" },
    on: { click: () => closeActiveModal?.() },
  });

  const modal = node("div", {
    className: `modal-card${wide ? " wide" : ""}`,
    attrs: { role: "dialog", "aria-modal": "true", "aria-labelledby": "modal-title" },
    children: [
      node("div", {
        className: "modal-header",
        children: [
          node("div", {
            children: [
              node("h2", { text: title, attrs: { id: "modal-title" } }),
              subtitle ? node("p", { text: subtitle }) : null,
            ],
          }),
          closeButton,
        ],
      }),
      node("div", { className: "modal-body", children: [body] }),
      actions ? node("div", { className: "modal-actions", children: actions }) : null,
    ],
  });

  const onKeyDown = (event) => {
    if (event.key === "Escape") {
      closeActiveModal?.();
    }
  };
  const onBackdrop = (event) => {
    if (event.target === modalRoot) {
      closeActiveModal?.();
    }
  };

  activeOnClose = onClose;
  closeActiveModal = () => {
    const handler = activeOnClose;
    activeOnClose = null;
    modalRoot.hidden = true;
    modalRoot.replaceChildren();
    document.removeEventListener("keydown", onKeyDown);
    modalRoot.removeEventListener("click", onBackdrop);
    closeActiveModal = null;
    handler?.();
  };

  modalRoot.replaceChildren(modal);
  modalRoot.hidden = false;
  document.addEventListener("keydown", onKeyDown);
  modalRoot.addEventListener("click", onBackdrop);
  closeButton.focus();
  return closeActiveModal;
}

export function confirmDialog({
  title = "Confirmation",
  message,
  confirmLabel = "Confirmer",
  cancelLabel = "Annuler",
  danger = false,
}) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (value) => {
      if (settled) {
        return;
      }
      settled = true;
      resolve(value);
      closeModal();
    };

    const cancelButton = node("button", {
      className: "btn",
      text: cancelLabel,
      attrs: { type: "button" },
      on: { click: () => finish(false) },
    });
    const confirmButton = node("button", {
      className: `btn ${danger ? "btn-danger" : "btn-primary"}`,
      text: confirmLabel,
      attrs: { type: "button" },
      on: { click: () => finish(true) },
    });

    openModal({
      title,
      body: node("p", { className: "muted", text: message }),
      actions: [cancelButton, confirmButton],
      onClose: () => finish(false),
    });
  });
}
