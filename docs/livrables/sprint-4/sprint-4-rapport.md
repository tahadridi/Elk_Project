# Sprint 4 — Console web et vue sécurité

## Introduction

Ce quatrième sprint a ajouté une console web directement servie par Flask par-dessus l’API existante. Il s’est concentré sur l’interface utilisateur : tableau de bord, import de fichiers, recherche, historique, vue de sécurité, intégration Kibana, administration et page 404. Les bibliothèques demandées — Bootstrap 5, Chart.js et DataTables.js — sont servies localement, sans CDN au runtime et sans étape de build.

> Le backend API, l’authentification JWT, les rôles et les politiques de sécurité ont été livrés au Sprint 3. Ce rapport documente uniquement le frontend du Sprint 4.

## Objectif principal

Fournir une interface HTML5/CSS3/JavaScript responsive capable de :

- afficher les KPI et les graphiques des journaux dans un tableau de bord ;
- afficher une vue de sécurité avec carte, donuts, top IP, timeline et alertes ;
- importer des fichiers avec aperçu, progression et suivi visuel ;
- rechercher, consulter et exporter des logs depuis le navigateur ;
- afficher l’historique des recherches ;
- intégrer le dashboard Kibana par iframe ;
- exposer l’administration des utilisateurs, paramètres, événements et IP bloquées ;
- fournir une page 404 personnalisée ;
- valider l’ensemble dans un vrai navigateur avec des captures desktop, tablette et mobile.

## Technologies utilisées

- **HTML5 / CSS3 / JavaScript modules ES** : base de la console.
- **Jinja2** : template principal `index.html` et page `404.html`.
- **Bootstrap 5.3.3** : layout responsive, cartes, formulaires, navbar et composants.
- **Chart.js 4.4.7** : graphiques du dashboard et de la vue sécurité.
- **DataTables 2.1.8 + jQuery 3.7.1** : tableaux triables, paginés et filtrables.
- **Leaflet 1.9.4** : carte de la vue sécurité.
- **Natural Earth GeoJSON** : fond de carte vectoriel local, sans tuiles externes.
- **Flask static / Jinja2** : service des fichiers HTML, CSS, JS et vendors.
- **Playwright** : test navigateur et captures.
- **Pytest** : tests des routes et assets de l’interface.

## Architecture simplifiée

```text
Navigateur
    |
    v
Flask (webapp:8000)
    ├── /                         template Jinja2 de la console
    ├── /static/ui/**             modules et pages frontend
    ├── /static/vendor/**         Bootstrap, Chart.js, DataTables, Leaflet
    ├── /ui                       redirection vers la console
    |
    ├── Routeur SPA (#/...)       dashboard, security, upload, search, history, kibana, admin
    |
    └── API JWT existante         consommée par api.js, sans nouvelle logique backend
```

La console est une SPA légère : le template Jinja2 charge les modules JavaScript, puis le routeur `#/...` choisit la page à rendre. Les appels à l’API passent par `backend/app/static/ui/api.js`, qui ajoute le token JWT et gère les erreurs.

## Répartition des fichiers importants

### 1. Template et point d’entrée

| Fichier | Rôle |
|---|---|
| `backend/app/templates/index.html` | Structure HTML, navbar, breadcrumb, footer, zone flash, montage de l’application et chargement des assets. |
| `backend/app/templates/404.html` | Page 404 HTML personnalisée pour les routes non API. |
| `backend/app/api/ui.py` | Sert le template principal, transmet l’URL Kibana et les limites d’upload, redirige `/ui`. |
| `backend/app/config.py` | Fournit `ASSET_VERSION`, `KIBANA_PUBLIC_URL` et les limites d’upload au template. |
| `backend/app/static/ui/app.js` | Routeur SPA, titre, breadcrumb, contrôle de rôle et nettoyage des pages. |

### 2. Modules de base

