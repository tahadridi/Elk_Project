import { api } from "../api.js";
import {
  alertBox,
  card,
  emptyState,
  flash,
  formatBytes,
  formatDate,
  formatNumber,
  initDataTable,
  loading,
  node,
  setButtonBusy,
  statusBadge,
  table,
  toast,
} from "../ui.js";

const MAX_UPLOAD_MB = Number(document.body.dataset.maxUploadMb || 100);
const ALLOWED_EXTENSIONS = (document.body.dataset.allowedExtensions || "csv,json,txt")
  .split(",")
  .map((item) => item.trim().toLowerCase())
  .filter(Boolean);

export async function renderUpload(container) {
  let selectedFile = null;
  let pollTimer = null;
  let pollAttempts = 0;

  const fileInput = node("input", {
    id: "upload-file",
    className: "visually-hidden",
    attrs: { type: "file", accept: ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(",") },
  });

  const fileMeta = node("div", {
    className: "file-meta",
    children: [node("span", { className: "muted", text: "Aucun fichier sélectionné" })],
  });

  const previewButton = node("button", {
    className: "btn btn-outline-primary",
    text: "Prévisualiser",
    attrs: { type: "button", disabled: true },
  });

  const uploadButton = node("button", {
    className: "btn btn-primary",
    text: "Lancer l'import",
    attrs: { type: "button", disabled: true },
  });

  const dropZone = node("div", {
    className: "upload-drop",
    children: [
      node("strong", { text: "Déposez ou sélectionnez un fichier" }),
      node("span", {
        className: "muted",
        text: `CSV, JSON ou TXT · ${MAX_UPLOAD_MB} Mo maximum`,
      }),
      fileInput,
    ],
  });

  const previewBody = node("div", {
    className: "empty-state",
    children: [
      node("strong", { text: "Aucun aperçu" }),
      node("span", { text: "Sélectionnez un fichier puis lancez la prévisualisation." }),
    ],
  });

  const statusBody = node("div", {
    className: "empty-state",
    children: [
      node("strong", { text: "Aucun import en cours" }),
      node("span", { text: "Le suivi de l'ingestion apparaîtra ici." }),
    ],
  });

  const statusFilter = node("select", {
    id: "files-status-filter",
    children: [
      node("option", { text: "Tous les statuts", attrs: { value: "" } }),
      ...["queued", "processing", "completed", "failed"].map((status) =>
        node("option", { text: status, attrs: { value: status } }),
      ),
    ],
  });
  const dateFromFilter = node("input", { id: "files-date-from", attrs: { type: "date" } });
  const dateToFilter = node("input", { id: "files-date-to", attrs: { type: "date" } });
  const filterButton = node("button", {
    className: "btn btn-sm btn-outline-secondary",
    text: "Filtrer",
    attrs: { type: "button" },
  });
  const historyBody = node("div", { children: [loading("Chargement des imports…")] });

  container.replaceChildren(
    node("div", {
      className: "stack",
      children: [
        node("div", {
          className: "page-toolbar",
          children: [
            node("div", {
              children: [
                node("p", { className: "eyebrow", text: "Ingestion" }),
                node("h2", { text: "Importer des journaux" }),
                node("p", {
                  className: "muted",
                  text: "Formats acceptés : CSV, JSON et TXT. Validation client et serveur avant injection.",
                }),
              ],
            }),
          ],
        }),
        node("div", {
          className: "row g-3",
          children: [
            node("div", {
              className: "col-xl-5 col-12",
              children: card({
                title: "Nouveau fichier",
                subtitle: "Glissez-déposez ou choisissez un fichier",
                body: node("div", {
                  className: "form-grid",
                  children: [
                    dropZone,
                    fileMeta,
                    node("div", {
                      className: "form-actions",
                      children: [previewButton, uploadButton],
                    }),
                    node("p", {
                      className: "form-hint",
                      text: "La validation vérifie l'extension et la taille avant tout appel API.",
                    }),
                  ],
                }),
              }),
            }),
            node("div", {
              className: "col-xl-7 col-12",
              children: card({
                title: "Prévisualisation",
                subtitle: "10 premières lignes avant injection",
                body: previewBody,
              }),
            }),
          ],
        }),
        card({
          title: "Suivi de l'ingestion",
          subtitle: "Synchronisation avec Elasticsearch",
          body: statusBody,
        }),
        card({
          title: "Fichiers uploadés",
          subtitle: "Tri, pagination et filtres par statut/date",
          actions: node("div", {
            className: "toolbar",
            children: [statusFilter, dateFromFilter, dateToFilter, filterButton],
          }),
          body: historyBody,
        }),
      ],
    }),
  );

  function validateFile(file) {
    const extension = file.name.includes(".")
      ? file.name.split(".").pop().toLowerCase()
      : "";
    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      throw new Error(`Format non autorisé. Extensions acceptées : ${ALLOWED_EXTENSIONS.join(", ")}.`);
    }
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) {
      throw new Error(`Fichier trop volumineux (${MAX_UPLOAD_MB} Mo maximum).`);
    }
    if (file.size === 0) {
      throw new Error("Le fichier est vide.");
    }
  }

  function selectFile(file) {
    if (!file) {
      return;
    }
    try {
      validateFile(file);
      selectedFile = file;
      resetPreview();
      updateFileMeta();
      flash(`${file.name} prêt pour la validation.`, "success", 2500);
    } catch (error) {
      selectedFile = null;
      fileInput.value = "";
      updateFileMeta();
      toast(error.message, "error");
    }
  }

  dropZone.addEventListener("click", (event) => {
    if (event.target !== fileInput) {
      fileInput.click();
    }
  });

  for (const eventName of ["dragenter", "dragover"]) {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropZone.classList.add("dragging");
    });
  }

  for (const eventName of ["dragleave", "drop"]) {
    dropZone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropZone.classList.remove("dragging");
    });
  }

  dropZone.addEventListener("drop", (event) => {
    selectFile(event.dataTransfer?.files?.[0]);
  });

  function resetPreview() {
    previewBody.replaceChildren(
      node("div", {
        className: "empty-state",
        children: [
          node("strong", { text: "Aucun aperçu" }),
          node("span", { text: "Sélectionnez un fichier puis lancez la prévisualisation." }),
        ],
      }),
    );
  }

  function updateFileMeta() {
    if (!selectedFile) {
      fileMeta.replaceChildren(node("span", { className: "muted", text: "Aucun fichier sélectionné" }));
      previewButton.disabled = true;
      uploadButton.disabled = true;
      return;
    }
    fileMeta.replaceChildren(
      node("span", { className: "cell-strong", text: selectedFile.name }),
      node("span", { className: "muted", text: formatBytes(selectedFile.size) }),
    );
    previewButton.disabled = false;
    uploadButton.disabled = false;
  }

  fileInput.addEventListener("change", () => selectFile(fileInput.files?.[0]));

  previewButton.addEventListener("click", async () => {
    if (!selectedFile) {
      toast("Sélectionnez un fichier.", "warning");
      return;
    }
    setButtonBusy(previewButton, true, "Analyse…");
    previewBody.replaceChildren(loading("Validation du fichier…"));
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      const response = await api.upload("/files/preview", formData);
      if (!previewBody.isConnected) {
        return;
      }
      renderPreview(response.data);
      flash("Aperçu généré avec succès.", "success", 2500);
    } catch (error) {
      previewBody.replaceChildren(alertBox(error.message));
      flash(error.message, "error");
    } finally {
      setButtonBusy(previewButton, false);
    }
  });

  uploadButton.addEventListener("click", async () => {
    if (!selectedFile) {
      toast("Sélectionnez un fichier.", "warning");
      return;
    }
    setButtonBusy(uploadButton, true, "Envoi…");
    setButtonBusy(previewButton, true, "Envoi…");
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      const response = await api.upload("/files/upload", formData);
      const file = response.data;
      flash("Fichier accepté. L'ingestion a démarré.", "success");
      renderStatus(file);
      await loadHistory();
      startPolling(file.file_id);
      selectedFile = null;
      fileInput.value = "";
      updateFileMeta();
      resetPreview();
    } catch (error) {
      statusBody.replaceChildren(alertBox(error.message));
      flash(error.message, "error");
    } finally {
      setButtonBusy(uploadButton, false);
      setButtonBusy(previewButton, false);
      updateFileMeta();
    }
  });

  filterButton.addEventListener("click", () => {
    loadHistory().catch((error) => flash(error.message, "error"));
  });

  async function loadHistory() {
    historyBody.replaceChildren(loading("Chargement des imports…"));
    try {
      const params = new URLSearchParams({ per_page: "200", sort: "uploaded_at", order: "desc" });
      if (statusFilter.value) params.set("status", statusFilter.value);
      if (dateFromFilter.value) params.set("date_from", `${dateFromFilter.value}T00:00:00Z`);
      if (dateToFilter.value) params.set("date_to", `${dateToFilter.value}T23:59:59Z`);
      const response = await api.get(`/files?${params.toString()}`);
      if (!historyBody.isConnected) {
        return;
      }
      if (!response.items.length) {
        historyBody.replaceChildren(
          emptyState("Aucun import", "Aucun fichier ne correspond à ces filtres."),
        );
        return;
      }
      historyBody.replaceChildren(
        table(
          ["Fichier", "Date", "Taille", "Statut", "Journaux"],
          response.items,
          (file) => [
            node("span", { className: "cell-strong", text: file.original_name || "—" }),
            formatDate(file.uploaded_at),
            formatBytes(file.size),
            statusBadge(file.status),
            formatNumber(file.log_count),
          ],
        ),
      );
      const dataTable = historyBody.querySelector("table");
      if (dataTable) {
        initDataTable(dataTable, { order: [[1, "desc"]] });
      }
    } catch (error) {
      historyBody.replaceChildren(alertBox(error.message));
    }
  }

  function renderPreview(details) {
    const columns = details.columns && details.columns.length
      ? details.columns.join(", ")
      : "Aucune colonne détectée";
    const previewText = (details.preview || []).join("\n");

    previewBody.replaceChildren(
      node("div", {
        className: "stack",
        children: [
          node("div", {
            className: "row g-2",
            children: [
              infoTile("Format", (details.format || "—").toUpperCase()),
              infoTile("Lignes détectées", formatNumber(details.log_count)),
              infoTile("Taille", formatBytes(details.size)),
              infoTile("Colonnes", columns),
            ],
          }),
          details.warnings && details.warnings.length
            ? alertBox(details.warnings.join(" "), "warning")
            : null,
          node("div", {
            className: "detail-section",
            children: [
              node("h3", { text: "Aperçu des premières lignes" }),
              node("pre", { className: "preview", text: previewText || "Aucune ligne à afficher." }),
            ],
          }),
        ],
      }),
    );
  }

  function renderStatus(file) {
    const expected = Number(file.expected_log_count || 0);
    const count = Number(file.log_count || 0);
    const percent = expected > 0 ? Math.min(100, Math.round((count / expected) * 100)) : 0;

    statusBody.replaceChildren(
      node("div", {
        className: "stack",
        children: [
          node("div", {
            className: "form-actions",
            children: [
              statusBadge(file.status),
              node("span", { className: "muted", text: `Fichier ${file.file_id}` }),
            ],
          }),
          node("div", {
            className: "progress",
            attrs: { role: "progressbar", "aria-valuenow": String(percent), "aria-valuemin": "0", "aria-valuemax": "100" },
            children: [node("span", { attrs: { style: `width: ${percent}%` } })],
          }),
          node("div", {
            className: "row g-2",
            children: [
              infoTile("Journaux indexés", formatNumber(count)),
              infoTile("Journaux attendus", formatNumber(expected)),
              infoTile("Statut", file.status || "—"),
              infoTile("Dernière vérification", formatDate(new Date().toISOString())),
            ],
          }),
        ],
      }),
    );
  }

  function startPolling(fileId) {
    stopPolling();
    pollAttempts = 0;

    const tick = async () => {
      pollAttempts += 1;
      try {
        const response = await api.get(`/files/${encodeURIComponent(fileId)}?refresh=true`);
        const file = response.data;
        if (!statusBody.isConnected) {
          stopPolling();
          return;
        }
        renderStatus(file);
        if (["completed", "failed"].includes(file.status) || pollAttempts >= 40) {
          stopPolling();
          await loadHistory();
          if (file.status === "completed") {
            flash(`Import terminé : ${formatNumber(file.log_count)} journaux indexés.`, "success");
          } else if (file.status === "failed") {
            flash("L'import a échoué. Vérifiez les journaux Logstash.", "error");
          } else {
            flash("Suivi toujours en cours. Actualisez plus tard.", "warning");
          }
        }
      } catch (error) {
        stopPolling();
        if (statusBody.isConnected) {
          statusBody.replaceChildren(alertBox(error.message));
        }
      }
    };

    tick();
    pollTimer = window.setInterval(tick, 3000);
  }

  function stopPolling() {
    if (pollTimer) {
      window.clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  await loadHistory();

  return () => {
    stopPolling();
  };
}

function infoTile(label, value) {
  return node("div", {
    className: "col-md-6 col-12",
    children: [
      node("div", {
        className: "form-field",
        children: [
          node("span", { className: "form-hint", text: label }),
          node("strong", { text: value }),
        ],
      }),
    ],
  });
}
