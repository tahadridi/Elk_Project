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
- **Flask** : sert les documents HTML de chaque interface et expose la configuration publique.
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
    ├── /                         document HTML du tableau de bord
    ├── /dashboard, /security…    documents HTML propres à chaque interface
    ├── /static/pages/**          HTML, CSS et JS de chaque interface
    ├── /static/shared/**         api.js, auth.js, ui.js, shell.js
    ├── /static/vendor/**         Bootstrap, Chart.js, DataTables, Leaflet
    ├── /ui                       redirection vers le tableau de bord
    |
    └── API JWT existante         consommée par shared/api.js, sans nouvelle logique backend
```

La console est un ensemble de pages HTML indépendantes : chaque interface possède son propre `index.html`, `styles.css` et `index.js` dans `frontend/pages/<interface>/`. Les modules communs restent dans `frontend/shared/`, et le backend ne contient plus de template ni de CSS global. Les appels à l’API passent par `frontend/shared/api.js`, qui ajoute le token JWT et gère les erreurs.

## Répartition des fichiers importants

### 1. Documents HTML et routage

| Fichier | Rôle |
|---|---|
| `frontend/pages/<interface>/index.html` | Document HTML autonome de chaque interface, avec ses scripts et ses styles. |
| `frontend/pages/notFound/index.html` | Page 404 HTML personnalisée pour les routes non API. |
| `backend/app/api/ui.py` | Sert chaque document HTML, expose `/api/v1/ui/config` et redirige `/ui`. |
| `backend/app/config.py` | Fournit `ASSET_VERSION`, `KIBANA_PUBLIC_URL` et les limites d’upload via l’endpoint de configuration. |
| `frontend/shared/shell.js` | Construit la barre latérale, le fil d’Ariane, l’en-tête, le contrôle de rôle et le montage de la page. |

### 2. Modules de base

| Fichier | Rôle |
|---|---|
| `frontend/shared/api.js` | Client HTTP avec token JWT pour les endpoints existants. |
| `frontend/shared/auth.js` | Restauration de session, rôles, login/logout et contrôle d’accès. |
| `frontend/shared/ui.js` | Helpers DOM, cartes, badges, tableaux DataTables, messages flash et toasts. |
| `frontend/shared/config.js` | Charge la configuration publique de l’interface depuis `/api/v1/ui/config`. |

### 3. Pages frontend

| Fichier | Rôle |
|---|---|
| `frontend/pages/dashboard/index.html` + `index.js` + `styles.css` | KPI, graphique Chart.js, derniers logs, imports et événements. |
| `frontend/pages/security/index.html` + `index.js` + `styles.css` | Carte Leaflet, quatre graphiques et tableau d’alertes. |
| `frontend/pages/upload/index.html` + `index.js` + `styles.css` | Sélection/drag & drop, aperçu, progression et historique des imports. |
| `frontend/pages/search/index.html` + `index.js` + `styles.css` | Filtres, résultats DataTables, modal Détails et export CSV. |
| `frontend/pages/history/index.html` + `index.js` + `styles.css` | Historique des recherches avec DataTables et relance. |
| `frontend/pages/kibana/index.html` + `index.js` + `styles.css` | Intégration du dashboard Kibana par iframe. |
| `frontend/pages/admin/index.html` + `index.js` + `styles.css` | Onglets utilisateurs, paramètres, événements et IP bloquées. |
| `frontend/pages/login/index.html` + `index.js` + `styles.css` | Formulaire de connexion et redirection vers la page demandée. |
| `frontend/pages/notFound/index.html` + `index.js` + `styles.css` | Page 404 autonome. |

### 4. Assets vendorisés

| Dossier | Rôle |
|---|---|
| `frontend/vendor/bootstrap/` | Bootstrap 5 servis localement. |
| `frontend/vendor/chartjs/` | Chart.js servis localement. |
| `frontend/vendor/datatables/` | DataTables et intégration Bootstrap 5. |
| `frontend/vendor/datatables/jquery.min.js` | jQuery requis par DataTables. |
| `frontend/vendor/leaflet/leaflet.js` | Bibliothèque cartographique locale. |
| `frontend/vendor/leaflet/leaflet.css` | Styles Leaflet locaux. |
| `frontend/vendor/leaflet/world-countries.geojson` | Fond de carte Natural Earth, 177 pays, aucune tuile externe. |

### 5. Tests et preuves

| Fichier / dossier | Rôle |
|---|---|
| `backend/tests/test_ui.py` | Vérifie les documents HTML, les routes, l’endpoint de configuration, les assets et les en-têtes HTTP. |
| `scripts/smoke_ui.py` | Test Playwright et génération des captures. |
| `docs/livrables/sprint-4/captures/**` | Captures desktop, tablette, mobile, sécurité, upload, recherche, Kibana et 404. |
| `docs/livrables/sprint-4/captures/smoke-results.json` | Résultat brut du smoke navigateur. |

## Pages et modules de la console

| Route | Page | Contenu |
|---|---|---|
| `/dashboard` | Tableau de bord | 5 KPI, graphique 30 jours, derniers logs, imports et événements de sécurité. |
| `/security` | Vue sécurité | Carte Leaflet, 4 graphiques et tableau d’alertes. |
| `/upload` | Import | Drag & drop, aperçu, barre de progression et table des imports. |
| `/search` | Recherche | Filtres, DataTables, modal Détails et export CSV. |
| `/history` | Historique | Recherches sauvegardées, tri, pagination et bouton « Relancer ». |
| `/kibana` | Kibana | Iframe du dashboard `security-overview?embed=true`. |
| `/admin` | Administration | Utilisateurs, paramètres, événements et IP bloquées. |
| Route inconnue | 404 | Page « Page introuvable » avec retour à la console. |

Le dashboard s’actualise automatiquement toutes les 60 secondes. Chaque page possède une fonction de nettoyage pour arrêter les timers et éviter les erreurs DOM lorsque l’utilisateur change de route rapidement.

## Vue de sécurité et composants graphiques

La vue sécurité est accessible depuis la navigation et depuis une action rapide du dashboard. Elle consomme l’endpoint existant `GET /api/v1/stats/security-overview`, déjà livré avec l’API, et affiche les résultats dans six panneaux.

| Panneau | Implémentation frontend |
|---|---|
| Carte des activités de menaces | Carte Leaflet avec fond GeoJSON local, marqueurs circulaires verts/bleus/oranges/rouges, taille proportionnelle au nombre d’événements et popup IP/pays/action/tentatives. |
| Entités les plus ciblées | Donut Chart.js dérivé des services, avec palette bleu/violet/teal/orange/rouge adaptée au thème clair. |
| IP suspectes | Barres horizontales Chart.js des 10 IP les plus suspectes. |
| Classification des attaques | Donut Chart.js par type d’attaque, avec palette cohérente avec les sévérités. |
| Chronologie de l'activité | Courbe Chart.js sur 30 jours : authentifications réussies/échouées, intrusions et alertes critiques. |
| Alertes de sécurité | Tableau daté avec sévérité, origine et détail de l’événement. |

Les événements importés et applicatifs sont distingués par un badge d’origine dans les popups et le tableau d’alertes. Les adresses privées ne sont pas géolocalisées : elles restent visibles dans les tableaux et graphiques, mais ne produisent pas de marqueur sur la carte.

![Vue sécurité](captures/security-overview-desktop.png)

## Principales routes et écrans

| Méthode / route | Type | Description |
|---|---|---|
| `GET /` | Web | Sert le document HTML du tableau de bord. |
| `GET /ui` | Web | Redirection vers `/`. |
| `GET /api/v1/ui/config` | API publique | Expose Kibana, limites d’upload et extensions autorisées. |
| `GET /dashboard` | Web | Tableau de bord principal. |
| `GET /security` | Web | Vue sécurité avec carte et graphiques. |
| `GET /upload` | Web | Import de fichiers CSV, JSON et TXT. |
| `GET /search` | Web | Recherche et consultation des logs. |
| `GET /history` | Web | Historique des recherches. |
| `GET /kibana` | Web | Dashboard Kibana intégré par iframe. |
| `GET /admin` | Web | Administration de la plateforme. |
| Toute autre route HTML | Web | Page 404 personnalisée. |

Le seul endpoint ajouté pour le frontend est `/api/v1/ui/config`, public et en lecture seule ; tous les autres appels consomment les routes API déjà présentes.

## Fonctionnement des flux principaux

### 1. Chargement et session

1. Le navigateur charge `/` et reçoit le document HTML du tableau de bord.
2. `shell.js` appelle `/api/v1/ui/config` pour obtenir `KIBANA_PUBLIC_URL`, `MAX_UPLOAD_MB`, `ASSET_VERSION` et les extensions autorisées.
3. `auth.js` tente de restaurer la session depuis le stockage local.
4. Si aucun token valide n’existe, le navigateur redirige vers `/login?next=<page>`.
5. Après connexion, la navbar et les liens sont filtrés selon le rôle.

### 2. Navigation entre interfaces

1. Chaque interface possède sa propre URL réelle, par exemple `/security` ou `/search`.
2. Le document HTML de l’interface charge uniquement son `index.js` et son `styles.css`.
3. `shell.js` construit le titre, le breadcrumb et l’élément actif de la navigation.
4. Chaque page expose sa fonction de nettoyage pour arrêter timers et listeners.
5. Une route HTML inconnue est servie par `frontend/pages/notFound/index.html`.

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
5. Les dernières recherches sont affichées dans `/history`.

### 5. Vue sécurité

1. La page appelle `/api/v1/stats/security-overview`.
2. Les données sont réparties entre la carte, les donuts, les barres, la timeline et les alertes.
3. La carte charge le GeoJSON local, sans tuile OpenStreetMap ni CDN.
4. L’origine des événements est affichée dans les popups et alertes.
5. La page se rafraîchit automatiquement toutes les 60 secondes.

### 6. Kibana et 404

1. La page `/kibana` affiche l’iframe du dashboard `security-overview?embed=true`.
2. L’URL Kibana est fournie par `/api/v1/ui/config`.
3. Les routes HTML inconnues affichent `frontend/pages/notFound/index.html`.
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

- `backend/tests/test_ui.py` vérifie les documents HTML, la présence des assets Leaflet, l’endpoint de configuration et les en-têtes de sécurité.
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