| Fichier | Rôle |
|---|---|
| `backend/app/static/ui/api.js` | Client HTTP avec token JWT pour les endpoints existants. |
| `backend/app/static/ui/auth.js` | Restauration de session, rôles, login/logout et contrôle d’accès. |
| `backend/app/static/ui/ui.js` | Helpers DOM, cartes, badges, tableaux DataTables, messages flash et toasts. |
| `backend/app/static/ui/styles.css` | Styles de la console, du dashboard, de la vue sécurité et de la page 404. |

### 3. Pages frontend

| Fichier | Rôle |
|---|---|
| `backend/app/static/ui/pages/dashboard.js` | KPI, graphique Chart.js, derniers logs, imports et événements. |
| `backend/app/static/ui/pages/security.js` | Carte Leaflet, graphiques A–E et tableau d’alertes F. |
| `backend/app/static/ui/pages/upload.js` | Sélection/drag & drop, aperçu, progression et historique des imports. |
| `backend/app/static/ui/pages/search.js` | Filtres, résultats DataTables, modal Détails et export CSV. |
| `backend/app/static/ui/pages/history.js` | Historique des recherches avec DataTables et relance. |
| `backend/app/static/ui/pages/kibana.js` | Intégration du dashboard Kibana par iframe. |
| `backend/app/static/ui/pages/admin.js` | Onglets utilisateurs, paramètres, événements et IP bloquées. |
| `backend/app/static/ui/pages/notFound.js` | Page 404 côté routeur SPA. |

### 4. Assets vendorisés

| Dossier | Rôle |
|---|---|
| `backend/app/static/vendor/bootstrap/` | Bootstrap 5 servis localement. |
| `backend/app/static/vendor/chartjs/` | Chart.js servis localement. |
| `backend/app/static/vendor/datatables/` | DataTables et intégration Bootstrap 5. |
| `backend/app/static/vendor/datatables/jquery.min.js` | jQuery requis par DataTables. |
| `backend/app/static/vendor/leaflet/leaflet.js` | Bibliothèque cartographique locale. |
| `backend/app/static/vendor/leaflet/leaflet.css` | Styles Leaflet locaux. |
| `backend/app/static/vendor/leaflet/world-countries.geojson` | Fond de carte Natural Earth, 177 pays, aucune tuile externe. |

### 5. Tests et preuves

| Fichier / dossier | Rôle |
|---|---|
| `backend/tests/test_ui.py` | Vérifie le template, les assets, la route `#/security` et les en-têtes HTTP. |
| `scripts/smoke_ui.py` | Test Playwright et génération des captures. |
| `docs/livrables/sprint-4/captures/**` | Captures desktop, tablette, mobile, sécurité, upload, recherche, Kibana et 404. |
| `docs/livrables/sprint-4/captures/smoke-results.json` | Résultat brut du smoke navigateur. |

## Pages et modules de la console

| Route | Page | Contenu |
|---|---|---|
| `#/dashboard` | Tableau de bord | 5 KPI, graphique 30 jours, derniers logs, imports et événements de sécurité. |
| `#/security` | Vue sécurité | Carte Leaflet, 4 graphiques et tableau d’alertes. |
| `#/upload` | Import | Drag & drop, aperçu, barre de progression et table des imports. |
| `#/search` | Recherche | Filtres, DataTables, modal Détails et export CSV. |
| `#/history` | Historique | Recherches sauvegardées, tri, pagination et bouton « Relancer ». |
| `#/kibana` | Kibana | Iframe du dashboard `security-overview?embed=true`. |
| `#/admin` | Administration | Utilisateurs, paramètres, événements et IP bloquées. |
| Route inconnue | 404 | Page « Page introuvable » avec retour à la console. |

Le dashboard s’actualise automatiquement toutes les 60 secondes. Chaque page possède une fonction de nettoyage pour arrêter les timers et éviter les erreurs DOM lorsque l’utilisateur change de route rapidement.

## Vue de sécurité et composants graphiques

La vue sécurité est accessible depuis la navigation et depuis une action rapide du dashboard. Elle consomme l’endpoint existant `GET /api/v1/stats/security-overview`, déjà livré avec l’API, et affiche les résultats dans six panneaux.

| Panneau | Implémentation frontend |
|---|---|
| A. Threat Activity Map | Carte Leaflet avec fond GeoJSON local, marqueurs circulaires bleus/jaunes/rouges, taille proportionnelle au nombre d’événements et popup IP/pays/action/tentatives. |
| B. Top Impacted Entities | Donut Chart.js dérivé des services. |
| C. Top Suspicious IP Addresses | Barres horizontales Chart.js des 10 IP les plus suspectes. |
| D. Attack Classification | Donut Chart.js par type d’attaque. |
| E. Security Activity Timeline | Courbe Chart.js sur 30 jours : authentifications réussies/échouées, intrusions et alertes critiques. |
| F. Security Alerts | Tableau daté avec sévérité, origine et détail de l’événement. |

Les événements importés et applicatifs sont distingués par un badge d’origine dans les popups et le tableau d’alertes. Les adresses privées ne sont pas géolocalisées : elles restent visibles dans les tableaux et graphiques, mais ne produisent pas de marqueur sur la carte.

![Vue sécurité](captures/security-overview-desktop.png)

## Principales routes et écrans

| Méthode / route | Type | Description |
|---|---|---|
| `GET /` | Web | Charge la console Jinja2. |
| `GET /ui` | Web | Redirection vers `/`. |
| `#/dashboard` | SPA | Tableau de bord principal. |
| `#/security` | SPA | Vue sécurité avec carte et graphiques. |
| `#/upload` | SPA | Import de fichiers CSV, JSON et TXT. |
| `#/search` | SPA | Recherche et consultation des logs. |
| `#/history` | SPA | Historique des recherches. |
| `#/kibana` | SPA | Dashboard Kibana intégré par iframe. |
| `#/admin` | SPA | Administration de la plateforme. |
| Toute autre route | SPA | Page 404 personnalisée. |

Aucun endpoint API n’est ajouté dans ce sprint : le frontend consomme uniquement les routes déjà présentes.

## Fonctionnement des flux principaux

### 1. Chargement et session

1. Le navigateur charge `/` et le template Jinja2.
2. Le template injecte `KIBANA_PUBLIC_URL`, `MAX_UPLOAD_MB`, `ASSET_VERSION` et les extensions autorisées.
3. `auth.js` tente de restaurer la session depuis le stockage local.
4. Si aucun token valide n’existe, le formulaire de connexion est affiché.
5. Après connexion, la navbar et les liens sont filtrés selon le rôle.

### 2. Navigation SPA

1. Le routeur lit `location.hash`.
2. `renderCurrentRoute()` sélectionne la page correspondante.
3. Le titre, le breadcrumb et l’élément actif de la navigation sont mis à jour.
4. L’ancienne page est nettoyée pour arrêter timers et listeners.
5. Une route inconnue rend la page 404 interne.

### 3. Import via l’interface

1. L’utilisateur sélectionne ou dépose un fichier.
2. La page valide l’extension, la taille et le contenu non vide.
3. Le bouton « Prévisualiser » affiche les 10 premières lignes.
4. Le bouton « Lancer l’import » envoie le fichier puis ouvre le suivi de progression.
5. La page interroge l’état d’import toutes les 3 secondes.
6. Un message « Import terminé » s’affiche lorsque le statut est `completed`.

### 4. Recherche et consultation

1. L’utilisateur saisit une requête et choisit ses filtres.
2. La page appelle la recherche existante et affiche les résultats dans DataTables.
3. Le bouton « Détails » ouvre une modal complète.
4. Le bouton « Exporter CSV » télécharge les résultats.
5. Les dernières recherches sont affichées dans `#/history`.

### 5. Vue sécurité

1. La page appelle `/api/v1/stats/security-overview`.
2. Les données sont réparties entre la carte, les donuts, les barres, la timeline et les alertes.
3. La carte charge le GeoJSON local, sans tuile OpenStreetMap ni CDN.
4. L’origine des événements est affichée dans les popups et alertes.
5. La page se rafraîchit automatiquement toutes les 60 secondes.

### 6. Kibana et 404

1. La page `#/kibana` affiche l’iframe du dashboard `security-overview?embed=true`.
2. L’URL Kibana est fournie par `backend/app/api/ui.py` au template.
3. Les routes HTML inconnues affichent `404.html`.
4. Les routes `/api/*` et `/static/*` inconnues restent en JSON.

## Génération des preuves

Le smoke Playwright `scripts/smoke_ui.py` parcourt l’interface dans Chrome headless et produit les captures du dossier `docs/livrables/sprint-4/captures/`.

Il génère notamment :

- `dashboard-desktop.png`
- `security-overview-desktop.png`
- `upload-desktop.png`
- `search-desktop.png`
- `history-desktop.png`
- `kibana-desktop.png`
- `404-desktop.png`
- `dashboard-tablet.png`
- `dashboard-mobile.png`
- `smoke-results.json`

![Dashboard desktop](captures/dashboard-desktop.png)

![Upload](captures/upload-desktop.png)

![Recherche](captures/search-desktop.png)

![Kibana](captures/kibana-desktop.png)

![404](captures/404-desktop.png)

## Service statique et sécurité frontend

- Les fichiers HTML, CSS, JS et vendors sont servis par le même service Flask que l’interface.
- Aucune bibliothèque n’est chargée depuis un CDN au runtime.
- Les ressources sont versionnées via `ASSET_VERSION` pour éviter le cache navigateur après mise à jour.
- La CSP limite les scripts, styles, images et connexions aux origines autorisées.
- `frame-src` autorise uniquement l’origine Kibana pour l’iframe.
- Aucun secret n’est embarqué dans le frontend.
- La navbar masque les sections non autorisées selon le rôle de l’utilisateur.

## Tests

- `backend/tests/test_ui.py` vérifie le rendu du template, la présence des assets Leaflet/UI, la route `#/security` et les en-têtes de sécurité.
- `scripts/smoke_ui.py` valide dans Chrome : login, 5 KPI, graphique Chart.js instancié, carte Leaflet, 4 graphiques de sécurité, alertes, aperçu et upload via l’interface, recherche, modal Détails, historique, iframe Kibana, page 404 et absence d’erreurs JavaScript.
- `docs/livrables/sprint-4/captures/smoke-results.json` confirme `console_clean: true`, `security_page: true`, `upload_completed: true` et `kibana_iframe: true`.

```bash
make test
python scripts/smoke_ui.py
```

La suite globale passe avec `41 passed, 1 skipped`, incluant les tests UI. Le smoke navigateur termine avec `console_errors: []`.

## Lancement rapide

```bash
cp .env.example .env
make up
make api
python scripts/smoke_ui.py
```

Accès utiles :

- Console web : `http://localhost:8000/`
- Kibana : `http://localhost:5601`

La connexion utilise les comptes déjà créés par le Sprint 3. Le frontend ne définit aucun compte et ne stocke aucun mot de passe.

## Résultat

Le Sprint 4 livre une console web responsive et autonome du point de vue de l’interface : huit écrans principaux, une vue sécurité à six panneaux, une carte Leaflet sans tuiles tierces, des tableaux DataTables, des graphiques Chart.js, une intégration Kibana par iframe et une page 404 dédiée. L’ensemble est validé dans un vrai navigateur avec captures desktop, tablette et mobile. Le backend reste celui du Sprint 3 et n’est pas redocumenté ici.
